import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { focalPoint, inverseFrequency, naturalSupport, replacementSample } from '../scenes/simlearn-cnn/engine/imbalance.js';
import { createSplitRun } from '../scenes/simlearn-cnn/state/split-run.js';
import { createImbalanceRun } from '../scenes/simlearn-cnn/state/imbalance-run.js';
import { createTrainingRun } from '../scenes/simlearn-cnn/state/training-run.js';
import { createLossRun } from '../scenes/simlearn-cnn/state/loss-run.js';
import { rgbFrame, stackTensors } from '../scenes/simlearn-cnn/engine/rgb.js';
import { createRGBRun } from '../scenes/simlearn-cnn/state/rgb-run.js';

const source=scenarioRecords().find(row=>row.id==='S12');
const expected=source.expected_results,fixture=source.example_data;
const near=(n,e)=>assert.ok(Math.abs(n-e)<1e-9,n+' != '+e);
const finish=run=>{while(run.step(run.frame().snapshot.snapshot_id)) {}};

test('S12 train counts, inverse frequency, weighted numerator and two gradient scales match the ZIP oracle',()=>{
  const run=createImbalanceRun();
  const {support,weights,diagnostic}=run.frame().result;
  assert.deepEqual(support.counts,fixture.class_counts);
  weights.forEach((weight,i)=>near(weight,expected.class_weights[i]));
  near(diagnostic.numerator,2.2);
  near(diagnostic.denominator,7/3);
  near(diagnostic.value,expected.weighted_ce);
  diagnostic.scales.forEach((scale,i)=>near(scale,expected.gradient_scales[i]));
  assert.throws(()=>inverseFrequency([350,210,0]),/pozitif destek/);
  run.configure({policy:'unweighted'});finish(run);
  assert.equal(run.weightsPort(),null);
  assert.equal(run.frame().result.diagnostic.value,.75);
});

test('Replacement draws reproduce exactly, preserve physical identities, and reject eval',()=>{
  const split=createSplitRun();
  finish(split);
  const {train,val,test}=split.outputPort().split.members;
  const n=naturalSupport(train);
  assert.deepEqual(n.counts,fixture.class_counts);
  assert.deepEqual(n.groups,[35,21,14]);
  const options={draws:fixture.sampler_draws,seed:fixture.seed,domain:'O21'};
  const first=replacementSample(train,options);
  first.expected.forEach((e,i)=>near(e,expected.expected_samples_per_class[i]));
  assert.equal(first.histogram.reduce((total,count)=>total+count,0),700);
  assert.ok(first.repeats>0&&first.uniqueGroups>0&&first.maxGroupHits>1);
  assert.equal(new Set(first.ordered.map(row=>row.draw_id)).size,700);
  assert.deepEqual(replacementSample([...train].reverse(),options),first);
  assert.notDeepEqual(replacementSample(train,{...options,seed:8}).histogram,first.histogram);
  const forbidden=new Set([...val,...test].map(row=>row.sample_id));
  assert.ok(first.ordered.every(row=>!forbidden.has(row.sample_id)));
  assert.throws(()=>replacementSample(train,{...options,mode:'eval'}),/yalnız train/);
  const easy=focalPoint(.9),hard=focalPoint(.2);
  assert.ok(easy.factor<hard.factor);
  near(focalPoint(.2,{gamma:0}).focal,hard.ce);
});

