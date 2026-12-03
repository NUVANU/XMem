import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initProject, readProjectConfig } from '../src/index.js';
import { eventCaptureArguments } from '../src/companion-client.js';
import { validateCompanionCall } from '../src/companion-contract.js';
import { configureStorageLocation, readStorageLocation } from '../src/storage-location.js';
import { captureStandaloneMemory, checkpointStandaloneSession, configureStandalone, discoverStandaloneProject, readStandalonePolicy, standaloneStatus, startStandaloneSession, type StandalonePolicy } from '../src/standalone.js';

function project(){const root=fs.mkdtempSync(path.join(os.tmpdir(),'xmem-r3-'));fs.writeFileSync(path.join(root,'README.md'),'# Trial\n');fs.writeFileSync(path.join(root,'state.md'),'Current project state.\n');initProject(root);return root;}
function policy(enabled=true):StandalonePolicy{return{schema_version:1,mode:'SEMI_AUTO',enabled,workspace_id:'main',default_role:'developer',allowed_roles:['developer','reviewer'],snapshot_files:['README.md','state.md'],payload_budget_bytes:16000,max_depth:2,max_nodes:64,capture_categories:['DECISION','CONSTRAINT','REQUIREMENT_CHANGE','FAILED_APPROACH','ROOT_CAUSE_HYPOTHESIS','IMPORTANT_DISCOVERY','HANDOFF_STATE'],visible_receipts:true};}
function ok<T=any>(value:any):T{assert.equal(value.ok,true,JSON.stringify(value));return value.value as T;}

function confirmDefault(root:string){const config=readProjectConfig(root);return configureStorageLocation(root,config.project_id,{consent:true,expected_location_hash:null,mode:'PROJECT_LOCAL',storage_root:null});}
function enable(root:string,p=policy()){const configured=ok<any>(configureStandalone(root,{consent:true,expected_policy_hash:null,policy:p}));confirmDefault(root);return configured;}

test('standalone configure is explicit, idempotent, and compare-and-swap protected',()=>{const root=project();const first=ok<any>(configureStandalone(root,{consent:true,expected_policy_hash:null,policy:policy()}));assert.equal(first.mode,'SEMI_AUTO');assert.equal(first.storage_location.prompt_required,true);assert.match(first.storage_location.default_storage_root,/\.xmem$/);const replay=ok<any>(configureStandalone(root,{consent:true,expected_policy_hash:null,policy:policy()}));assert.equal(replay.policy_hash,first.policy_hash);const changed=policy(false);const conflict=configureStandalone(root,{consent:true,expected_policy_hash:'0'.repeat(64),policy:changed});assert.equal(conflict.ok,false);const updated=ok<any>(configureStandalone(root,{consent:true,expected_policy_hash:first.policy_hash,policy:changed}));assert.equal(updated.policy.enabled,false);fs.rmSync(root,{recursive:true,force:true});});

test('project discovery walks upward without initializing a new project',()=>{const root=project();enable(root);const nested=path.join(root,'a','b');fs.mkdirSync(nested,{recursive:true});const found=ok<any>(discoverStandaloneProject(nested));assert.equal(found.project_root,fs.realpathSync.native(root));assert.equal(found.enabled,true);fs.rmSync(root,{recursive:true,force:true});});

test('explicit discovery root prevents parent config reads while retaining in-bound upward discovery',t=>{
  const parent=project(),boundary=path.join(parent,'isolated'),nested=path.join(boundary,'nested');
  fs.mkdirSync(nested,{recursive:true});
  const previous=process.env.XMEM_DISCOVERY_ROOT,exists=fs.existsSync,read=fs.readFileSync;
  const probes:string[]=[];
  t.after(()=>{fs.existsSync=exists;fs.readFileSync=read;if(previous===undefined)delete process.env.XMEM_DISCOVERY_ROOT;else process.env.XMEM_DISCOVERY_ROOT=previous;fs.rmSync(parent,{recursive:true,force:true});});
  process.env.XMEM_DISCOVERY_ROOT=boundary;
  const within=(filename:string)=>{const relative=path.relative(boundary,filename);return relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative);};
  fs.existsSync=((filename:fs.PathLike)=>{const name=String(filename);if(name.endsWith('config.json')){probes.push(name);assert.ok(within(name),'out-of-bound config existence probe');}return exists(filename);}) as typeof fs.existsSync;
  fs.readFileSync=((filename:any,...args:any[])=>{assert.ok(within(String(filename)),'out-of-bound configuration read');return (read as any)(filename,...args);}) as typeof fs.readFileSync;
  const missing=discoverStandaloneProject(nested);assert.equal(missing.ok,false);if(!missing.ok)assert.equal(missing.error.code,'NOT_INITIALIZED');
  const count=probes.length,outside=discoverStandaloneProject(parent);assert.equal(outside.ok,false);if(!outside.ok)assert.equal(outside.error.code,'INVALID_ROOT');assert.equal(probes.length,count);
  initProject(boundary);const found=ok<any>(discoverStandaloneProject(nested));assert.equal(found.project_root,fs.realpathSync.native(boundary));
});

