import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { activateTensor, activationAt, activationKinds, affine, initializeWeights, NeuronInputError, weightFans } from '../scenes/simlearn-cnn/engine/neuron.js';
import { createNeuronRun, curveSegments, layers, neuronDefaults } from '../scenes/simlearn-cnn/state/neuron-run.js';
import { createWindowRun } from '../scenes/simlearn-cnn/state/window-run.js';

const records=scenarioRecords();
const source=id=>records.find(record=>record.id===id);
const near=(a,b,tolerance=1e-9)=>assert.ok(Math.abs(a-b)<=tolerance,a+' ≠ '+b);
const finish=run=>{while(run.step()){} return run.frame();};

test('S03 affine products, accumulation, bias, and published n=1 activation',()=>{
  const run=createNeuronRun();
  assert.equal(run.outputPort(),null);
  const {result,snapshot}=finish(run);
  const oracle=source('S03').expected_results;
  const row=result.dense.rows[0];
  row.terms.forEach(({product},i)=>near(product,oracle.products[i]));
  near(row.subtotal,1.3);
  near(row.value,oracle.affine);
  assert.equal(row.bias,-.1);
  near(run.outputPort().activation.a,oracle.relu);
  assert.equal(result.dense.params,4);
  assert.equal(snapshot.state,'Q08');
  assert.throws(()=>affine([1,2],[[1]]),NeuronInputError);
  assert.throws(()=>affine([1],[[1],[2]],[0]),NeuronInputError);
  assert.throws(()=>affine([Number.MAX_VALUE],[[2]]),NeuronInputError);
});

test('S03 four source outputs, exact zero conventions, gradient and stable saturation',()=>{
  const {expected_results,example_data,initial_conditions}=source('S03');
  for (const kind of activationKinds) {
    example_data.z_probe.forEach((z,i)=>near(activationAt(z,kind).a,expected_results.activation_table[kind][i]));
  }
  assert.equal(activationAt(0,'relu').slope,initial_conditions.relu_gradient_at_zero);
  near(activationAt(0,'leaky_relu',.01,3).gradient,.03);
  near(activationAt(0,'sigmoid',.01,3).gradient,.75);
  assert.equal(activationAt(0,'tanh').slope,1);
  assert.equal(activationAt(-2000,'sigmoid').a,0);
  assert.equal(activationAt(2000,'sigmoid').a,1);
  assert.equal(activationAt(-2000,'tanh').slope,0);
  assert.throws(()=>activateTensor({shape:[1,2,1,2],values:[1]},'relu'),NeuronInputError);
  for (const kind of ['relu','leaky_relu']) {
    const [minus,plus]=curveSegments(kind,.01,'slope');
    assert.equal(minus[1][0],0);
    assert.equal(minus[1][1],activationAt(0,kind).slope);
    assert.deepEqual(plus[0],[0,1]);
  }
});

test('S04 L029 publishes exact ReLU tensor and invalidates on upstream revision only',()=>{
  const conv=createWindowRun();
  const run=createNeuronRun(conv.outputPort);
  run.configure({experiment:'conv'});
  assert.match(run.frame().error,/O09/);
  finish(conv);
  run.configure({experiment:'conv'});
  assert.equal(run.outputPort(),null);
  assert.equal(run.step(run.frame().snapshot.snapshot_id),true);
  assert.equal(run.outputPort(),null);
  const {result}=finish(run);
  const {A,Z}=source('S04').expected_results;
  const port=run.outputPort();
  assert.equal(port.source_snapshot_id,conv.outputPort().snapshot_id);
  assert.equal(port.source_tensor_revision,conv.outputPort().tensor_revision);
  assert.deepEqual(port.values,A.flat(2));
  assert.deepEqual(port.mask,Z.flat(2).map(z=>z>0));
  assert.deepEqual(result.map.slopes,Z.flat(2).map(z=>Number(z>0)));
  const old=port.snapshot_id;
  run.select({type:'cell',i:0});
  run.seek(2);
  assert.equal(run.outputPort().snapshot_id,old);
  conv.reset();
  run.follow();
  assert.equal(run.frame().stale,true);
  assert.equal(run.step(),false);
  assert.equal(run.outputPort(),null);
});

