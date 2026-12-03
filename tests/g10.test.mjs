import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { createBackwardRun, backwardProbe } from '../scenes/simlearn-cnn/state/backward-run.js';
import { createLossRun } from '../scenes/simlearn-cnn/state/loss-run.js';
import { createCorrelation } from '../scenes/simlearn-cnn/engine/correlation.js';
import { crossEntropy } from '../scenes/simlearn-cnn/engine/cross-entropy.js';
import { activateTensor, affine, initializeWeights } from '../scenes/simlearn-cnn/engine/neuron.js';
import { poolBackward, spatialMeanFeatures, spatialPool } from '../scenes/simlearn-cnn/engine/pooling.js';
import { backboneBackward, convolutionBackward, dropoutBackward, mergeGradients, residualBackward } from '../scenes/simlearn-cnn/engine/backward.js';
import { forwardBackbone, topology } from '../scenes/simlearn-cnn/engine/backbone.js';

const {S04,S06,S07}=Object.fromEntries(scenarioRecords().map(row=>[row.id,row]));
const ref=S07.expected_results.gradients;
const finish=run=>{while (run.step(run.frame().snapshot.snapshot_id)) {}};
const near=(value,expected,tolerance=1e-9)=>assert.ok(Math.abs(value-expected)<=tolerance,value+' != '+expected);
function compare(actual,expected) {
  const flattened=expected.flat(Infinity);
  assert.equal(actual.length,flattened.length);
  actual.forEach((value,i)=>near(value,flattened[i]));
}

test('S07 all O16 gradients and the four shared K contributions follow the ZIP oracle',()=>{
  const run=createBackwardRun();
  const {result}=run.frame();
  const conv=result.convs[0].trace;
  compare(result.port.values,ref.dLogits);
  compare(result.dense.dx.values,ref.dh);
  compare(result.dZ.values,ref.dZ);
  compare(conv.dk.values,ref.dK);
  compare(conv.db.values,ref.db);
  compare(result.dense.dw.values,ref.dW);
  compare(result.dense.db.values,ref.dc);
  compare(conv.dx.values,ref.dX);
  const trace=backwardProbe(run.frame());
  assert.deepEqual(trace.rows.map(x=>x.operand),[0,1,1,2]);
  near(trace.sum,conv.dk.values[0]);
  assert.equal(run.outputPort(),null);
  finish(run);
  assert.equal(run.outputPort().connection,'L043');
});

test('Selected K, W, bias and X agree with central difference of the actual S07 forward loss',()=>{
  const {X,K,b}=S04.example_data;
  const {W,c,target}=S07.example_data;
  const inputs={X:X.flat(2),K:K.flat(3),b:[...b],W:W.flat(),c:[...c]};
  const objective=overrides=>{
    const candidate={...inputs,...overrides};
    const engine=createCorrelation({X:{shape:[1,2,3,3],values:candidate.X},K:{shape:[2,2,2,2],values:candidate.K},bias:candidate.b});
    const gap=spatialMeanFeatures(activateTensor({shape:engine.shape,values:Array.from(engine.evaluate())},'relu')).map(x=>x.mean);
    const head=affine(gap,[0,2,4].map(index=>candidate.W.slice(index,index+2)),candidate.c);
    return crossEntropy({id:'fwd.logits',shape:[1,3],values:head.logits},{targets:{kind:'hard',values:[target]}}).total.value;
  };
  const result=createBackwardRun().frame().result;
  const conv=result.convs[0].trace;
  for (const [param,index,gradient] of [['K',0,conv.dk],['X',4,conv.dx],['X',16,conv.dx],['b',0,conv.db],
    ['W',2,result.dense.dw],['c',1,result.dense.db]]) {
    const high=[...inputs[param]],low=[...inputs[param]];
    const step=1e-5;
    high[index]+=step;low[index]-=step;
    near((objective({[param]:high})-objective({[param]:low}))/(2*step),gradient.values[index],2e-9);
  }
});

