import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { createRunning, normalize2d, normBackward } from '../scenes/simlearn-cnn/engine/batchnorm.js';
import { createBNRun, normSelection } from '../scenes/simlearn-cnn/state/bn-run.js';
import { createNeuronRun, neuronDefaults } from '../scenes/simlearn-cnn/state/neuron-run.js';
import { createWindowRun } from '../scenes/simlearn-cnn/state/window-run.js';

const finish=run=>{while (run.step(run.frame().snapshot.snapshot_id)) {}};

const source=scenarioRecords().find(row=>row.id==='S05');
const e=source.example_data, ref=source.expected_results;
const input={shape:e.view_shape,values:e.input};
const running=createRunning(1,{mean:[e.running_before[0]],variance:[e.running_before[1]]});
const spec={running,gamma:[e.gamma],beta:[e.beta],epsilon:e.epsilon,momentum:e.momentum};
const near=(value,expected,eps=1e-9)=>assert.ok(Math.abs(value-expected)<=eps,value+' != '+expected);

test('S05 running candidate, normalization, affine and held eval',()=>{
  const run=createBNRun();
  assert.equal(run.outputPort(),null);
  const initial=run.frame().result;
  while(run.step()) {}
  const {train,evaluation}=initial, unit=train.units[0];
  near(unit.mean,ref.mean);near(unit.variance,ref.biased_variance);near(unit.unbiased,ref.unbiased_variance);
  train.cells.forEach(({hat,y},i)=>{near(hat,ref.normalized[i]);near(y,ref.train_affine[i]);});
  near(train.pending.mean[0],ref.running_after[0]);near(train.pending.variance[0],ref.running_after[1]);
  assert.equal(evaluation.cells[0].x,ref.eval_input);
  near(evaluation.values[0],ref.eval_affine);
  assert.equal(evaluation.running,train.pending);
  assert.equal(evaluation.pending,null);
  assert.equal(run.outputPort().bn_version,train.pending.version);
  assert.equal(initial.evalGradient,null);
});

test('BatchNorm backward agrees with centered finite differences',()=>{
  const dy=[1,.4,-2,.8];
  const train=normalize2d(input,spec), result=normBackward(train,dy);
  const objective=(options,values)=>normalize2d({...input,values},options).values.reduce((s,v,i)=>s+v*dy[i],0);
  const h=1e-5;
  for (const [i,value] of e.input.entries()) {
    const lo=[...e.input], hi=[...e.input];
    lo[i]=value-h;hi[i]=value+h;
    near(result.dx[i],(objective(spec,hi)-objective(spec,lo))/(2*h),1e-8);
  }
  near(result.dgamma[0],(objective({...spec,gamma:[e.gamma+h]},e.input)-objective({...spec,gamma:[e.gamma-h]},e.input))/(2*h),1e-8);
  near(result.dbeta[0],dy.reduce((a,b)=>a+b,0));
  const held=normalize2d(input,{...spec,mode:'eval'});
  assert.throws(()=>normBackward(held,dy),/Eval/);
  const gradient=normBackward(held,dy,{evalInputOnly:true});
  near(gradient.dx[0],dy[0]*e.gamma/Math.sqrt(running.variance[0]+e.epsilon));
  assert.equal(gradient.dgamma,null);
});

test('Small batch guard and GroupNorm sample isolation',()=>{
  const singleton={shape:[1,1,1,1],values:[7]};
  assert.throws(()=>normalize2d(singleton,spec),/n > 1/);
  assert.equal(normalize2d(singleton,{method:'group'}).values[0],0);
  const source={shape:[2,2,1,2],values:[0,1,2,3,8,9,10,11]};
  const result=normalize2d(source,{method:'group',groups:1});
  result.values.slice(0,4).forEach((v,i)=>near(v,result.values[i+4]));
  assert.equal(result.units[0].indices.length,4);
  assert.equal(result.pending,null);
  assert.throws(()=>normalize2d(source,{method:'group',groups:3}),/bölmeli/);
});

