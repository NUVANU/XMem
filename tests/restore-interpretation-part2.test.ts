import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpServer } from '../src/mcp.js';
import { initProject } from '../src/index.js';
import { configureStorageLocation } from '../src/storage-location.js';
import { withProject } from '../src/codex.js';
import { prepareHandoff } from '../src/handoff.js';
import { canonicalContextJson } from '../src/context.js';
import { checkpointStandaloneSession, configureStandalone, standaloneStatus, startStandaloneSession } from '../src/standalone.js';

function ok(result:any):any { assert.equal(result.ok,true,JSON.stringify(result));return result.value; }
function setup(t:{after(fn:()=>void):void}) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'xmem-restore-a-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.writeFileSync(path.join(root,'state.md'),'Synthetic approved state.\n');
  const config=initProject(root).config;
  ok(configureStandalone(root,{consent:true,expected_policy_hash:null,policy:{schema_version:1,mode:'SEMI_AUTO',enabled:true,workspace_id:'main',default_role:'developer',allowed_roles:['developer','reviewer'],snapshot_files:['state.md'],payload_budget_bytes:16000,max_depth:2,max_nodes:64,capture_categories:['IMPORTANT_DISCOVERY'],visible_receipts:true}}));
  configureStorageLocation(root,config.project_id,{consent:true,expected_location_hash:null,mode:'PROJECT_LOCAL',storage_root:null});
  return{root,config,task:{task_ref:'SYNTHETIC-RESTORE',task_version:'1'},state:{completed:['Saved snapshot'],pending:['Restart this synthetic host 🧭'],blocked:[],next_steps:['Verify this host before acting']}};
}
const bytes=(x:unknown)=>Buffer.byteLength(canonicalContextJson(x),'utf8');

test('STALE material stays withheld; other task/version/role/project has no checkpoint to borrow',t=>{
  const f=setup(t);ok(checkpointStandaloneSession(f.root,{...f.task,...f.state}));
  for(const task of [{...f.task,task_ref:'OTHER'},{...f.task,task_version:'2'},{...f.task,role:'reviewer'}])assert.equal(ok(startStandaloneSession(f.root,task)).handoff,null);
  const other=setup(t);assert.equal(ok(startStandaloneSession(other.root,other.task)).handoff,null);
  fs.writeFileSync(path.join(f.root,'state.md'),'Changed approved material.\n');
  const stale=ok(startStandaloneSession(f.root,f.task));
  assert.equal(stale.handoff.validation.status,'STALE');assert.equal(stale.handoff.continuity,null);
  assert.equal(stale.handoff.interpretation.applicability,'NOT_EVALUATED');
  assert.equal(stale.handoff.interpretation.next_host_action,'REVIEW_WITHHELD_MATERIAL_BEFORE_RESUME');
});

test('UNKNOWN sensitive historical continuity is withheld without changing historical storage',t=>{
  const f=setup(t),initial=ok(startStandaloneSession(f.root,f.task));
  // Synthetic historical fixture uses the existing Core handoff path. Public
  // checkpoint rejects this content; no live or old project is used here.
  const saved=ok(withProject(f.root,s=>prepareHandoff(s,{project_id:f.config.project_id,workspace_id:'main',...f.task,target_snapshot:s.getSnapshot(initial.snapshot.snapshot_id,f.config.project_id,'main')!,revision_ids:[],evidence_ids:[],failed_attempt_ids:[],context_manifest_hash:initial.context.content_hash,completed:[],pending:['api_key=abcdefghijklmnop'],blocked:[],next_steps:[]})));
  const resumed=ok(startStandaloneSession(f.root,f.task));
  assert.equal(resumed.handoff.validation.status,'UNKNOWN');assert.equal(resumed.handoff.continuity,null);
  assert.equal(resumed.handoff.interpretation.next_host_action,'REVIEW_WITHHELD_MATERIAL_BEFORE_RESUME');
  assert.doesNotMatch(JSON.stringify(resumed),/abcdefghijklmnop/);
  assert.deepEqual(ok(withProject(f.root,s=>s.getHandoffPackage(saved.package_id),{readOnly:true})).pending,['api_key=abcdefghijklmnop']);
});

test('ordinary MCP delivers the additive interpretation and preserves the original seven-tool input contract',async t=>{
  const f=setup(t),server=createMcpServer('companion'),client=new Client({name:'restore-a-synthetic',version:'1'},{capabilities:{}});
  const[a,b]=InMemoryTransport.createLinkedPair();await server.connect(b);await client.connect(a);
  const call=async(name:string,input:unknown)=>{const raw=await client.callTool({name,arguments:{project_root:f.root,input} as any});assert.notEqual(raw.isError,true,JSON.stringify(raw));const content=raw.content as Array<{type:string;text?:string}>;return ok(JSON.parse(content.find(x=>x.type==='text')!.text!));};
  try{
    assert.equal((await client.listTools()).tools.length,9);
    const empty=await call('xmem_session_start',f.task);assert.equal(empty.handoff,null);
    assert.equal(empty.budget.basis,'INTERNAL_PRE_REDACTION_CONTEXT_PLUS_CONTINUITY');
    assert.equal(empty.budget.measured_bytes.interpretation,0);
    const saved=await call('xmem_session_checkpoint',{...f.task,...f.state});
    const resumed=await call('xmem_session_start',f.task);
    assert.equal(resumed.handoff.package_id,saved.package_id);assert.equal(resumed.handoff.validation.status,'VALID');
    assert.deepEqual(resumed.handoff.continuity,f.state);assert.equal(resumed.handoff.interpretation.applicability,'NOT_EVALUATED');
    assert.deepEqual(resumed.handoff.interpretation.scope,{project_id:f.config.project_id,workspace_id:'main',...f.task,role:'developer'});
    assert.equal(resumed.budget.measured_bytes.interpretation,bytes(resumed.handoff.interpretation));
    assert.equal(resumed.context.mcp_projection.budget_basis,'INTERNAL_PRE_REDACTION_PAYLOAD_UTF8');
  }finally{await client.close();await server.close();}
});
