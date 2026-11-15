import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { initProject, readProjectConfig } from '../src/index.js';
import { configureStorageLocation } from '../src/storage-location.js';
import { captureLocalMemory } from '../src/local-api.js';
import { captureStandaloneMemory, checkpointStandaloneSession, configureStandalone, readStandaloneMemory, standaloneStatus, startStandaloneSession, type StandalonePolicy } from '../src/standalone.js';
import { decodeCompanionResult, eventCaptureArguments, verifyCaptureReadback } from '../src/companion-client.js';
import { COMPANION_TOOL_NAMES, validateCompanionCall } from '../src/companion-contract.js';
import { runtimeInfo } from '../src/runtime-info.js';

function ok(value:any):any {assert.equal(value.ok,true,JSON.stringify(value));return value.value;}
function error(value:any,code:string){assert.equal(value.ok,false,JSON.stringify(value));assert.equal(value.error.code,code);}
const task={task_ref:'repair-task',task_version:'1'};
function fixture(t:{after(fn:()=>void):void}) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'xmem-repair-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.writeFileSync(path.join(root,'state.md'),'approved synthetic authority v1\n');
  const config=initProject(root).config;
  const policy:StandalonePolicy={schema_version:1,mode:'SEMI_AUTO',enabled:true,workspace_id:'main',default_role:'developer',allowed_roles:['developer','reviewer'],snapshot_files:['state.md'],payload_budget_bytes:16000,max_depth:4,max_nodes:64,capture_categories:['IMPORTANT_DISCOVERY'],visible_receipts:true};
  ok(configureStandalone(root,{consent:true,expected_policy_hash:null,policy}));
  configureStorageLocation(root,config.project_id,{consent:true,expected_location_hash:null,mode:'PROJECT_LOCAL',storage_root:null});
  return{root,config,policy};
}
const body=(value:unknown,isError=false)=>({content:[{type:'text',text:typeof value==='string'?value:JSON.stringify(value)}],...(isError?{isError:true}:{})});

test('client checks protocol/MCP errors before decoding business JSON and never echoes private text',()=>{
  const text=decodeCompanionResult(body('MCP error -32602: Tool session_start not found',true));
  assert.equal(text.ok,false);assert.equal(text.layer,'MCP');assert.equal(text.error_code,'MCP_TOOL_NOT_FOUND');assert.equal(text.protocol_error_code,-32602);assert.ok(text.diagnostic?.raw_sha256);assert.doesNotMatch(JSON.stringify(text),/session_start/);
  const rpc=decodeCompanionResult({error:{code:-32602,message:'private text'},result:body('invalid json')});
  assert.equal(rpc.layer,'JSON_RPC');assert.equal(rpc.ok,false);
  for(const code of ['UNTRUSTED_SOURCE','BUDGET_UNSATISFIABLE','UNSUPPORTED_VERSION','SQLITE_CANTOPEN'])assert.equal(decodeCompanionResult(body({ok:false,error:{code}},true)).error_code,code);
  assert.equal(decodeCompanionResult(body({ok:false,error:{code:'UNTRUSTED_SOURCE'}})).layer,'BUSINESS');
  assert.equal(decodeCompanionResult(body('malformed success')).status,'MALFORMED_SUCCESS');
  assert.equal(decodeCompanionResult(body({ok:true})).status,'MALFORMED_SUCCESS');
  assert.equal(decodeCompanionResult(body({ok:true,value:{context:{diagnostics:{status:'EMPTY'}}}})).status,'EMPTY');
  assert.equal(decodeCompanionResult(body({ok:true,value:{status:'NOT_FOUND_WITHIN_SCOPE',persisted:'UNKNOWN'}})).status,'NOT_FOUND');
  assert.equal(decodeCompanionResult(body({ok:true,value:{status:'BUDGET_UNSATISFIABLE',persisted:'SAVED'}})).status,'INCOMPLETE');
});

test('one strict schema source rejects guessed names, flattened input, aliases and spoofed fields',()=>{
  assert.equal(COMPANION_TOOL_NAMES.length,9);
  assert.throws(()=>validateCompanionCall('session_start',{}),/UNKNOWN_COMPANION_TOOL/);
  assert.throws(()=>validateCompanionCall('xmem_session_start',{project_root:'x',...task}));
  assert.throws(()=>validateCompanionCall('xmem_session_start',{project_root:'x',input:{...task,budget:100}}));
  assert.throws(()=>validateCompanionCall('xmem_session_start',{project_root:'x',input:{...task,mode:'index'}}));
  assert.throws(()=>validateCompanionCall('xmem_session_read',{project_root:'x',input:{...task,memory_key:null,revision_id:null,payload_budget_bytes:100}}));
  assert.throws(()=>validateCompanionCall('xmem_session_capture',{project_root:'x',input:{...task,memory_key:'x',content:'💡'.repeat(5000),category:'IMPORTANT_DISCOVERY',declared_actor:'agent',previous_revision_id:null}}));
});

