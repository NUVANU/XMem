import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initProject } from '../src/index.js';
import { withProject } from '../src/codex.js';
import { canonicalContextJson } from '../src/context.js';
import { captureLocalMemory } from '../src/local-api.js';
import { configureStorageLocation } from '../src/storage-location.js';
import { checkpointStandaloneSession, configureStandalone, readStandalonePolicy, startStandaloneSession } from '../src/standalone.js';

const task={task_ref:'SESSION-RESTORE-BUDGET-20261114',task_version:'1'};
const empty={completed:[],pending:[],blocked:[],next_steps:[]};
const constraint='保留所有必要约束，不删除用户文件。';
const bytes=(value:unknown)=>Buffer.byteLength(canonicalContextJson(value),'utf8');
function ok(value:any):any {assert.equal(value.ok,true,JSON.stringify(value));return value.value;}
function setup(t:{after(fn:()=>void):void},budget=16384){
  const temp=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(path.join(temp,'xmem-budget-'));
  t.after(()=>{assert.equal(path.dirname(root),temp);fs.rmSync(root,{recursive:true,force:true});});
  fs.writeFileSync(path.join(root,'state.md'),'Approved synthetic state.\n');
  const config=initProject(root).config;
  ok(configureStandalone(root,{consent:true,expected_policy_hash:null,policy:{schema_version:1,mode:'SEMI_AUTO',enabled:true,workspace_id:'main',default_role:'developer',allowed_roles:['developer','reviewer'],snapshot_files:['state.md'],payload_budget_bytes:budget,max_depth:2,max_nodes:64,capture_categories:['IMPORTANT_DISCOVERY'],visible_receipts:true}}));
  configureStorageLocation(root,config.project_id,{consent:true,expected_location_hash:null,mode:'PROJECT_LOCAL',storage_root:null});
  return{root,config,budget};
}
function capture(f:ReturnType<typeof setup>,key:string,content:string,mandatory=false,previous_revision_id:string|null=null){
  const source_path=`${key}.md`;fs.writeFileSync(path.join(f.root,source_path),content);
  return ok(captureLocalMemory(f.root,{workspace_id:'main',...task,memory_key:key,source_path,excerpt:content,kind:mandatory?'ConstraintRef':'Observation',roles:['developer'],mandatory,previous_revision_id}));
}
function fill(f:ReturnType<typeof setup>,desired:number,mandatory=false){
  const first=capture(f,'fill','x',mandatory),initial=ok(startStandaloneSession(f.root,task));
  const content='x'.repeat(1+desired-initial.context.payload_bytes);
  const saved=capture(f,'fill',content,mandatory,first.revision_id),full=ok(startStandaloneSession(f.root,task));
  assert.equal(full.context.payload_bytes,desired);assert.equal(full.handoff,null);
  return{saved,content,full};
}
function historical(f:ReturnType<typeof setup>,packageId:string){return ok(withProject(f.root,s=>s.getHandoffPackage(packageId),{readOnly:true}));}
function assertMeasured(value:any,limit:number){
  const m=value.budget.measured_bytes;
  assert.equal(value.budget.approved_limit_bytes,limit);assert.equal(value.budget.effective_limit_bytes,limit);
  assert.equal(m.context,Buffer.byteLength(value.context.payload,'utf8'));
  assert.equal(m.continuity,value.handoff.continuity===null?0:bytes(value.handoff.continuity));
  assert.equal(m.interpretation,bytes(value.handoff.interpretation));
  assert.equal(m.total,m.context+m.continuity+m.interpretation);assert.ok(m.total<=limit);
}