test('semi-auto capture stores bounded unverified non-mandatory candidate',()=>{const root=project();enable(root);const captured=ok<any>(captureStandaloneMemory(root,{task_ref:'TASK-1',task_version:'1',memory_key:'db-choice',category:'DECISION',declared_actor:'user',content:'For V0 use SQLite only.',previous_revision_id:null}));assert.equal(captured.mandatory,false);assert.equal(captured.execution_verified,false);assert.equal(captured.owner_confirmation_verified,false);assert.equal(captured.actor_identity_verified,false);assert.equal(captured.confirmation_recommended,true);fs.rmSync(root,{recursive:true,force:true});});


test('semi-auto blocks memory operations until owner confirms storage location',()=>{const root=project();const configured=ok<any>(configureStandalone(root,{consent:true,expected_policy_hash:null,policy:policy()}));assert.equal(configured.storage_location.prompt_required,true);const blocked=startStandaloneSession(root,{task_ref:'TASK-STORAGE',task_version:'1'});assert.equal(blocked.ok,false);if(!blocked.ok)assert.equal(blocked.error.code,'STORAGE_LOCATION_UNCONFIRMED');const selected=confirmDefault(root);assert.equal(selected.configured,true);assert.equal(selected.mode,'PROJECT_LOCAL');assert.equal(readStorageLocation(root,readProjectConfig(root).project_id).configured,true);const session=ok<any>(startStandaloneSession(root,{task_ref:'TASK-STORAGE',task_version:'1'}));assert.equal(session.context.diagnostics.status,'EMPTY');fs.rmSync(root,{recursive:true,force:true});});

test('session start compiles host candidate without manual source IDs',()=>{const root=project();enable(root);ok(captureStandaloneMemory(root,{task_ref:'TASK-1',task_version:'1',memory_key:'constraint',category:'CONSTRAINT',declared_actor:'user',content:'Do not delete user files.',previous_revision_id:null}));const session=ok<any>(startStandaloneSession(root,{task_ref:'TASK-1',task_version:'1'}));assert.equal(session.context.diagnostics.status,'READY');assert.match(session.context.payload,/Do not delete user files/);assert.equal(session.session.role,'developer');assert.equal(session.automatic_hooks,false);fs.rmSync(root,{recursive:true,force:true});});

test('checkpoint then fresh session returns only validated continuity summary',()=>{const root=project();enable(root);ok(captureStandaloneMemory(root,{task_ref:'TASK-2',task_version:'1',memory_key:'discovery',category:'IMPORTANT_DISCOVERY',declared_actor:'agent',content:'The parser expects UTF-8 input.',previous_revision_id:null}));const checkpoint=ok<any>(checkpointStandaloneSession(root,{task_ref:'TASK-2',task_version:'1',completed:['Parser inspected'],pending:['Add regression test'],blocked:[],next_steps:['Write regression test']}));assert.match(checkpoint.package_id,/^handoff-/);const session=ok<any>(startStandaloneSession(root,{task_ref:'TASK-2',task_version:'1'}));assert.equal(session.handoff.validation.status,'VALID');assert.deepEqual(session.handoff.continuity.next_steps,['Write regression test']);fs.rmSync(root,{recursive:true,force:true});});

test('changed approved snapshot invalidates old handoff but still compiles fresh session context',()=>{const root=project();enable(root);ok(captureStandaloneMemory(root,{task_ref:'TASK-3',task_version:'1',memory_key:'state',category:'HANDOFF_STATE',declared_actor:'agent',content:'Phase A is complete.',previous_revision_id:null}));ok(checkpointStandaloneSession(root,{task_ref:'TASK-3',task_version:'1',completed:['A'],pending:['B'],blocked:[],next_steps:['B']}));fs.writeFileSync(path.join(root,'state.md'),'Current project state changed.\n');const session=ok<any>(startStandaloneSession(root,{task_ref:'TASK-3',task_version:'1'}));assert.equal(session.context.diagnostics.status,'READY');assert.notEqual(session.handoff.validation.status,'VALID');assert.equal(session.handoff.continuity,null);fs.rmSync(root,{recursive:true,force:true});});