test('S07 source pointers provide canonical ReLU map, GAP handoff and all three logits',()=>{
  const run=createNeuronRun(()=>{throw new Error('Active S04 is unrelated to this reference.');});
  run.configure({experiment:'head',kind:'tanh'});
  const {result}=finish(run);
  const {forward_before}=source('S07').expected_results;
  assert.deepEqual(result.map.values,forward_before.A.flat(2));
  assert.deepEqual(result.dense.features,forward_before.h);
  run.outputPort().logits.forEach((z,i)=>near(z,forward_before.logits[i]));
  assert.equal(run.outputPort().affine_trace.weightVersion,'S07/before/W');
  assert.equal(result.dense.params,9);
});

test('S06 complete parameter state, grouped fan, histogram mass, seeds, restore and preload',()=>{
  const config={seed:17,version:'initial'};
  const initial=initializeWeights(layers,config);
  const repeat=initializeWeights(layers,{...config,version:'second'});
  assert.deepEqual(initial.layers,repeat.layers);
  assert.notDeepEqual(initial.layers[0].values,initializeWeights(layers,{...config,seed:18}).layers[0].values);
  assert.equal(initial.layers[0].fanIn,27);
  near(initial.layers[0].sigma,source('S03').expected_results.kaiming_std,1e-14);
  assert.deepEqual(weightFans([8,2,3,2]),{fanIn:12,fanOut:48});
  const head=initial.layers.at(-1);
  near(head.sigma,Math.sqrt(2/67),1e-14);
  assert.deepEqual(head.shape,[3,64]);
  assert.deepEqual(head.bias,[0,0,0]);
  assert.equal(initial.layers[0].bn.num_batches_tracked,0);
  assert.ok(initial.layers[0].bn.running_variance.every(value=>value===1));
  const count=initial.layers.reduce((n,layer)=>n+layer.values.length+(layer.bias?.length??0)+(layer.bn?.gamma.length??0)*2,0);
  assert.equal(count,source('S06').expected_results.trainable_parameters);
  assert.deepEqual(initial.optimizer,{step:0,state:{}});
  for (const layer of initial.layers) {
    assert.equal(layer.binning.reduce((a,b)=>a+b.count,0),layer.values.length);
  }
  for (const mode of ['restore','preload']) {
    assert.equal(initializeWeights(layers,{mode,existing:initial,seed:99}),initial);
    assert.throws(()=>initializeWeights(layers,{mode,existing:null}),NeuronInputError);
  }
  const wider=initializeWeights(layers,{...config,layerId:'head',method:'xavier',gain:2}).layers.at(-1);
  near(wider.sigma,2*head.sigma);
  const forced=initializeWeights(layers,{...config,layerId:'conv1',method:'zero',gain:2});
  assert.deepEqual(forced.layers.at(-1).values,head.values);
});

test('E11 recalc, E13 read-only, E15 seed replay, zero-init symmetry, and O11 guard',()=>{
  const run=createNeuronRun();
  const ready=run.frame().snapshot.snapshot_id;
  assert.equal(run.step(ready),true);
  assert.equal(run.step(ready),false);
  run.configure({...neuronDefaults,experiment:'init',initializer:'zero'});
  const first=finish(run);
  const fingerprint=JSON.stringify(run.outputPort());
  assert.deepEqual(first.result.symmetry.trace.logits,[0,0,0]);
  assert.equal(first.result.layer.draws,0);
  assert.equal(first.result.layer.binning[7].count,432);
  assert.equal(run.select({type:'bin',i:7}),true);
  assert.equal(run.seek(1),true);
  assert.equal(JSON.stringify(run.outputPort()),fingerprint);
  run.reset();
  assert.equal(run.frame().snapshot.event_id,'E15');
  assert.equal(run.outputPort(),null);
  assert.deepEqual(finish(run).result.layer.values,first.result.layer.values);
  run.configure({...neuronDefaults,experiment:'bn'});
  assert.match(run.frame().error,/L028/);
  run.configure({...neuronDefaults,experiment:'neuron',kind:'leaky_relu',sample:'custom',z:-3,alpha:.1});
  finish(run);
  near(run.outputPort().activation.a,-.3);
  const bn={shape:[1,1,1,2],values:[-.5,.5],snapshot_id:'bn-1',tensor_revision:'bn-x',weight_version:'bn-w'};
  const linked=createNeuronRun(()=>{throw Error('No convolution read in the BN branch.');},()=>bn);
  linked.configure({experiment:'bn'});
  finish(linked);
  assert.deepEqual(linked.outputPort().values,[0,.5]);
});
