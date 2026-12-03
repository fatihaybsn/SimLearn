import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { PoolingInputError, headCosts, poolBackward, receptiveFootprint, spatialPlan, spatialPool } from '../scenes/simlearn-cnn/engine/pooling.js';
import { createPoolingRun, selectedRF } from '../scenes/simlearn-cnn/state/pooling-run.js';
import { createNeuronRun } from '../scenes/simlearn-cnn/state/neuron-run.js';
import { createWindowRun } from '../scenes/simlearn-cnn/state/window-run.js';

const oracle=scenarioRecords();
const source=id=>oracle.find(row=>row.id===id).expected_results;
const finish=run=>{while(run.step()){} return run.frame();};
const poolOpts={kind:'max',kernel:[2,2],stride:[2,2],pad:[0,0]};

test('S04 canonical Max, first row-major ties and GAP',()=>{
  const run=createPoolingRun();
  assert.equal(run.outputPort(),null);
  const {result}=finish(run);
  const ref=source('S04');
  assert.deepEqual(result.pool.source.values,ref.A.flat(2));
  assert.deepEqual(result.pool.values,ref.max);
  assert.deepEqual(result.pool.records.map(row=>row.winner.hw),ref.max_indices_hw);
  assert.deepEqual(result.backward.values,[0,1,0,0,1,0,0,0]);
  run.configure({kind:'gap'});
  const gap=finish(run).result;
  assert.deepEqual(gap.gap.dense,{shape:[1,2],values:ref.gap});
  assert.deepEqual(gap.backward.values,Array(8).fill(.25));
  assert.equal(run.outputPort().headInput,null);
});

test('Average counts valid cells, negative padded max, empty, invalid shape and backward size guards',()=>{
  const input={shape:[1,1,2,2],values:[-4,-1,-3,-2]};
  const padded={...poolOpts,pad:[1,1],stride:[1,1]};
  const avg=spatialPool(input,{...padded,kind:'average'});
  assert.equal(avg.records[0].terms.length,4);
  assert.equal(avg.records[0].count,1);
  assert.equal(avg.records[0].value,-4);
  assert.equal(avg.records[4].value,-2.5);
  const max=spatialPool(input,padded);
  assert.equal(max.records[0].value,-4);
  assert.equal(max.records[4].value,-1);
  assert.throws(()=>spatialPool(input,{...padded,pad:[2,2]}),/Boş pooling/);
  assert.throws(()=>spatialPool({shape:[1,1,1,1],values:[Infinity]},padded),PoolingInputError);
  assert.throws(()=>spatialPool(input,{...padded,pad:[-1,0]}),PoolingInputError);
  assert.throws(()=>poolBackward(max,[1]),PoolingInputError);
});

test('Overlap uses scatter-add with immutable cache and sample/channel isolation',()=>{
  const line={shape:[2,1,1,3],values:[0,4,0,3,0,1]};
  const opts={kernel:[1,2],stride:[1,1],pad:[0,0]};
  const max=spatialPool(line,{...opts,kind:'max'});
  assert.deepEqual(max.values,[4,4,3,1]);
  assert.deepEqual(poolBackward(max,[2,3,-5,7]).values,[0,5,0,-5,0,7]);
  const avg=spatialPool(line,{...opts,kind:'average'});
  const grad=poolBackward(avg,[2,4,6,8]);
  assert.deepEqual(grad.values,[1,3,2,3,7,4]);
  assert.equal(grad.scatter[1][0].running,3);
  assert.ok(Object.isFrozen(avg.records[0].terms));
  assert.deepEqual(line.values,[0,4,0,3,0,1]);
});

test('L032 GAP composes with local pooling and backward applies both caches',()=>{
  const run=createPoolingRun();
  run.configure({kind:'max',chain:'thenGap',stride:1,gradient:8});
  const {result}=finish(run);
  assert.deepEqual(result.gap.dense.values,[3.5,1.5]);
  assert.deepEqual(result.secondary.values,[8,8]);
  assert.deepEqual(result.backward.values,[0,8,0,0,8,0,0,0]);
  assert.equal(run.outputPort().gapCache.source.shape.join(),'1,2,1,1');
});