for(const limit of [16384,16000])test(`AC1/AC2 reserves interpretation before a near-full ${limit}-byte restore without dropping mandatory UTF8 content`,t=>{
  const f=setup(t,limit),required=capture(f,'required',constraint,true),near=fill(f,limit-64);
  assert.equal(near.full.context.request.payload_budget_bytes,limit);
  assert.match(near.full.context.payload,/保留所有必要约束/);
  const checkpoint=ok(checkpointStandaloneSession(f.root,{...task,...empty})),original=historical(f,checkpoint.package_id);
  const resumed=ok(startStandaloneSession(f.root,{...task,payload_budget_bytes:limit}));
  assertMeasured(resumed,limit);assert.match(resumed.context.payload,/保留所有必要约束/);
  assert.ok(resumed.context.revisions.includes(required.revision_id));assert.ok(!resumed.context.revisions.includes(near.saved.revision_id));
  assert.deepEqual(resumed.context.coverage.find((x:any)=>x.revision_id===near.saved.revision_id),{revision_id:near.saved.revision_id,state:'available_by_reference',reason:'payload_budget'});
  assert.notEqual(resumed.handoff.validation.status,'VALID');assert.equal(resumed.handoff.continuity,null);
  assert.equal(resumed.handoff.interpretation.applicability,'NOT_EVALUATED');
  assert.deepEqual(historical(f,checkpoint.package_id),original);assert.equal(readStandalonePolicy(f.root)!.policy.payload_budget_bytes,limit);
});

test('AC3 reservation alone preserves identical historical material and whole Chinese continuity as VALID',t=>{
  const f=setup(t),required=capture(f,'required',constraint,true),optional=capture(f,'small','核验现有来源，保持原始边界。');
  const state={completed:['已核对原始文件'],pending:['检查当前主机 🧭'],blocked:['未知状态仍保持 UNKNOWN'],next_steps:['先验证当前事实再执行']};
  const saved=ok(checkpointStandaloneSession(f.root,{...task,...state})),original=historical(f,saved.package_id);
  const resumed=ok(startStandaloneSession(f.root,task));assertMeasured(resumed,f.budget);
  assert.equal(resumed.handoff.validation.status,'VALID');assert.deepEqual(resumed.handoff.continuity,state);
  assert.equal(resumed.handoff.interpretation.applicability,'NOT_EVALUATED');assert.equal(resumed.handoff.interpretation.material_validation_only,true);
  assert.ok(resumed.context.request.payload_budget_bytes<f.budget);
  assert.deepEqual(new Set(resumed.context.revisions),new Set([required.revision_id,optional.revision_id]));
  assert.notEqual(resumed.context.content_hash,saved.context_manifest_hash);
  assert.deepEqual(historical(f,saved.package_id),original);
});

test('AC3 genuine caller budget changes remain INCOMPLETE even when internal body cap collides with the old request',t=>{
  const f=setup(t),oldCap=1000;
  ok(checkpointStandaloneSession(f.root,{...task,...empty,payload_budget_bytes:oldCap}));
  const wide=ok(startStandaloneSession(f.root,task));
  const reserve=bytes({...wide.handoff.interpretation,next_host_action:'VERIFY_CURRENT_FACTS_BEFORE_ACTING_ON_HISTORICAL_PENDING'});
  for(const cap of [oldCap-1,oldCap+reserve]){
    const resumed=ok(startStandaloneSession(f.root,{...task,payload_budget_bytes:cap}));
    assert.equal(resumed.handoff.validation.status,'INCOMPLETE');
    assert.deepEqual(resumed.handoff.validation.reason_codes,['REQUEST_CONTEXT_BUDGET_CHANGED']);
    assert.equal(resumed.handoff.continuity,null);assert.ok(resumed.budget.measured_bytes.total<=cap);
    if(cap===oldCap+reserve)assert.equal(resumed.context.request.payload_budget_bytes,oldCap);
  }
});

test('AC2 mandatory body that cannot fit beside reserved interpretation fails closed without modifying the checkpoint',t=>{
  const f=setup(t);fill(f,f.budget-64,true);
  const saved=ok(checkpointStandaloneSession(f.root,{...task,...empty})),original=historical(f,saved.package_id);
  const denied=startStandaloneSession(f.root,task);assert.equal(denied.ok,false);
  if(!denied.ok){assert.equal(denied.error.code,'BUDGET_UNSATISFIABLE');assert.match(denied.error.message,/Mandatory constraints exceed payload budget/);}
  assert.deepEqual(historical(f,saved.package_id),original);
});