test('L057 replays O21 draws in O15, separates draw and sample identities and invalidates old policy',()=>{
  const split=createSplitRun();
  const o21=createImbalanceRun(split.outputPort);
  const o15=createTrainingRun(split.outputPort,undefined,o21.samplerPort);
  o21.configure({source:'linked',policy:'weighted_sampler'});
  assert.match(o21.frame().error,/O04/);
  finish(split);
  o21.reset();finish(o21);
  const draws=o21.frame().result.sampled.ordered;
  assert.equal(o21.weightsPort(),null);
  o15.configure({source:'linked',sampler:'o21'});finish(o15);
  const plan=o15.frame().result.plan, port=o15.batchPort();
  assert.equal(port.samplerSnapshot,o21.samplerPort().snapshot_id);
  assert.deepEqual(plan.batches.flatMap(batch=>batch.rows.map(row=>row.sample_id)),draws.map(row=>row.sample_id));
  const same=draws.find((row,i)=>draws.findIndex(x=>x.sample_id===row.sample_id)<i);
  const another=draws.find(row=>row.sample_id===same.sample_id);
  const batch=stackTensors([same,another].map(row=>({id:row.sample_id,drawId:row.draw_id,truth:row.truth,
    tensor:{shape:[3,1,1],values:[.1,.2,.3]}})),{targets:true});
  assert.equal(batch.sample_refs[0].sample_id,batch.sample_refs[1].sample_id);
  assert.notEqual(batch.sample_refs[0].draw_id,batch.sample_refs[1].draw_id);
  o21.reset();
  assert.equal(o15.batchPort(),null);
});

test('L056 binds reduction to O21 and blocks weighting after replacement on the same model',()=>{
  const o21=createImbalanceRun(),loss=createLossRun(undefined,undefined,o21.weightsPort);
  loss.configure({source:'s12',reduction:'weighted',weightSource:'o21'});
  assert.match(loss.frame().error,/L056/);
  finish(o21);
  loss.reset();finish(loss);
  assert.equal(o21.samplerPort(),null);
  assert.equal(loss.frame().result.policy.snapshot_id,o21.weightsPort().snapshot_id);
  near(loss.outputPort().total.value,expected.weighted_ce);
  o21.reset();
  assert.equal(loss.outputPort(),null);
  const synthetic={id:'fwd.logits',scenario_id:'S06',shape:[1,3],snapshot_id:'head/1',
    values:[1,2,3],targets:[1],sampler_snapshot:'sampler/1'};
  const sampled=createLossRun(undefined,()=>synthetic);
  sampled.configure({source:'backbone',reduction:'weighted'});
  assert.match(sampled.frame().error,/ayrı deney/);
  sampled.configure({source:'backbone',reduction:'mean'});
  finish(sampled);
  assert.ok(sampled.gradientPort());
});

test('O27 preserves duplicate physical samples as distinct authorized L057 draws',async()=>{
  const train=['a','b','c'].map((sample_id,truth)=>({sample_id,group_id:'g'+truth,truth,quality:'accepted'}));
  const split={op_id:'O04',split:{split_version:'splitQA',dataset_version:'qa',disjoint_verified:true,
    members:{train,val:[],test:[]},val_purposes:{selection:[],calibration:[]}}};
  const policy=createImbalanceRun(()=>split);
  policy.configure({source:'linked',policy:'weighted_sampler',draws:9});
  finish(policy);
  const planner=createTrainingRun(()=>split,undefined,policy.samplerPort);
  planner.configure({source:'linked',sampler:'o21',batchSize:9});
  finish(planner);
  const loaded=[];
  const rgb=createRGBRun(()=>split,async(_split,row)=>{
    loaded.push(row.sample_id);
    return {image:rgbFrame(2,2,Uint8Array.of(1,2,3,4,5,6,7,8,9,10,11,12)),
      orientation:1,rawSize:[2,2],sourceId:row.sample_id};
  },planner.batchPort);
  await rgb.configure({source:'local',policy:'off',batchSource:'o15'});
  assert.equal(rgb.frame().error,null);
  finish(rgb);
  const port=rgb.outputPort();
  assert.equal(port.sampler_snapshot,policy.samplerPort().snapshot_id);
  assert.deepEqual(port.batch.X.shape,[9,3,64,64]);
  assert.deepEqual(port.batch.sample_refs.map(row=>row.draw_id),planner.batchPort().batch.rows.map(row=>row.draw_id));
  assert.equal(loaded.length,3);
});