test('immutable public events replay exactly, reject changed content/audience, preserve new task isolation',t=>{
  const{root}=fixture(t),event={namespace:'public-host',event_id:'one-event',content:'原文\r\n💡\n',category:'IMPORTANT_DISCOVERY' as const,roles:['developer']};
  const request=eventCaptureArguments(root,task,event),first=ok(captureStandaloneMemory(root,request.input));
  const replay=ok(captureStandaloneMemory(root,request.input));assert.equal(replay.replayed,true);assert.equal(first.revision_id,replay.revision_id);
  error(captureStandaloneMemory(root,eventCaptureArguments(root,task,{...event,content:'changed'}).input),'IDENTITY_CONFLICT');
  error(captureStandaloneMemory(root,eventCaptureArguments(root,task,{...event,roles:['reviewer']}).input),'IDENTITY_CONFLICT');
  const read=ok(readStandaloneMemory(root,{...task,role:'developer',memory_key:request.input.memory_key,revision_id:first.revision_id,payload_budget_bytes:16000}));
  const verified=verifyCaptureReadback(read,{content:event.content,project_id:readProjectConfig(root).project_id,workspace_id:'main',...task,role:'developer',revision_id:first.revision_id});
  assert.equal(verified.body_sha256,createHash('sha256').update(event.content,'utf8').digest('hex'));assert.equal(verified.applicability,'NOT_EVALUATED');
  assert.throws(()=>verifyCaptureReadback(read,{content:event.content+' ',project_id:readProjectConfig(root).project_id,workspace_id:'main',...task,role:'developer',revision_id:first.revision_id}),/BODY_OR_REVISION/);
  const denied=ok(readStandaloneMemory(root,{...task,role:'reviewer',memory_key:request.input.memory_key,revision_id:first.revision_id,payload_budget_bytes:16000}));
  assert.equal(denied.status,'NOT_FOUND_WITHIN_SCOPE');assert.equal(denied.persisted,'UNKNOWN');assert.equal(denied.payload,null);
  const newTask=ok(startStandaloneSession(root,{task_ref:'other',task_version:'1'}));assert.equal(newTask.context.diagnostics.status,'EMPTY');
});

test('budgets only narrow, continuity is withheld honestly, and source filters cannot expand grants',t=>{
  const{root}=fixture(t),request=eventCaptureArguments(root,task,{namespace:'host',event_id:'budget',content:'ordinary optional memory',category:'IMPORTANT_DISCOVERY'});
  const saved=ok(captureStandaloneMemory(root,request.input));
  error(startStandaloneSession(root,{...task,payload_budget_bytes:16001}),'INVALID_INPUT');
  error(startStandaloneSession(root,{...task,mode:'context'} as any),'INVALID_INPUT');
  const filtered=ok(startStandaloneSession(root,{...task,allowed_source_ids:[]}));assert.equal(filtered.context.diagnostics.status,'EMPTY');assert.doesNotMatch(JSON.stringify(filtered),new RegExp(saved.source_id));
  const context=ok(startStandaloneSession(root,{...task,payload_budget_bytes:4000,allowed_source_ids:[saved.source_id,'not-a-grant']}));
  assert.ok(context.context.payload_bytes<=4000);assert.equal(context.budget.effective_limit_bytes,4000);
  ok(checkpointStandaloneSession(root,{...task,completed:['saved'],pending:[],blocked:[],next_steps:[]}));
  error(startStandaloneSession(root,{...task,payload_budget_bytes:100}),'BUDGET_UNSATISFIABLE');
  const narrower=ok(startStandaloneSession(root,{...task,payload_budget_bytes:600}));
  assert.equal(narrower.handoff.validation.status,'INCOMPLETE');assert.equal(narrower.handoff.continuity,null);
  error(checkpointStandaloneSession(root,{...task,payload_budget_bytes:1,completed:['saved'],pending:[],blocked:[],next_steps:[]}),'BUDGET_UNSATISFIABLE');
  error(captureStandaloneMemory(root,{...request.input,memory_key:'unapproved',roles:['owner']}),'UNTRUSTED_SOURCE');
});

test('source filtering and small budgets never silently omit mandatory authoritative context',t=>{
  const{root}=fixture(t);
  ok(captureLocalMemory(root,{workspace_id:'main',...task,memory_key:'required',source_path:'state.md',excerpt:'approved synthetic authority v1',kind:'ConstraintRef',roles:['developer'],mandatory:true,previous_revision_id:null}));
  error(startStandaloneSession(root,{...task,allowed_source_ids:[]}),'INPUT_INCOMPLETE');
  error(startStandaloneSession(root,{...task,payload_budget_bytes:0}),'BUDGET_UNSATISFIABLE');
});

test('status identifies actual code/profile and separates package version from capability contract',t=>{
  const{root}=fixture(t),first=runtimeInfo('companion'),second=runtimeInfo('full');
  assert.match(first.build_id,/^[a-f0-9]{64}$/);assert.equal(first.build_id,second.build_id);assert.notEqual(first.profile,second.profile);
  assert.equal(first.package_version,'0.1.2');assert.equal(first.contract_version,'xmem-companion/3');assert.doesNotMatch(JSON.stringify(first),/D:\\|O:\\|Users/);
  const status=ok(standaloneStatus(root,'companion'));assert.equal(status.runtime.build_id,first.build_id);assert.equal(status.runtime.profile,'companion');
});