test('Padding is excluded from scatter, max ties, residual merges and dropout use cached routing',()=>{
  const conv=createCorrelation({X:{shape:[1,1,1,1],values:[2]},K:{shape:[1,1,1,1],values:[3]},padding:[1,1]});
  const trace=convolutionBackward(conv,Array(9).fill(1));
  assert.deepEqual(trace.dk.values,[2]);
  assert.deepEqual(trace.dx.values,[3]);
  assert.deepEqual(trace.db.values,[9]);
  const tied=spatialPool({shape:[1,1,2,2],values:[2,2,0,2]},{kind:'max',kernel:[2,2],stride:[2,2],pad:[0,0]});
  assert.deepEqual(poolBackward(tied,[4]).values,[4,0,0,0]);
  const kept=dropoutBackward({shape:[1,3],mode:'train',mask:[1,0,1],scale:2},[1,2,3]);
  assert.deepEqual(kept.values,[2,0,6]);
  assert.throws(()=>dropoutBackward({shape:[1,3],mode:'eval',mask:[1,0,1],scale:2},[1,2,3]),/training maskesi/);
  const pieces=residualBackward({shape:[1,1,1,1],values:[5]});
  assert.deepEqual(mergeGradients(pieces.main,pieces.skip).values,[10]);
  const projection=createCorrelation({X:{shape:[1,1,1,2],values:[3,1]},K:{shape:[1,1,1,1],values:[2]},stride:[1,2]});
  assert.deepEqual(residualBackward({shape:[1,1,1,1],values:[5]},{projection}).skip.values,[10,0]);
});

test('E03 retry, freeze and post-reduction clip preserve dX, L039 versions and E13 snapshots',()=>{
  const loss=createLossRun();
  const run=createBackwardRun(loss.gradientPort);
  run.configure({source:'linked'});
  assert.match(run.frame().error,/L039/);
  finish(loss);
  run.configure({source:'linked',freezeLayer:'conv1',maxNorm:.25});
  const initial=run.frame().snapshot;
  assert.ok(run.step(initial.snapshot_id));
  assert.equal(run.step(initial.snapshot_id),false);
  const result=run.frame().result;
  compare(result.dx.values,ref.dX);
  assert.ok(result.clip.factor<1);
  result.clip.gradients.filter(p=>p.layer==='conv1').forEach(p=>assert.equal(p.update,null));
  near(Math.hypot(...result.clip.gradients.flatMap(p=>p.update?.values??[])),.25);
  finish(run);
  const port=run.outputPort();
  assert.ok(run.seek(4));
  assert.ok(run.select({kind:'dx',address:[0,0,1,1]}));
  near(backwardProbe(run.frame()).sum,ref.dX[0][1][1]);
  assert.deepEqual(run.outputPort(),port);
  const invalid=createBackwardRun(()=>({...loss.gradientPort(),weight_version:'another'}));
  invalid.configure({source:'linked'});
  assert.match(invalid.frame().error,/sürümü/);
  loss.reset();
  assert.equal(run.outputPort(),null);
  run.follow();
  assert.equal(run.frame().stale,true);
});

test('O28 train backward follows GAP/max, ReLU and BN caches and rejects eval',()=>{
  const architecture=S06.example_data.architecture;
  const plan=topology(architecture,{resolution:8,variant:'separable'});
  const weights=initializeWeights(plan.weights,{seed:17,version:'theta'});
  const batch={X:{shape:[1,3,8,8],values:Array.from({length:192},(_,i)=>Math.sin(i*.25))},
    sample_refs:[{sample_id:'analytic'}],targets:[2]};
  const dy=[.25,-.125,-.125];
  const evaluation=forwardBackbone(plan,batch,weights,architecture.batchnorm);
  assert.throws(()=>backboneBackward({layers:evaluation.blocks,head:evaluation.heads},dy),/train cache/);
  const train=forwardBackbone(plan,batch,weights,{...architecture.batchnorm,mode:'train'});
  const pass=backboneBackward({layers:train.blocks,head:train.heads},dy);
  assert.deepEqual(pass.dx.shape,batch.X.shape);
  assert.equal(pass.blocks[2].convs.length,2);
  assert.equal(pass.blocks[2].bn.dgamma.length,64);
  assert.ok(pass.dx.values.some(value=>Math.abs(value)>1e-9));
  assert.deepEqual(weights.layers[0].bn.running_mean,Array(16).fill(0));
  const head={id:'fwd.logits',shape:[1,3],values:train.heads[0].logits,weight_version:weights.version,
    snapshot_id:'CNN-train/O07',scenario_id:'S06',layers:train.blocks,head:train.heads,targets:batch.targets};
  const loss=createLossRun(undefined,()=>head);
  loss.configure({source:'backbone'});
  finish(loss);
  const backward=createBackwardRun(loss.gradientPort);
  backward.configure({source:'linked'});
  finish(backward);
  assert.equal(backward.outputPort().weight_version,weights.version);
  assert.ok(backward.outputPort().gradients.some(row=>row.layer==='conv3-pointwise'&&row.id==='gamma'));
});