test('revision update supersedes prior candidate and requires predecessor',()=>{const root=project();enable(root);const first=ok<any>(captureStandaloneMemory(root,{task_ref:'TASK-4',task_version:'1',memory_key:'choice',category:'DECISION',declared_actor:'user',content:'Use option A.',previous_revision_id:null}));const bad=captureStandaloneMemory(root,{task_ref:'TASK-4',task_version:'1',memory_key:'choice',category:'DECISION',declared_actor:'user',content:'Use option B.',previous_revision_id:null});assert.equal(bad.ok,false);ok(captureStandaloneMemory(root,{task_ref:'TASK-4',task_version:'1',memory_key:'choice',category:'DECISION',declared_actor:'user',content:'Use option B.',previous_revision_id:first.revision_id}));const session=ok<any>(startStandaloneSession(root,{task_ref:'TASK-4',task_version:'1'}));assert.match(session.context.payload,/Use option B/);assert.doesNotMatch(session.context.payload,/Use option A/);fs.rmSync(root,{recursive:true,force:true});});

test('paused standalone policy blocks session and capture',()=>{const root=project();const enabled=enable(root);ok(configureStandalone(root,{consent:true,expected_policy_hash:enabled.policy_hash,policy:policy(false)}));assert.equal(startStandaloneSession(root,{task_ref:'TASK-5',task_version:'1'}).ok,false);assert.equal(captureStandaloneMemory(root,{task_ref:'TASK-5',task_version:'1',memory_key:'x',category:'IMPORTANT_DISCOVERY',declared_actor:'agent',content:'Something useful.',previous_revision_id:null}).ok,false);fs.rmSync(root,{recursive:true,force:true});});

test('policy category allowlist and secret guard are enforced',()=>{const root=project();const restricted={...policy(),capture_categories:['IMPORTANT_DISCOVERY'] as const};enable(root,restricted as unknown as StandalonePolicy);const denied=captureStandaloneMemory(root,{task_ref:'TASK-6',task_version:'1',memory_key:'d',category:'DECISION',declared_actor:'user',content:'Use SQLite.',previous_revision_id:null});assert.equal(denied.ok,false);const secret=captureStandaloneMemory(root,{task_ref:'TASK-6',task_version:'1',memory_key:'s',category:'IMPORTANT_DISCOVERY',declared_actor:'agent',content:'api_key=abcdefghijklmnop',previous_revision_id:null});assert.equal(secret.ok,false);fs.rmSync(root,{recursive:true,force:true});});

test('status exposes instruction-driven mode and no automatic hook claim',()=>{const root=project();enable(root);const status=ok<any>(standaloneStatus(root));assert.equal(status.automatic_hooks,false);assert.equal(status.host_mode,'PROJECT_INSTRUCTION_SEMI_AUTO');assert.equal(status.storage_location.prompt_required,false);assert.match(status.instruction,/not background hooks/i);assert.equal(readStandalonePolicy(root)?.policy.enabled,true);fs.rmSync(root,{recursive:true,force:true});});

test('workflow status resolves the existing immutable public event key across callers', t => {
  const root = project();
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const configured = enable(root);
  const status = ok(standaloneStatus(root));
  assert.equal(status.workflow_version, 'xmem-memory-workflow/1');
  assert.equal(status.instruction, configured.instruction);
  assert.equal(status.workflow_version, configured.workflow_version);
  assert.equal(Object.hasOwn(status, 'event_memory_key'), false);

  const origin = {source_namespace:'project-log/parser', event_id:'finding-17'};
  const args = {project_root:root, public_event:origin};
  assert.deepEqual(validateCompanionCall('xmem_standalone_status', args), args);
  assert.throws(() => validateCompanionCall('xmem_standalone_status', {...args, public_event:{...origin, event_id:''}}));
  const resolved = ok(standaloneStatus(root, 'companion', origin)).event_memory_key;
  const existing = eventCaptureArguments(root, {task_ref:'parser', task_version:'2'}, {
    namespace:origin.source_namespace, event_id:origin.event_id, content:'A public observation.',
    category:'IMPORTANT_DISCOVERY'
  });
  assert.equal(resolved, existing.input.memory_key);
  assert.equal(resolved, 'bridge-event-5bf69a399c5d7856890a249e1c9338049703f9dc3a8a48959807439d86a9a990');
  assert.equal(ok(standaloneStatus(root, 'engineering', origin)).event_memory_key, resolved);
  assert.notEqual(ok(standaloneStatus(root, 'engineering', {...origin, source_namespace:'other-log/parser'})).event_memory_key, resolved);
  assert.equal(fs.existsSync(path.join(root, '.xmem', 'xmem.sqlite')), false);
});

