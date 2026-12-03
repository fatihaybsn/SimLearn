import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { appendMicro, commitWindow, makeEpochPlan, mergeLossStats, openWindow, prepareCommit, regularizeHead,
  trainingState, verifyResume } from '../scenes/simlearn-cnn/engine/training.js';
import { createOptimizerState } from '../scenes/simlearn-cnn/engine/optimizer.js';
import { createRunning, normalize2d } from '../scenes/simlearn-cnn/engine/batchnorm.js';
import { rgbFrame } from '../scenes/simlearn-cnn/engine/rgb.js';
import { createTrainingRun } from '../scenes/simlearn-cnn/state/training-run.js';
import { createSplitRun } from '../scenes/simlearn-cnn/state/split-run.js';
import { createRGBRun } from '../scenes/simlearn-cnn/state/rgb-run.js';
import { createBackboneRun } from '../scenes/simlearn-cnn/state/backbone-run.js';

const {S09,S07}=Object.fromEntries(scenarioRecords().map(row=>[row.id,row]));
const near=(n,e)=>assert.ok(Math.abs(n-e)<1e-9,n+' != '+e);
const finish=run=>{while(run.step(run.frame().snapshot.snapshot_id)) {}};
const cfg={seed:17,batchSize:32,epoch:1};
const small=ids=>{
  const train=ids.map((sample_id,i)=>({sample_id,group_id:'g'+i,truth:i%3,quality:'accepted'}));
  return {op_id:'O04',split:{split_version:'splitQA',dataset_version:'datasetQA',disjoint_verified:true,
    members:{train,val:[],test:[]},val_purposes:{selection:[],calibration:[]}}};
};

test('S09 O15 train plan, 700/32, reproducible order, partial window and resume guard',()=>{
  const split=createSplitRun();
  finish(split);
  const source=split.outputPort();
  const plan=makeEpochPlan(source,cfg);
  assert.equal(plan.windows.length,S09.expected_results.steps_for_700);
  assert.equal(plan.batches.at(-1).rows.length,S09.expected_results.last_batch_for_700);
  assert.equal(plan.rng.count,699);
  const reversed={...source,split:{...source.split,members:{...source.split.members,train:[...source.split.members.train].reverse()}}};
  assert.deepEqual(makeEpochPlan(reversed,cfg),plan);
  assert.notDeepEqual(makeEpochPlan(source,{...cfg,epoch:2}).batches,plan.batches);
  assert.equal(makeEpochPlan(source,{...cfg,dropLast:true}).omitted,28);
  assert.deepEqual(makeEpochPlan(source,{...cfg,accumulation:3}).windows.at(-1).micros,[21]);
  assert.equal(makeEpochPlan(source,{...cfg,stop:true}),null);
  assert.equal(verifyResume(plan,{plan_id:plan.id,cursor:8}),8);
  assert.throws(()=>verifyResume(plan,{plan_id:'other',cursor:8}),/Resume/);
  assert.throws(()=>makeEpochPlan(null,cfg),/manifesti gerekli/);
});

test('O18 source dropout, independent RNG, eval identity and label smoothing',()=>{
  const {dropout}=S09.example_data.demonstration_fixtures;
  const input={shape:[1,3],values:dropout.x};
  const options={probability:dropout.p,mask:dropout.mask,targets:[1],smoothing:.1};
  const train=regularizeHead(input,options);
  assert.deepEqual(train.headInput.values,S09.expected_results.dropout_train);
  [1/30,14/15,1/30].forEach((value,i)=>near(train.targets.values[0][i],value));
  const evaluation=regularizeHead(input,{...options,mode:'eval'});
  assert.deepEqual(evaluation.headInput.values,S09.expected_results.dropout_eval);
  assert.deepEqual(evaluation.targets,{kind:'hard',values:[1]});
  assert.equal(evaluation.dropout.rng,null);
  const first=regularizeHead(input,{probability:.5,seed:17,domain:'batch/1'});
  assert.deepEqual(regularizeHead(input,{probability:.5,seed:17,domain:'batch/1'}),first);
  assert.notEqual(regularizeHead(input,{probability:.5,seed:17,domain:'batch/2'}).dropout.rng.state,first.dropout.rng.state);
  assert.throws(()=>regularizeHead(input,{probability:1}),/Dropout/);
});