test('S06 layer RF recurrence, actual clipped offset and dilation holes',()=>{
  const run=createPoolingRun();
  run.configure({experiment:'rf'});
  const view=finish(run);
  assert.deepEqual(view.result.plan.slice(1).map(row=>row.r[0]),source('S04').main_rf);
  assert.deepEqual(view.result.plan.slice(1).map(row=>row.jump[0]),[1,2,2,4,4,8]);
  assert.deepEqual(view.result.plan.at(-1).shape,source('S06').block_output_chw.at(-1).slice(1));
  const corner=selectedRF(view).input;
  assert.deepEqual(corner.bounds,[[-7,15],[-7,15]]);
  assert.equal(corner.realCount,225);
  assert.equal(corner.theoreticalCount,484);
  assert.equal(run.select({type:'rf',i:27}),true);
  assert.equal(selectedRF(run.frame()).input.realCount,484);
  assert.equal(run.select({type:'rf',i:64}),false);
  const simple=spatialPlan([7,7],[{id:'dil',kernel:[2,2],stride:[1,1],pad:[1,1],dilation:[3,3]}]);
  const dil=receptiveFootprint(simple,1,[1,1]);
  assert.deepEqual(dil.input.reached,[[0,3],[0,3]]);
  assert.deepEqual(dil.input.bounds,[[0,4],[0,4]]);
  assert.equal(dil.input.realCount,4);
  run.configure({experiment:'rf',dilation:2});
  assert.equal(finish(run).result.plan.at(-1).r[0],30);
});

test('Stride conv uses same weights, changes sampling and MAC. S06 flatten/head cost includes bias',()=>{
  const run=createPoolingRun();
  run.configure({experiment:'compare'});
  const {result}=finish(run);
  assert.deepEqual(result.direct.z.values,source('S04').stride2.flat(2));
  assert.deepEqual(result.direct.activation.values,[0,1.5]);
  assert.deepEqual(result.pool.values,[3.5,1.5]);
  assert.equal(result.common.engine.parameters,result.direct.engine.parameters);
  assert.deepEqual([result.common.engine.macsPerSample,result.direct.engine.macsPerSample],[64,16]);
  assert.deepEqual(headCosts([1,64,8,8],3),[
    {name:'GAP',features:64,parameters:195,mac:192},
    {name:'Flatten',features:4096,parameters:12291,mac:12288},
  ]);
});

test('O08→O10 uses a released revision. O10→S07 O07 uses only direct micro GAP',()=>{
  const conv=createWindowRun();
  const neuron=createNeuronRun(conv.outputPort,undefined,()=>pool.outputPort());
  const pool=createPoolingRun(neuron.activationPort);
  pool.configure({source:'linked'});
  assert.match(pool.frame().error,/L031/);
  finish(conv);
  neuron.configure({experiment:'conv'});
  finish(neuron);
  pool.configure({source:'linked'});
  finish(pool);
  const active=pool.outputPort();
  assert.equal(active.source_snapshot_id,neuron.outputPort().snapshot_id);
  assert.deepEqual(active.pooled.values,[3.5,1.5]);
  assert.equal(pool.seek(1),true);
  assert.equal(pool.outputPort().snapshot_id,active.snapshot_id);
  conv.reset();
  pool.follow();
  assert.equal(pool.outputPort(),null);
  assert.equal(pool.frame().stale,true);
  pool.configure({source:'s07',kind:'max'});
  assert.match(pool.frame().error,/GAP/);
  pool.configure({source:'s07',kind:'gap'});
  const ready=pool.frame().snapshot.snapshot_id;
  assert.equal(pool.step(ready),true);
  assert.equal(pool.step(ready),false);
  finish(pool);
  assert.deepEqual(pool.outputPort().headInput.values,source('S07').forward_before.h);
  neuron.configure({experiment:'head',headSource:'pool'});
  finish(neuron);
  assert.equal(neuron.outputPort().source_snapshot_id,pool.outputPort().snapshot_id);
  assert.deepEqual(neuron.outputPort().logits,source('S07').forward_before.logits);
  pool.reset();
  assert.equal(pool.frame().snapshot.event_id,'E15');
  assert.equal(neuron.outputPort(),null);
});