test('R3.1.2 session telemetry exposes partial control and reuses verified ContextPack on unchanged start',()=>{
  const root=project();enable(root);const capture=ok<any>(captureStandaloneMemory(root,{task_ref:'TASK-R312',task_version:'1',memory_key:'decision',category:'DECISION',declared_actor:'user',content:'Keep the public API backward compatible.',previous_revision_id:null}));
  assert.equal(capture.telemetry.operation,'session_capture');assert.equal(capture.telemetry.actual_usage_available,false);assert.equal(capture.telemetry.llm_input_tokens,null);assert.ok(capture.telemetry.xmem_latency_ms>=0);
  const first=ok<any>(startStandaloneSession(root,{task_ref:'TASK-R312',task_version:'1'}));
  assert.equal(first.context.policy_version,'context-policy-v5');assert.equal(first.context_control.mode,'PARTIAL_CONTEXT_CONTROL');assert.equal(first.context_control.total_prompt_tokens,'UNKNOWN');assert.equal(first.telemetry.cache_hit,false);assert.equal(first.telemetry.actual_usage_available,false);assert.equal(first.telemetry.llm_input_tokens,null);assert.ok(first.telemetry.estimated_context_tokens>0);assert.ok(first.telemetry.xmem_latency_ms>=0);
  const second=ok<any>(startStandaloneSession(root,{task_ref:'TASK-R312',task_version:'1'}));
  assert.equal(second.telemetry.cache_hit,true);assert.equal(second.telemetry.context_compile_ms,0);assert.equal(second.telemetry.changed_files,0);assert.equal(second.context.content_hash,first.context.content_hash);
  fs.rmSync(root,{recursive:true,force:true});
});

test('v4 handoff remains immutable/readable but v5 start withholds old continuity after recompile',async t=>{
  const {createHash}=await import('node:crypto');const {canonicalContextJson}=await import('../src/context.js');
  const {withProject}=await import('../src/codex.js');const {prepareHandoff}=await import('../src/handoff.js');
  const root=project();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));enable(root);
  const task={task_ref:'POLICY-UPGRADE',task_version:'1'};
  ok(captureStandaloneMemory(root,{...task,memory_key:'exact',category:'CONSTRAINT',declared_actor:'agent',content:'Preserve "a  b" exactly.',previous_revision_id:null}));
  const current=ok<any>(startStandaloneSession(root,task));
  const historical=ok<any>(withProject(root,storage=>{
    const present=storage.getContextManifest(current.context.content_hash)!;
    const {content_hash:ignored,manifest_hash:ignoredManifest,...body}=present;
    const oldBody={...body,policy_version:'context-policy-v4' as const};
    const old=storage.persistContextManifest({...oldBody,content_hash:createHash('sha256').update(canonicalContextJson(oldBody)).digest('hex')});
    const pkg=prepareHandoff(storage,{project_id:current.project_id,workspace_id:'main',...task,target_snapshot:storage.getSnapshot(current.snapshot.snapshot_id,current.project_id,'main')!,revision_ids:old.revisions,evidence_ids:[],failed_attempt_ids:[],context_manifest_hash:old.content_hash,completed:[],pending:['Review exact whitespace.'],blocked:[],next_steps:[]});
    return{old,pkg};
  }));
  const resumed=ok<any>(startStandaloneSession(root,task));
  assert.equal(resumed.context.policy_version,'context-policy-v5');assert.notEqual(resumed.context.content_hash,historical.old.content_hash);
  assert.equal(resumed.handoff.package_id,historical.pkg.package_id);assert.equal(resumed.handoff.validation.status,'STALE');assert.ok(resumed.handoff.validation.reason_codes.includes('CONTEXT_RECOMPILE_CHANGED'));assert.equal(resumed.handoff.continuity,null);
  ok(withProject(root,storage=>{assert.deepEqual(storage.getContextManifest(historical.old.content_hash),historical.old);assert.deepEqual(storage.getHandoffPackage(historical.pkg.package_id),historical.pkg);return true;}));
});
