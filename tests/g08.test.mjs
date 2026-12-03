import test from 'node:test';
import assert from 'node:assert/strict';
import { member, scenarioRecords } from './research-archive.mjs';
import { createCorrelation } from '../scenes/simlearn-cnn/engine/correlation.js';
import { addResidual, convolutionComparison, forwardBackbone, topology } from '../scenes/simlearn-cnn/engine/backbone.js';
import { initializeWeights } from '../scenes/simlearn-cnn/engine/neuron.js';
import { backboneProbe, createBackboneRun } from '../scenes/simlearn-cnn/state/backbone-run.js';
import { createRGBRun } from '../scenes/simlearn-cnn/state/rgb-run.js';
import { createNeuronRun, neuronDefaults } from '../scenes/simlearn-cnn/state/neuron-run.js';
import simulation from '../scenes/simlearn-cnn/assets/simulation.json' with {type:'json'};

const source=scenarioRecords().find(({id})=>id==='S06');
const {architecture,residual,comparison}=source.example_data;
const ref=source.expected_results;
const finish=run=>{while (run.step(run.frame().snapshot.snapshot_id)) {}};
const near=(value,expected)=>assert.ok(Math.abs(value-expected)<=1e-9,value+' != '+expected);

test('S06 all three block shapes, learned weights, MACs, separable and postponed downsampling',()=>{
  const plan=topology(architecture);
  assert.deepEqual(plan.blocks.map(x=>x.output),ref.block_output_chw);
  assert.equal(plan.parameters,ref.trainable_parameters);
  assert.equal(plan.macs,ref.conv_dense_macs);
  assert.deepEqual(plan.blocks.map(({macs})=>macs),[1769472,4718592,4718592]);
  assert.deepEqual(plan.spatial.map(({r})=>r[0]),[1,3,4,8,10,18,22]);
  const compare=convolutionComparison(comparison);
  assert.equal(compare.standard,ref.conv_weights);
  assert.equal(compare.separable,ref.depthwise_pointwise_weights);
  const alternative=topology(architecture,{variant:'separable'});
  assert.equal(alternative.parameters,ref.trainable_parameters-ref.conv_weights+ref.depthwise_pointwise_weights);
  assert.equal(alternative.macs,ref.conv_dense_macs-(ref.conv_weights-ref.depthwise_pointwise_weights)*16*16);
  assert.deepEqual(alternative.blocks.map(x=>x.output),ref.block_output_chw);
  const later=topology(architecture,{downsample:'later'});
  assert.deepEqual(later.blocks.map(x=>x.output),[[16,64,64],[32,16,16],[64,8,8]]);
  assert.ok(later.macs>plan.macs);
  assert.ok(later.activationElements>plan.activationElements);
  const larger=topology(architecture,{resolution:128});
  assert.equal(larger.macs,(plan.macs-plan.dense.macs)*4+plan.dense.macs);
  assert.throws(()=>topology(architecture,{resolution:-1}),/çözünürlü/);
  const spec=JSON.parse(member('simulation.json'));
  for (const [key,ids] of [['operations',['O28']],['connections',['L020','L026','L040','L047']]]) {
    ids.forEach(id=>assert.deepEqual(simulation[key].find(row=>row.id===id),spec[key].find(row=>row.id===id)));
  }
});

test('Residual shortcut source oracle, projection stride and shape guard',()=>{
  const skip={shape:[1,1,1,2],values:residual.skip};
  assert.deepEqual(addResidual(skip,{shape:skip.shape,values:residual.branch}).values,ref.residual_output);
  const branch={shape:[1,1,1,1],values:[.3]};
  assert.throws(()=>addResidual(skip,branch),/şekli/);
  const projection={spec:{stride:[1,2],pad:[0,0],dilation:[1,1],groups:1},weights:{shape:[1,1,1,1],values:[2],bias:null}};
  const result=addResidual(skip,branch,projection);
  assert.deepEqual(result.shortcut.values,[2]);
  assert.deepEqual(result.values,[2.3]);
});

