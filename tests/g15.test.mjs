import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { compareValCandidates, evaluateValidation, selectEpoch } from '../scenes/simlearn-cnn/engine/validation.js';
import { createValidationRun } from '../scenes/simlearn-cnn/state/validation-run.js';
import { initializeWeights } from '../scenes/simlearn-cnn/engine/neuron.js';
import { topology } from '../scenes/simlearn-cnn/engine/backbone.js';
import { createTrainingRun } from '../scenes/simlearn-cnn/state/training-run.js';
import { createOptimizerRun } from '../scenes/simlearn-cnn/state/optimizer-run.js';

const {S06,S10}=Object.fromEntries(scenarioRecords().map(row=>[row.id,row]));
const finish=run=>{while(run.step(run.frame().snapshot.snapshot_id)) {}};
const near=(n,e)=>assert.ok(Math.abs(n-e)<1e-9,n+' != '+e);
const members=(name,labels)=>labels.map((truth,i)=>({sample_id:name+i,group_id:name+'-g'+i,truth,quality:'accepted'}));
const selected=members('select',[0,2]),calibration=members('cal',[1]),testRows=members('test',[2]);
const splitPort={op_id:'O04',split:{split_version:'split/qa',disjoint_verified:true,test_locked:true,
  members:{train:members('train',[0,0,2]),val:[...selected,...calibration],test:testRows},
  val_purposes:{selection:selected,calibration}}};
const plan=topology(S06.example_data.architecture,{resolution:8});
const weights=initializeWeights(plan.weights,{seed:17,version:'theta/qa'});
const batch=rows=>({X:{shape:[rows.length,3,8,8],values:Array.from({length:rows.length*192},(_,i)=>Math.sin(i*.11))},
  sample_refs:rows.map(({sample_id,group_id})=>({sample_id,group_id})),targets:rows.map(({truth})=>truth)});
const inputs={plan,weights,recipeId:'rgb-qa',sourceId:'head/1',epoch:3,batch:batch(selected),splitPort};

test('S10 early stop E10/E06, epoch 3 immutable snapshot, epoch 5 and locked history',()=>{
  const run=createValidationRun();
  assert.equal(run.outputPort(),null);
  run.step();assert.equal(run.frame().snapshot.event_id,'E10');
  finish(run);
  const port=run.outputPort();
  assert.equal(port.best.epoch,S10.expected_results.best_epoch);
  assert.equal(port.logs.at(-1).epoch,S10.expected_results.stop_epoch);
  assert.equal(port.badEpochs,S10.expected_results.bad_epochs_at_stop);
  assert.equal(port.best.snapshot.version,S10.example_data.bundle.weights_version);
  assert.equal(port.event_id,'E06');
  assert.equal(port.test_lock,true);
  assert.equal(port.valRows,null);
  assert.ok(run.seek(6));assert.ok(run.select(1));
  assert.deepEqual(run.outputPort(),port);
  assert.equal(run.step(port.snapshot_id),false);
});

test('O19 strict min_delta, independent best copy, no partial/missing validation',()=>{
  const theta={version:'w1',buffers:[.2,1]};
  const first={epoch:1,purpose:'selection',readOnly:true,val_macro_f1:.75,val_ce:.6,snapshot:theta};
  const best=selectEpoch(null,first);
  theta.buffers[0]=99;
  assert.equal(best.best.snapshot.buffers[0],.2);
  assert.throws(()=>{best.best.snapshot.buffers[0]=10;},TypeError);
  const tie=selectEpoch(best,{...first,snapshot:{version:'w2'},epoch:2,val_macro_f1:.755});
  assert.equal(tie.best,best.best);assert.equal(tie.badEpochs,1);
  assert.throws(()=>selectEpoch(tie,{...first,epoch:4}),/selection epoch/);
  assert.throws(()=>selectEpoch(tie,{...first,epoch:3,val_ce:NaN}),/selection epoch/);
  const improved=selectEpoch(tie,{...first,snapshot:{version:'w3'},epoch:3,val_macro_f1:.756});
  assert.equal(improved.badEpochs,0);assert.equal(improved.best.epoch,3);
});