test('O29 combines true pay/denom and stages BN, optimizer, step and epoch as one immutable result',()=>{
  const plan=makeEpochPlan(small(['a','b','c']),{...cfg,batchSize:1,accumulation:2});
  const initial=createOptimizerState([{layer:'head',id:'W',shape:[1],values:[1],decay:true}],'theta/0');
  const bn=createRunning(1,{version:'bn/0'});
  const start=trainingState(initial,{plan,bn:{conv1:bn}});
  const opened=openWindow(start);
  function micro(transaction,i,loss,numerator,values){
    const source=transaction.bn.conv1;
    const norm=normalize2d({shape:[1,1,1,2],values},{running:source,version:'bn/'+(i+1)});
    return {id:'micro/'+i,batchIndex:i,weightVersion:transaction.base.theta.version,loss,
      gradients:[{layer:'head',id:'W',numerator:{shape:[1],values:[numerator]}}],
      bnBaseVersions:{conv1:source.version},bnPending:{conv1:norm.pending}};
  }
  const m0=micro(opened,0,{numerator:.4,denominator:2},2,[1,3]);
  const one=appendMicro(opened,m0);
  assert.equal(one.bn.conv1.count,1);
  assert.equal(start.bn.conv1.count,0);
  assert.throws(()=>appendMicro(one,m0),/sıra|tekrar/);
  assert.throws(()=>prepareCommit(one,{lr:.1},'theta/1'),/Yarım/);
  const m1=micro(one,1,{numerator:4.5,denominator:5},12,[7,9]);
  assert.throws(()=>appendMicro(one,{...m1,bnBaseVersions:{conv1:'bn/0'}}),/buffer sürümünü/);
  const full=appendMicro(one,m1);
  assert.throws(()=>prepareCommit(full,{lr:-1},'theta/1'),/LR/);
  assert.equal(start.globalStep,0);
  assert.equal(start.epochOnline.denominator,0);
  const draft=prepareCommit(full,{lr:.1},'theta/1');
  near(draft.loss.mean,.7);
  near(draft.candidate.traces[0].records[0].gradient,2);
  const committed=commitWindow(start,draft);
  assert.equal(committed.summary,null);
  assert.equal(committed.bn.conv1.count,2);
  near(committed.theta.parameters[0].values[0],.8);
  assert.throws(()=>commitWindow(committed,draft),/yinelenen/);
  const openLast=openWindow(committed);
  const last=appendMicro(openLast,micro(openLast,2,{numerator:.3,denominator:1},1,[4,6]));
  const done=commitWindow(committed,prepareCommit(last,{lr:.1},'theta/2'));
  near(done.summary.mean,5.2/8);
  assert.equal(done.summary.origin,'online');
  assert.equal(done.globalStep,2);
  assert.equal(done.theta.step,2);
  assert.equal(done.bn.conv1.count,3);
  near(mergeLossStats([{numerator:32*.6,denominator:32},{numerator:28*.9,denominator:28}]).mean,S09.expected_results.paired_loss);
});

test('L016 propagates the exact batch order through O27 and rejects stale plan and unauthorized edits',async()=>{
  const port=small(['a','b','c','d']);
  const training=createTrainingRun(()=>port);
  training.configure({source:'linked',batchSize:2,epoch:2,batchIndex:1,seed:31});
  const rgb=createRGBRun(()=>port,async(_split,row)=>{
    const offset=row.sample_id.codePointAt(0);
    return {image:rgbFrame(2,2,Uint8Array.of(offset,1,2,3,4,5,6,7,8,9,10,11)),orientation:1,rawSize:[2,2],sourceId:row.sample_id};
  },training.batchPort);
  await rgb.configure({source:'local',policy:'seeded',batchSource:'o15'});
  assert.match(rgb.frame().error,/L016/);
  finish(training);
  const batchPort=training.batchPort();
  const original=JSON.stringify(batchPort);
  assert.ok(training.select(0));
  assert.equal(JSON.stringify(training.batchPort()),original);
  await rgb.reset();
  assert.equal(rgb.frame().error,null);
  finish(rgb);
  assert.deepEqual(rgb.outputPort().batch.sample_refs.map(row=>row.sample_id),batchPort.batch.rows.map(row=>row.sample_id));
  assert.deepEqual(rgb.outputPort().batch.targets,batchPort.batch.rows.map(row=>row.truth));
  assert.equal(rgb.outputPort().batch_plan_snapshot,batchPort.snapshot_id);
  assert.equal(rgb.frame().result.items[0].augment.trace.epoch,2);
  training.reset();
  assert.equal(rgb.outputPort(),null);
});

test('O28 GAP→O18→O07 head, E03 atomic S07 transaction and view-only history',()=>{
  const rgb=createRGBRun();
  finish(rgb);
  const model=createBackboneRun(rgb.outputPort);
  model.configure({experiment:'forward',weights:'scratch'});
  finish(model);
  const run=createTrainingRun(undefined,model.outputPort);
  run.configure({experiment:'dropout',source:'linked',mode:'train'});
  assert.match(run.frame().error,/aynı model modunda/);
  run.configure({experiment:'dropout',source:'linked',mode:'eval'});
  finish(run);
  const head=run.regularizationPort();
  assert.deepEqual(head.headInput,model.outputPort().gap);
  assert.equal(head.targets,null);
  assert.deepEqual(run.frame().result.heads[0].logits,model.outputPort().head[0].logits);
  model.reset();
  assert.equal(run.regularizationPort(),null);
  run.configure({experiment:'transaction',failFirst:true});
  assert.match(run.frame().result.failure,/LR/);
  assert.equal(run.transactionPort(),null);
  finish(run);
  const committed=run.transactionPort();
  assert.equal(committed.state.globalStep,1);
  near(committed.state.theta.parameters.find(row=>row.id==='K').values[0],S07.expected_results.weights_after.K.flat(3)[0]);
  assert.ok(run.seek(2));
  assert.deepEqual(run.transactionPort(),committed);
  assert.equal(run.step(committed.snapshot_id),false);
});