test('AC2 interpretation-only and zero-body boundaries use exact UTF8 bytes without raising policy',t=>{
  const f=setup(t),oldCap=bytes(empty);
  ok(checkpointStandaloneSession(f.root,{...task,...empty,payload_budget_bytes:oldCap}));
  const wide=ok(startStandaloneSession(f.root,task));
  const reserve=bytes({...wide.handoff.interpretation,next_host_action:'VERIFY_CURRENT_FACTS_BEFORE_ACTING_ON_HISTORICAL_PENDING'});
  for(const cap of [oldCap,reserve-1]){
    const denied=startStandaloneSession(f.root,{...task,payload_budget_bytes:cap});
    assert.equal(denied.ok,false);if(!denied.ok)assert.equal(denied.error.code,'BUDGET_UNSATISFIABLE');
  }
  ok(checkpointStandaloneSession(f.root,{...task,...empty,payload_budget_bytes:reserve}));
  const exact=ok(startStandaloneSession(f.root,{...task,payload_budget_bytes:reserve}));
  assert.equal(exact.context.request.payload_budget_bytes,0);assert.equal(exact.context.payload_bytes,0);
  assert.equal(exact.handoff.validation.status,'INCOMPLETE');assert.deepEqual(exact.handoff.validation.reason_codes,['CONTINUITY_BUDGET_UNSATISFIABLE']);
  assert.equal(exact.handoff.continuity,null);assert.ok(exact.budget.measured_bytes.total<=reserve);
  assert.equal(readStandalonePolicy(f.root)!.policy.payload_budget_bytes,f.budget);
});

test('AC3 same revision IDs and binding view cannot hide changed live optional or mandatory sources',t=>{
  const f=setup(t);capture(f,'required',constraint,true);const optional=capture(f,'optional-source','完整的可选来源正文。');
  const saved=ok(checkpointStandaloneSession(f.root,{...task,...empty})),original=historical(f,saved.package_id);
  // These files are outside snapshot_files: binding/revision identity alone
  // cannot discharge the independent live-source checks or pack comparison.
  fs.writeFileSync(path.join(f.root,'optional-source.md'),'已修改的可选来源正文。');
  const withheld=ok(startStandaloneSession(f.root,task));
  assert.equal(withheld.handoff.validation.status,'STALE');assert.equal(withheld.handoff.continuity,null);
  assert.deepEqual(withheld.context.coverage.find((x:any)=>x.revision_id===optional.revision_id),{revision_id:optional.revision_id,state:'stale',reason:'source_changed'});
  fs.writeFileSync(path.join(f.root,'required.md'),'已修改的源正文，不能复用旧修订。');
  const denied=startStandaloneSession(f.root,task);assert.equal(denied.ok,false);
  if(!denied.ok)assert.equal(denied.error.code,'SOURCE_MISSING');
  assert.deepEqual(historical(f,saved.package_id),original);
});

test('AC3 role, version, allowed sources and changed snapshot keep their existing withholding boundaries',t=>{
  const f=setup(t);const required=capture(f,'required',constraint,true);
  ok(checkpointStandaloneSession(f.root,{...task,...empty}));
  assert.equal(ok(startStandaloneSession(f.root,{...task,role:'reviewer'})).handoff,null);
  assert.equal(ok(startStandaloneSession(f.root,{...task,task_version:'2'})).handoff,null);
  const denied=startStandaloneSession(f.root,{...task,allowed_source_ids:[]});assert.equal(denied.ok,false);
  if(!denied.ok)assert.equal(denied.error.code,'INPUT_INCOMPLETE');
  const revised=capture(f,'required','新的必要约束仍须完整保留。',true,required.revision_id);
  const changed=ok(startStandaloneSession(f.root,task));assert.equal(changed.handoff.validation.status,'STALE');
  assert.deepEqual(changed.handoff.validation.reason_codes,['CONTEXT_RECOMPILE_CHANGED']);assert.equal(changed.handoff.continuity,null);
  assert.ok(changed.context.revisions.includes(revised.revision_id));assert.ok(!changed.context.revisions.includes(required.revision_id));
  fs.writeFileSync(path.join(f.root,'state.md'),'Changed approved state.\n');
  const stale=ok(startStandaloneSession(f.root,task));assert.equal(stale.handoff.validation.status,'STALE');
  assert.deepEqual(stale.handoff.validation.reason_codes,['DECLARED_FILES_OR_RUNTIME_CHANGED']);assert.equal(stale.handoff.continuity,null);
  assert.ok(stale.context.revisions.includes(revised.revision_id));
});
