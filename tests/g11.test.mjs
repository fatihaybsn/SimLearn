import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { commitUpdate, createOptimizerState, plateauRate, proposeUpdate, scheduledRate } from '../scenes/simlearn-cnn/engine/optimizer.js';
import { createOptimizerRun } from '../scenes/simlearn-cnn/state/optimizer-run.js';
import { createBackwardRun } from '../scenes/simlearn-cnn/state/backward-run.js';

const {S07,S08,S10}=Object.fromEntries(scenarioRecords().map(row=>[row.id,row]));
const near=(value,expected)=>assert.ok(Math.abs(value-expected)<=1e-9,value+' != '+expected);
const finish=run=>{while(run.step(run.frame().snapshot.snapshot_id)) {}};
function compare(actual,expected) {
  const data=expected.flat(Infinity);
  assert.equal(actual.length,data.length);
  actual.forEach((value,i)=>near(value,data[i]));
}

test('S08 ZIP oracle: each of four optimizer sequences and all three quadratic LR traces',()=>{
  const run=createOptimizerRun();
  const {moments}=run.frame().result;
  const ref=S08.expected_results;
  for(const [method,rows] of Object.entries(moments)) compare(rows.map(row=>row.next),ref[method]);
  near(moments.adam[0].mHat,.4);
  near(moments.adam[0].vHat,.16);
  near(moments.adamw[0].decoupled,.01);
  run.configure({experiment:'quadratic'});
  run.frame().result.quadratic.forEach(({steps},i)=>compare(steps.map(row=>row.next),ref.quadratic_weights[i]));
});

test('Warm-up and cosine carry unit and monotone rate; S10 plateau uses absolute delta and distinct epoch state',()=>{
  const lr=index=>scheduledRate({kind:'linear_cosine',unit:'step',index,base:.1,warmup:2,total:6,minimum:.01});
  compare([0,1,2,4,6,9].map(i=>lr(i).value),[.05,.1,.1,.055,.01,.01]);
  assert.equal(lr(0).phase,'warmup');
  assert.equal(lr(4).unit,'step');
  const plan={base:.1,patience:1,factor:.5,minDelta:.01};
  let previous=null;
  const rows=S10.example_data.epoch_records.map(({epoch,val_ce:value})=>{
    previous=plateauRate(previous,{epoch,value},plan);
    return previous;
  });
  compare(rows.map(row=>row.lr),[.1,.1,.1,.1,.05]);
  assert.equal(rows.at(-1).unit,'epoch');
  assert.throws(()=>plateauRate(previous,{epoch:5,value:.5},plan),/epoch/);
  assert.throws(()=>scheduledRate({index:-1,base:.1}),/zamanlama/);
});

test('Pending and commit are atomic, reject replay, isolate groups and preserve frozen parameters',()=>{
  const theta=createOptimizerState([
    {layer:'conv',id:'K',shape:[1],values:[1],decay:true},
    {layer:'conv',id:'b',shape:[1],values:[1],decay:false},
    {layer:'head',id:'W',shape:[1],values:[1],decay:true},
  ],'theta/0');
  const gradient={id:'bwd.grads',weight_version:theta.version,snapshot_id:'gradient/1',gradients:[
    {layer:'conv',id:'K',update:{shape:[1],values:[.4]}},
    {layer:'conv',id:'b',update:{shape:[1],values:[.4]}},
    {layer:'head',id:'W',frozen:true,update:null},
  ]};
  const options={method:'sgd',lr:.1,weightDecay:.1};
  const candidate=proposeUpdate(theta,gradient,options,'theta/1');
  near(candidate.traces[0].records[0].coupled,.1);
  near(candidate.traces[1].records[0].coupled,0);
  const next=commitUpdate(theta,candidate);
  compare(next.parameters.map(row=>row.values[0]),[.95,.96,1]);
  assert.equal(next.parameters[2],theta.parameters[2]);
  assert.deepEqual(theta.parameters.map(row=>row.values[0]),[1,1,1]);
  assert.equal(theta.step,0);
  assert.equal(next.step,1);
  assert.throws(()=>commitUpdate(next,candidate),/yinelendi/);
  assert.throws(()=>proposeUpdate(next,{...gradient,weight_version:next.version},options,'theta/2'),/işlendi/);
  assert.throws(()=>proposeUpdate(theta,gradient,{...options,lr:-.1},'theta/1'),/LR/);
});

test('S07 same input after L045: exact new K/b/W/c, Z/A/h/logits, probability, loss and class',()=>{
  const run=createOptimizerRun();
  run.configure({experiment:'micro'});
  const expected=S07.expected_results;
  const {params,updated,activation,loss,Z,h}=run.frame().result;
  assert.equal(run.outputPort(),null);
  for(const id of ['K','b','W','c']) compare(params[id].values,expected.weights_after[id]);
  compare(Z,expected.forward_after.Z);
  compare(activation.values,expected.forward_after.A);
  compare(h,expected.forward_after.h);
  compare(updated.logits,expected.forward_after.logits);
  compare(loss.rows[0].probabilities,expected.forward_after.probabilities);
  near(loss.rows[0].loss,expected.forward_after.loss);
  assert.equal(loss.rows[0].prediction,1);
  while (run.frame().snapshot.type!=='commit') assert.ok(run.step());
  const published=run.outputPort();
  assert.equal(published.connection,'L045');
  finish(run);
  assert.deepEqual(run.outputPort(),published);
});

test('L043 handoff carries optimizer transaction identity, historical views cannot republish and stale blocks',()=>{
  const backward=createBackwardRun();
  const run=createOptimizerRun(backward.outputPort);
  run.configure({experiment:'micro',source:'linked'});
  assert.match(run.frame().error,/L043/);
  finish(backward);
  run.reset();
  const original=run.frame().snapshot;
  assert.ok(run.step(original.snapshot_id));
  assert.equal(run.step(original.snapshot_id),false);
  assert.equal(run.outputPort(),null);
  finish(run);
  const published=run.outputPort();
  assert.equal(published.gradient_id,backward.outputPort().snapshot_id);
  assert.ok(run.seek(2));
  assert.ok(run.select({param:'W',index:2}));
  assert.deepEqual(run.outputPort(),published);
  backward.reset();
  assert.equal(run.outputPort(),null);
  run.follow();
  assert.equal(run.frame().stale,true);
});
