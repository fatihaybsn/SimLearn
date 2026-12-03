import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { canonicalJSON, createInferenceBundle, fingerprint, inferenceFormat, restoreCheckpoint, restoredSequence,
  resumeFormat, saveCheckpoint, serializeBundle, verifyEnvelope } from '../scenes/simlearn-cnn/engine/checkpoint.js';
import { sequence } from '../scenes/simlearn-cnn/engine/rng.js';
import { continueEpoch, createCheckpointRun, referenceCheckpoint, resumeBatchPlan,
  S14Contract } from '../scenes/simlearn-cnn/state/checkpoint-run.js';
import { createValidationRun } from '../scenes/simlearn-cnn/state/validation-run.js';

const {S09,S14}=Object.fromEntries(scenarioRecords().map(row=>[row.id,row]));
const source=S14.example_data.resume_state_fixture;
const expected=S14.expected_results;
const finish=run=>{while(run.step(run.frame().snapshot.snapshot_id)){}};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,a+' != '+b);
const reference=referenceCheckpoint();

test('S14 epoch boundary and independent float64 AdamW probe survive serialization',async()=>{
  const saved=await saveCheckpoint(reference);
  const copy=await restoreCheckpoint(serializeBundle(saved),S14Contract);
  assert.equal(copy.format,resumeFormat);
  assert.equal(copy.payload.epoch,expected.restore_epoch);
  near(copy.payload.theta.parameters[0].values[0],source.weight);
  near(copy.payload.bn.scalar.variance[0],source.bn_running.variance);
  const resumed=continueEpoch(copy.payload);
  const uninterrupted=continueEpoch(reference);
  for(const field of expected.matching_fields)assert.deepEqual(resumed[field],uninterrupted[field],field);
  assert.equal(resumed.next_epoch,expected.resume_epoch);
  assert.equal(resumed.global_step,expected.resume_first_global_step);
  const settings=S09.example_data.training_config;
  const [b1,b2]=settings.betas;
  const m=b1*source.adam_m+(1-b1)*source.probe_gradient_next;
  const v=b2*source.adam_v+(1-b2)*source.probe_gradient_next**2;
  const update=(m/(1-b1**resumed.global_step))/(Math.sqrt(v/(1-b2**resumed.global_step))+settings.epsilon);
  near(resumed.adam_m,m);near(resumed.adam_v,v);
  near(resumed.theta,source.weight*(1-source.lr*settings.weight_decay)-source.lr*update);
  assert.equal(resumed.optimizer_step,source.optimizer_step+1);
  const plan=resumeBatchPlan(copy.payload);
  assert.equal(plan.connection,'L060');assert.equal(plan.id,'control.resume_batch_plan');
  assert.equal(plan.offset,0);assert.equal(plan.epoch,4);
  assert.deepEqual(resumed.observed_batch_ids,resumed.sampler.order.slice(0,3));
  assert.equal(new Set(resumed.sampler.order).size,plan.refs.length);
});

test('Separate RNG streams resume exact state and reject an inconsistent cursor',()=>{
  const restored=restoredSequence(reference.rng.augmentation);
  const fromSeed=sequence(reference.rng.augmentation.seed,reference.rng.augmentation.domain);
  for(let i=0;i<reference.rng.augmentation.count;i++)fromSeed.next();
  assert.equal(restored.next(),fromSeed.next());
  assert.deepEqual(restored.record(),fromSeed.record());
  assert.equal(new Set(Object.values(reference.rng).map(row=>row.domain)).size,4);
  assert.throws(()=>restoredSequence({...reference.rng.sampleOrder,state:1}),/uyuşmuyor/);
  assert.throws(()=>restoredSequence({...reference.rng.sampleOrder,count:-1}),/geçersiz/);
});

