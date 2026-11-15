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

test('VALID material preserves historical pending and immutable package without asserting current applicability',t=>{
  const f=setup(t),saved=ok(checkpointStandaloneSession(f.root,{...f.task,...f.state}));
  const original=ok(withProject(f.root,s=>s.getHandoffPackage(saved.package_id),{readOnly:true}));
  const resumed=ok(startStandaloneSession(f.root,f.task)),h=resumed.handoff;
  assert.equal(h.validation.status,'VALID');assert.deepEqual(h.continuity,f.state);
  assert.equal(h.interpretation.kind,'HISTORICAL_CHECKPOINT_SNAPSHOT');assert.equal(h.interpretation.applicability,'NOT_EVALUATED');
  assert.equal(h.interpretation.material_validation_only,true);
  assert.deepEqual(h.interpretation.scope,{project_id:f.config.project_id,workspace_id:'main',...f.task,role:'developer'});
  assert.deepEqual(h.interpretation.basis,{package_id:saved.package_id,context_manifest_hash:saved.context_manifest_hash});
  assert.equal(h.interpretation.next_host_action,'VERIFY_CURRENT_FACTS_BEFORE_ACTING_ON_HISTORICAL_PENDING');
  assert.equal(resumed.context_control.host_memory_visible,'UNKNOWN');
  assert.deepEqual(ok(withProject(f.root,s=>s.getHandoffPackage(saved.package_id),{readOnly:true})),original);
  assert.match(ok(standaloneStatus(f.root)).instruction,/VALID verifies material consistency/);
});

test('exact UTF8 allowance includes interpretation; one byte less withholds continuity and never increases budget',t=>{
  const f=setup(t);ok(checkpointStandaloneSession(f.root,{...f.task,...f.state}));
  const wide=ok(startStandaloneSession(f.root,f.task));
  const exact=wide.context.payload_bytes+bytes(wide.handoff.continuity)+bytes(wide.handoff.interpretation);
  for(const budget of [exact,exact-1]){
    ok(checkpointStandaloneSession(f.root,{...f.task,...f.state,payload_budget_bytes:budget}));
    const r=ok(startStandaloneSession(f.root,{...f.task,payload_budget_bytes:budget}));
    const m=r.budget.measured_bytes;
    assert.equal(r.budget.effective_limit_bytes,budget);assert.equal(r.budget.approved_limit_bytes,16000);
    assert.equal(m.context,r.context.payload_bytes);assert.equal(m.interpretation,bytes(r.handoff.interpretation));
    assert.equal(m.continuity,r.handoff.continuity===null?0:bytes(r.handoff.continuity));
    assert.equal(m.total,m.context+m.continuity+m.interpretation);assert.ok(m.total<=budget);
    if(budget===exact){assert.equal(r.handoff.validation.status,'VALID');assert.equal(m.total,exact);}
    else{assert.equal(r.handoff.validation.status,'INCOMPLETE');assert.deepEqual(r.handoff.validation.reason_codes,['CONTINUITY_BUDGET_UNSATISFIABLE']);assert.equal(r.handoff.continuity,null);assert.equal(r.handoff.interpretation.next_host_action,'REVIEW_WITHHELD_MATERIAL_BEFORE_RESUME');}
  }
});

test('interpretation itself cannot escape a small budget as uncounted metadata',t=>{
  const f=setup(t),empty={completed:[],pending:[],blocked:[],next_steps:[]},budget=bytes(empty);
  ok(checkpointStandaloneSession(f.root,{...f.task,...empty,payload_budget_bytes:budget}));
  const denied=startStandaloneSession(f.root,{...f.task,payload_budget_bytes:budget});
  assert.equal(denied.ok,false);if(!denied.ok)assert.equal(denied.error.code,'BUDGET_UNSATISFIABLE');
});