test('Eval reads a detached, immutable running buffer and rejects invalid shapes, epsilon and momentum',()=>{
  const supplied={mean:[0],variance:[1],version:'frozen',count:9};
  const before=JSON.stringify(supplied);
  const pass=normalize2d(input,{...spec,mode:'eval',running:supplied});
  assert.equal(JSON.stringify(supplied),before);
  assert.equal(JSON.stringify(pass.running),before);
  supplied.mean[0]=20;
  assert.equal(JSON.stringify(pass.running),before);
  assert.throws(()=>{pass.running.mean[0]=9;},TypeError);
  assert.equal(pass.pending,null);
  assert.throws(()=>normalize2d({...input,shape:[1,1,2]},spec),/NCHW/);
  assert.throws(()=>normalize2d({...input,values:[1,2,3]},spec),/boyutu/);
  assert.throws(()=>normalize2d(input,{...spec,running:{...running,variance:[-1]}}),/negatif/);
  for (const invalid of [{epsilon:0},{epsilon:-1},{momentum:-.01},{momentum:1.01}]) {
    assert.throws(()=>normalize2d(input,{...spec,...invalid}),/epsilon veya momentum/);
  }
});

test('O11 scopes pending state to train, E13 changes only the view and E15 preserves historical snapshots',()=>{
  const run=createBNRun();
  const initial=run.frame().result;
  const digest=JSON.stringify(initial);
  assert.equal(run.frame().snapshot.event_id,'E01');
  assert.ok(run.step('BN-001/0'));
  assert.equal(run.step('BN-001/0'),false);
  assert.equal(run.pendingPort(),null);
  finish(run);
  const published=run.outputPort();
  const pending=run.pendingPort();
  assert.equal(pending.id,'fwd.bn_pending');
  assert.equal(pending.buffer,initial.train.pending);
  assert.equal(published.trace.running,initial.train.pending);
  assert.equal(published.trace.pending,null);
  assert.ok(run.seek(5,'BN-001'));
  assert.ok(run.select(2));
  assert.equal(normSelection(run.frame()).cell.x,5);
  assert.equal(run.frame().viewEvent,'E13');
  assert.deepEqual(run.outputPort(),published);
  assert.equal(JSON.stringify(initial),digest);
  run.configure({mode:'eval',evalDerivative:true});
  assert.equal(run.frame().snapshot.event_id,'E11');
  assert.equal(run.pendingPort(),null);
  assert.equal(run.outputPort(),null);
  const evaluation=run.frame().result;
  assert.equal(evaluation.evaluation.running,evaluation.running);
  assert.equal(evaluation.evalGradient.dgamma,null);
  finish(run);
  assert.equal(run.pendingPort(),null);
  run.reset();
  assert.equal(run.frame().snapshot.event_id,'E15');
  assert.equal(run.outputPort(),null);
  assert.ok(run.seek(5,'BN-001'));
  assert.equal(JSON.stringify(run.frame().result),digest);
});

test('L027 and L028 publish the same resolved revisions through conv, BN and activation',()=>{
  const conv=createWindowRun();
  const bn=createBNRun(conv.outputPort);
  const relu=createNeuronRun(conv.outputPort,bn.outputPort);
  bn.configure({source:'conv',mode:'train'});
  assert.match(bn.frame().error,/L027/);
  relu.configure({...neuronDefaults,experiment:'bn'});
  assert.match(relu.frame().error,/L028/);

  finish(conv);
  const upstream=conv.outputPort();
  bn.reset();
  assert.equal(bn.frame().snapshot.source_snapshot_id,upstream.snapshot_id);
  assert.equal(bn.outputPort(),null);
  finish(bn);
  const norm=bn.outputPort();
  assert.equal(norm.scenario_id,'S04');
  assert.equal(norm.source_tensor_revision,upstream.tensor_revision);
  assert.equal(norm.weight_version,upstream.weight_version);
  const [N,C,H,W]=norm.shape;
  const reference=normalize2d(upstream,{...spec,running:createRunning(C),
    gamma:Array(C).fill(e.gamma),beta:Array(C).fill(e.beta)});
  assert.equal(reference.units[0].count,N*H*W);
  assert.deepEqual(norm.values,reference.values);
  relu.reset();
  finish(relu);
  const activation=relu.activationPort();
  assert.equal(activation.scenario_id,norm.scenario_id);
  assert.equal(activation.source_snapshot_id,norm.snapshot_id);
  assert.equal(activation.source_tensor_revision,norm.tensor_revision);
  assert.deepEqual(activation.values,norm.values.map(v=>Math.max(0,v)));

  conv.reset();
  assert.equal(bn.frame().stale,true);
  assert.equal(relu.frame().stale,true);
  assert.equal(bn.outputPort(),null);
  assert.equal(bn.pendingPort(),null);
  assert.equal(relu.activationPort(),null);
});