test('Canonical fingerprint, cropped or tampered input, and valid but incompatible contracts',async()=>{
  const file=await saveCheckpoint(reference), text=serializeBundle(file);
  assert.equal(await fingerprint({b:1,a:{y:-0,x:1}}),await fingerprint({a:{x:1,y:-0},b:1}));
  assert.notEqual(canonicalJSON({x:-0}),canonicalJSON({x:0}));
  assert.throws(()=>canonicalJSON({x:NaN}),/sonlu/);
  await assert.rejects(restoreCheckpoint(text.slice(0,-4),S14Contract),/kesilmiş/);
  await assert.rejects(restoreCheckpoint(text.replace('"globalStep":66','"globalStep":67'),S14Contract),/SHA-256/);
  const mutable=JSON.parse(text),pending=restoreCheckpoint(mutable,S14Contract);
  mutable.payload.theta.parameters[0].values[0]=99;
  assert.equal((await pending).payload.theta.parameters[0].values[0],source.weight);
  for(const key of ['dataset','recipe','split','environment']){
    const other=await saveCheckpoint({...reference,contract:{...S14Contract,[key]:'other'}});
    await assert.rejects(restoreCheckpoint(serializeBundle(other),S14Contract),/uyumsuz/);
  }
  await assert.rejects(saveCheckpoint({...reference,sampler:{...reference.sampler,nextPosition:1}}),/epoch sınırı/);
  await assert.rejects(saveCheckpoint({...reference,bn:{scalar:{...reference.bn.scalar,variance:[-1]}}}),/BN tamponu/);
  const {scheduler,...partial}=reference;
  assert.ok(scheduler);
  await assert.rejects(saveCheckpoint(partial),/eksik/);
});

test('Inference has a different schema, immutable buffers, and a closed lock',async()=>{
  const model=await createInferenceBundle({...reference,policy:{temperature:1,rejectThreshold:null},reference:'S14/probe'});
  assert.equal(model.format,inferenceFormat);
  assert.equal('optimizer' in model.payload,expected.locked_inference_bundle_has_optimizer);
  for(const key of ['rng','sampler','scaler','scheduler'])assert.equal(key in model.payload,false);
  assert.equal(model.payload.testLock,true);
  assert.ok(Object.isFrozen(model.payload.theta.parameters[0].values));
  assert.deepEqual(await verifyEnvelope(serializeBundle(model),inferenceFormat),model);
  await assert.rejects(restoreCheckpoint(serializeBundle(model),S14Contract),/şeması/);
});

test('E14 validates before a fresh Q02 branch, preserves history and publishes each phase once',async()=>{
  const val=createValidationRun();
  finish(val);
  const run=createCheckpointRun(val.outputPort);
  const branch=run.frame().activeBranch;
  assert.equal(run.frame().best.snapshot.version,'fixture-epoch-3');
  assert.equal(run.file(),null);
  assert.equal(run.outputPort(),null);
  run.step();run.step();
  const saved=run.file();
  assert.ok(saved);
  assert.equal(run.outputPort(),null);
  await assert.rejects(run.importFile('{',branch),/kesilmiş/);
  assert.equal(run.frame().activeBranch,branch);
  assert.equal(await run.importFile(serializeBundle(saved),branch),true);
  assert.equal(run.frame().snapshot.event_id,'E14');
  assert.equal(run.frame().snapshot.state,'Q02');
  assert.notEqual(run.frame().activeBranch,branch);
  finish(run);
  const port=run.outputPort();
  assert.equal(port.state,'Q08');assert.equal(port.batchPlan.epoch,4);
  assert.equal(run.frame().result.match,expected.fixture_state_equals_uninterrupted);
  assert.ok(run.select(6));assert.equal(run.outputPort().snapshot_id,port.snapshot_id);
  assert.ok(run.seek(1,branch));assert.ok(run.frame().historical);
  assert.deepEqual(run.outputPort(),port);
  assert.equal(run.step(port.snapshot_id),false);
});

test('An in-flight restore cannot replace a newer branch or a released scene',async()=>{
  const run=createCheckpointRun(),saved=serializeBundle(await saveCheckpoint(reference));
  const first=run.importFile(saved,run.frame().activeBranch);
  run.configure({experiment:'inference'});
  assert.equal(await first,false);
  const active=run.frame().activeBranch;
  const controller=new AbortController();
  const second=run.importFile(saved,active,controller.signal);
  controller.abort();
  assert.equal(await second,false);
  assert.equal(run.frame().activeBranch,active);
  finish(run);
  assert.equal(run.outputPort().envelope.format,inferenceFormat);
});