test('O30 eval/no-grad whole selection and independent O53 calibration preserve theta, BN and optimizer',()=>{
  const before=JSON.stringify(weights),val=evaluateValidation(inputs);
  assert.equal(JSON.stringify(weights),before);
  assert.equal(JSON.stringify(val.snapshot.weights),before);
  assert.equal(val.readOnly,true);assert.equal(val.testLock,true);
  assert.deepEqual(val.rows.map(row=>row.sample_id),selected.map(row=>row.sample_id));
  near(val.val_ce,val.metrics.nll);
  near(val.baseline.accuracy,.5);
  const cal=evaluateValidation({...inputs,purpose:'calibration',batch:batch(calibration)});
  assert.deepEqual(cal.rows.map(row=>row.sample_id),calibration.map(row=>row.sample_id));
  assert.throws(()=>selectEpoch(null,cal),/selection epoch/);
  assert.throws(()=>evaluateValidation({...inputs,batch:batch([selected[0]])}),/tamamı/);
  assert.throws(()=>evaluateValidation({...inputs,batch:batch([selected[0],testRows[0]])}),/Yetkisiz/);
});

test('L052 and L053 published branches, one-variable candidate matching, stale source',()=>{
  let input={...inputs,splitVersion:splitPort.split.split_version,purpose:'selection'};
  const run=createValidationRun(()=>input,()=>splitPort);
  run.configure({source:'linked',epoch:3});
  finish(run);
  const pick=run.outputPort();
  assert.equal(pick.best.snapshot.version,weights.version);
  const validation=run.frame().result.epochs[0].report;
  const changed=compareValCandidates({...validation,config:{lr:.1}}, {...validation,config:{lr:.2}});
  assert.equal(changed.field,'lr');
  assert.throws(()=>compareValCandidates({...validation,config:{lr:.1,batch:1}}, {...validation,config:{lr:.2,batch:2}}),/Tek değişkenli/);
  input={...input,sourceId:'head/2',purpose:'calibration',batch:batch(calibration)};
  assert.equal(run.outputPort(),null);
  run.configure({source:'linked',purpose:'calibration',epoch:4});
  finish(run);
  assert.equal(run.outputPort().connection,'L053');
  assert.equal(run.outputPort().rows[0].sample_id,calibration[0].sample_id);
  assert.equal(run.outputPort().best,undefined);
});

test('L054 stops the next bound epoch and L055 drives plateau without changing the best snapshot',()=>{
  let input={...inputs,splitVersion:splitPort.split.split_version,purpose:'selection'};
  const val=createValidationRun(()=>input,()=>splitPort);
  const train=createTrainingRun(()=>splitPort,undefined,undefined,val.stopPort);
  const optimizer=createOptimizerRun(undefined,val.outputPort);
  val.configure({source:'linked',epoch:3,patience:1});
  finish(val);
  const best=val.outputPort().best;
  train.configure({source:'linked',honorStop:true,epoch:4});
  assert.equal(train.frame().error,undefined);
  input={...input,sourceId:'head/2'};
  assert.equal(train.batchPort(),null);
  val.configure({source:'linked',epoch:4,patience:1,continuation:true});
  finish(val);
  assert.deepEqual(val.outputPort().best,best);
  assert.equal(val.outputPort().stop,true);
  train.reset();
  assert.match(train.frame().error,/O19 durdurdu/);
  optimizer.configure({experiment:'schedule',scheduler:'plateau',valSource:'o19'});
  finish(optimizer);
  assert.equal(optimizer.frame().result.valSnapshot,val.outputPort().snapshot_id);
  assert.equal(optimizer.frame().result.schedule.at(-1).epoch,4);
});
