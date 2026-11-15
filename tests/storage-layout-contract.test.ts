import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { initProject } from '../src/index.js';
import { configureStorageLocation, readStorageLocation } from '../src/storage-location.js';
import { configureStandalone, captureStandaloneMemory, readStandaloneMemory, startStandaloneSession } from '../src/standalone.js';
import { withConfigurationLock } from '../src/config-write.js';
import { withProject } from '../src/codex.js';
import type { Event, Evidence } from '../src/contracts.js';

const hash=(x:Uint8Array|string)=>createHash('sha256').update(x).digest('hex');
function ok(r:any):any{assert.equal(r.ok,true,JSON.stringify(r));return r.value;}
function fixture(t:{after(fn:()=>void):void},custom=false){
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'xmem-layout-a-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const root=path.join(base,'project');fs.mkdirSync(root);fs.writeFileSync(path.join(root,'state.md'),'Synthetic layout.\n');
  const config=initProject(root).config;
  ok(configureStandalone(root,{consent:true,expected_policy_hash:null,policy:{schema_version:1,mode:'SEMI_AUTO',enabled:true,workspace_id:'main',default_role:'developer',allowed_roles:['developer'],snapshot_files:['state.md'],payload_budget_bytes:16000,max_depth:2,max_nodes:64,capture_categories:['IMPORTANT_DISCOVERY'],visible_receipts:true}}));
  const target=custom?path.join(base,'external'):null;if(target)fs.mkdirSync(target);
  const status=configureStorageLocation(root,config.project_id,{consent:true,expected_location_hash:null,mode:custom?'CUSTOM_LOCAL':'PROJECT_LOCAL',storage_root:target});
  return{base,root,config,status};
}

test('real project-local capture/read writes only declared memory data and preserves static identity/policy bytes',t=>{
  const f=fixture(t),dir=path.join(f.root,'.xmem'),names=['config.json','standalone-v1.json','storage-location-v1.json'];
  const before=names.map(n=>hash(fs.readFileSync(path.join(dir,n))));
  const task={task_ref:'LAYOUT',task_version:'1'},saved=ok(captureStandaloneMemory(f.root,{...task,memory_key:'one',previous_revision_id:null,category:'IMPORTANT_DISCOVERY',declared_actor:'agent',content:'Synthetic persisted layout observation.'}));
  const read=ok(readStandaloneMemory(f.root,{...task,memory_key:'one',revision_id:saved.revision_id,payload_budget_bytes:16000}));assert.equal(read.status,'COMPLETE');
  ok(startStandaloneSession(f.root,task));
  assert.deepEqual(names.map(n=>hash(fs.readFileSync(path.join(dir,n)))),before);
  const status=readStorageLocation(f.root,f.config.project_id);assert.equal(status.storage_root,dir);assert.equal(status.database_path,path.join(dir,'xmem.sqlite'));assert.equal(status.artifacts_path,path.join(dir,'artifacts'));assert.equal(status.location_hash,f.status.location_hash);
  assert.ok(fs.existsSync(status.database_path));
  for(const entry of fs.readdirSync(dir))assert.ok([...names,'artifacts','xmem.sqlite','xmem.sqlite-wal','xmem.sqlite-shm','xmem.sqlite-journal'].includes(entry),entry);
});

test('real artifact publication follows SHA256 shard layout and CUSTOM_LOCAL retains separate identity',t=>{
  const f=fixture(t,true),data=Buffer.from('Synthetic artifact 🧭'),digest=hash(data),source={source_id:'synthetic',kind:'agent' as const,locator:'fixture://layout',version:'1',content_hash:hash('source')};
  const evidence:Evidence={schema_version:'1',evidence_id:'layout-e',project_id:f.config.project_id,workspace_id:'main',run_id:'layout-run',snapshot_id:'synthetic-snapshot',source,result:'PASS',exit_code:0,artifact_hash:digest,recorded_at:'2026-10-23T00:00:00.000Z'};
  const event:Event={schema_version:'1',event_id:'layout-event',project_id:f.config.project_id,workspace_id:'main',run_id:'layout-run',source,sequence:0,occurred_at:'2026-10-23T00:00:00.000Z',completeness:'COMPLETE',kind:'execution',content:'Synthetic layout fixture only',evidence_id:evidence.evidence_id};
  ok(withProject(f.root,s=>s.ingest({event,evidence,artifact:data})));
  assert.deepEqual(fs.readFileSync(path.join(f.status.artifacts_path,digest.slice(0,2),digest)),data);
  assert.deepEqual(fs.readdirSync(f.status.artifacts_path),[digest.slice(0,2)]);
  assert.deepEqual(fs.readdirSync(path.join(f.status.artifacts_path,digest.slice(0,2))),[digest]);
  assert.equal(fs.existsSync(path.join(f.root,'.xmem','xmem.sqlite')),false);
  assert.equal(readStorageLocation(f.root,f.config.project_id).custom_identity_verified,true);
  const identity=JSON.parse(fs.readFileSync(path.join(f.status.storage_root,'xmem-storage-identity-v1.json'),'utf8'));assert.equal(identity.project_id,f.config.project_id);
});

test('configuration lock is an explicit busy boundary and project-local root redirection remains rejected',t=>{
  const f=fixture(t),file=path.join(f.root,'.xmem','storage-location-v1.json'),before=fs.readFileSync(file);
  withConfigurationLock(file,()=>{
    assert.equal(fs.existsSync(file+'.lock'),true);
    assert.throws(()=>configureStorageLocation(f.root,f.config.project_id,{consent:true,expected_location_hash:f.status.location_hash,mode:'PROJECT_LOCAL',storage_root:null}),{code:'CONFIG_BUSY'});
    assert.deepEqual(fs.readFileSync(file),before);
  });
  assert.equal(fs.existsSync(file+'.lock'),false);
  const linked=path.join(f.base,'linked-project');fs.symlinkSync(f.root,linked,'junction');
  assert.throws(()=>readStorageLocation(linked,f.config.project_id));
});