test('O28 full 64×64 forward follows an independent center-tap/gain oracle; O09 full and traced paths agree',()=>{
  const plan=topology(architecture);
  const batch={X:{shape:[2,3,64,64],values:[...Array(3*64*64).fill(1),...Array(3*64*64).fill(2)]},
    sample_refs:[{sample_id:'unit'},{sample_id:'double'}],targets:[0,2]};
  const initial=initializeWeights(plan.weights,{seed:37,version:'center-tap'});
  const weights={...initial,layers:initial.layers.map(({shape,values,...layer})=>{
    const copy=values.map(()=>0);
    const width=values.length/shape[0];
    for (let c=0;c<shape[0];c++) copy[c*width+(layer.id==='head'?c:4)]=1;
    return {...layer,shape,values:copy};
  })};
  const digest=JSON.stringify(weights);
  const pass=forwardBackbone(plan,batch,weights,architecture.batchnorm);
  const gain=(1+architecture.batchnorm.epsilon)**(-1.5);
  assert.deepEqual(pass.gap.dense.shape,[2,64]);
  pass.gap.values.forEach((value,i)=>near(value,(i<64?1:2)*gain));
  pass.heads.forEach(({logits},i)=>logits.forEach(value=>near(value,(i+1)*gain)));
  assert.equal(JSON.stringify(weights),digest);
  assert.equal(pass.pending,null);
  const engine=pass.blocks[1].convs[0].engine;
  [0,33,20000,engine.size-1].forEach(i=>near(engine.window(engine.addressAt(i)).value,pass.blocks[1].convs[0].tensor.values[i]));
  const irregular=createCorrelation({X:{shape:[1,2,3,2],values:Array.from({length:12},(_,i)=>i-3)},
    K:{shape:[2,1,2,1],values:[2,3,-1,.5]},padding:[1,0],dilation:[2,1],groups:2,bias:[.5,-3]});
  assert.deepEqual(Array.from(irregular.evaluate()),Array.from({length:irregular.size},(_,i)=>irregular.window(irregular.addressAt(i)).value));
});

test('O12/O28 carry bound O27/O13 revisions and isolate pending train state, retries and stale changes',()=>{
  const rgb=createRGBRun();
  const init=createNeuronRun();
  const run=createBackboneRun(rgb.outputPort,init.outputPort);
  run.configure({experiment:'forward'});
  assert.match(run.frame().error,/L017/);
  finish(rgb);
  const locked=createBackboneRun(()=>({...rgb.outputPort(),purpose:'test'}));
  locked.configure({experiment:'forward',weights:'scratch'});
  assert.match(locked.frame().error,/kilitli/);
  run.reset();
  assert.match(run.frame().error,/L025/);
  init.configure({...neuronDefaults,experiment:'init'});
  finish(init);
  run.configure({experiment:'forward',variant:'separable'});
  assert.match(run.frame().error,/uyumsuz/);
  run.configure({experiment:'forward',resolution:128});
  assert.match(run.frame().error,/NCHW/);
  run.configure({experiment:'forward',mode:'train'});
  const ready=run.frame();
  assert.equal(run.outputPort(),null);
  assert.ok(run.step(ready.snapshot.snapshot_id));
  assert.equal(run.step(ready.snapshot.snapshot_id),false);
  const saved=ready.result.forward;
  assert.deepEqual(Object.keys(saved.pending),['conv1','conv2','conv3']);
  finish(run);
  const port=run.outputPort();
  assert.equal(port.source_snapshot_id,rgb.outputPort().snapshot_id);
  assert.equal(port.weight_version,init.outputPort().weight_version);
  assert.deepEqual(port.gap.shape,[1,64]);
  assert.equal(port.sample_refs[0],rgb.outputPort().batch.sample_refs[0]);
  assert.ok(run.select({block:2,n:0,c:63,h:0,w:0}));
  const probe=backboneProbe(run.frame());
  assert.equal(probe.rf.input.realCount,225);
  assert.equal(probe.value,saved.blocks[2].output.values[63*8*8]);
  assert.deepEqual(run.outputPort(),port);
  assert.equal(run.select({n:1}),false);
  assert.ok(run.seek(4));
  assert.equal(backboneProbe(run.frame()).value,undefined);
  assert.deepEqual(run.outputPort(),port);
  rgb.reset();
  assert.equal(run.outputPort(),null);
  run.follow();
  assert.equal(run.frame().stale,true);
  assert.equal(run.frame().result.forward,saved);
  finish(rgb);
  run.configure({experiment:'forward',variant:'separable',weights:'scratch'});
  finish(run);
  const separate=run.outputPort();
  assert.deepEqual(separate.layers[2].convs.map(x=>x.tensor.shape),[[1,32,16,16],[1,64,16,16]]);
  assert.deepEqual(separate.gap.shape,[1,64]);
  assert.equal(separate.pending,null);
});
