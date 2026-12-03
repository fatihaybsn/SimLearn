import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { createRunning, normalize2d, normBackward } from '../scenes/simlearn-cnn/engine/batchnorm.js';
import { createBNRun } from '../scenes/simlearn-cnn/state/bn-run.js';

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
