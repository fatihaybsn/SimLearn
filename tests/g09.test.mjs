import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { crossEntropy, reduceLosses, smoothedTarget, softmaxLogits } from '../scenes/simlearn-cnn/engine/cross-entropy.js';
import { createLossRun } from '../scenes/simlearn-cnn/state/loss-run.js';
import { createNeuronRun, neuronDefaults } from '../scenes/simlearn-cnn/state/neuron-run.js';
import { createBackboneRun } from '../scenes/simlearn-cnn/state/backbone-run.js';
import { createRGBRun } from '../scenes/simlearn-cnn/state/rgb-run.js';

const {S07,S12}=Object.fromEntries(scenarioRecords().map(row=>[row.id,row]));
const near=(value,expected,tolerance=1e-9)=>assert.ok(Math.abs(value-expected)<=tolerance,value+' != '+expected);
const finish=run=>{while (run.step(run.frame().snapshot.snapshot_id)) {}};
const input=values=>({id:'fwd.logits',shape:[values.length/3,3],values});
const hard=values=>({kind:'hard',values});

test('S07 ZIP oracle for the bound O07 logit, p, prediction, loss and L039 dlogits',()=>{
  const run=createLossRun();
  const {forward_before,gradients}=S07.expected_results;
  const output=run.frame().result;
  assert.equal(run.gradientPort(),null);
  assert.equal(output.port.snapshot_id,'S07/reference/O07');
  output.rows[0].logits.forEach((value,i)=>near(value,forward_before.logits[i]));
  output.rows[0].probabilities.forEach((value,i)=>near(value,forward_before.probabilities[i]));
  near(output.rows[0].loss,forward_before.loss);
  assert.equal(output.rows[0].prediction,forward_before.predicted_class);
  finish(run);
  const port=run.gradientPort();
  assert.equal(port.connection,'L039');
  assert.deepEqual(port.shape,[1,3]);
  port.values.forEach((value,i)=>near(value,gradients.dLogits[i]));
  assert.equal(run.step(port.snapshot_id),false);
});

test('Stable max-shift, tie and negative log probabilities through underflow',()=>{
  const positive=softmaxLogits([1000,1000,999]),negative=softmaxLogits([-1000,-1000,-1001]);
  assert.deepEqual(positive.probabilities,negative.probabilities);
  assert.equal(positive.prediction,0);
  near(positive.probabilities.reduce((sum,p)=>sum+p,0),1);
  const extreme=crossEntropy(input([1000,0,-1000]),{targets:hard([2])});
  assert.equal(extreme.rows[0].probabilities[2],0);
  assert.equal(extreme.total.value,2000);
  assert.deepEqual(extreme.dlogits.values,[1,0,-1]);
  const decision=crossEntropy(input([1000,1000,0]),{targets:null});
  assert.deepEqual(decision.predictions,[0]);
  assert.equal(decision.total,null);
  assert.equal(decision.dlogits,null);
  assert.equal(Object.hasOwn(decision.rows[0],'target'),false);
});

test('Hard, soft and weighted CE match finite differences across reductions',()=>{
  const data=input([.3,-.7,1.1, .2,.5,-.4]);
  const targets=hard([0,2]);
  const soft={kind:'soft',values:[[.5,.3,.2],smoothedTarget(2,3,.1)]};
  const weights=[.4,1,2];
  for (const options of [{targets,reduction:'mean'},{targets,reduction:'sum'},{targets,reduction:'none'},
    {targets,weights,reduction:'weighted'},{targets:soft,reduction:'mean'}]) {
    const pass=crossEntropy(data,options);
    const objective=values=>{
      const {value}=crossEntropy(input(values),options).total;
      return Array.isArray(value)?value.reduce((sum,v)=>sum+v,0):value;
    };
    data.values.forEach((v,i)=>{
      const lower=[...data.values],upper=[...data.values];
      const h=1e-5;
      lower[i]=v-h;upper[i]=v+h;
      near(pass.dlogits.values[i],(objective(upper)-objective(lower))/(2*h),2e-9);
    });
    if (options.reduction==='none') assert.deepEqual(pass.total.value,pass.rows.map(row=>row.loss));
  }
  for (const values of [[.8,.2,-.1],[.5,.1,.1],[.5,.5],[NaN,.5,.5]]) {
    assert.throws(()=>crossEntropy(input([1,0,2]),{targets:{kind:'soft',values:[values]}}),/Soft hedef/);
  }
  assert.throws(()=>crossEntropy(input([0,1,2]),{targets:hard([3])}),/Sınıf kimliği/);
  assert.throws(()=>crossEntropy(input([0,1,2]),{targets:hard([0]),weights:[0,1,2]}),/paydası/);
  assert.throws(()=>crossEntropy({id:'fwd.logits',values:[1,2,3]}),/şekli/);
  assert.throws(()=>crossEntropy({id:'loss.probabilities',shape:[1,3],values:[.4,.4,.2]}),/Softmax çıktısı/);
  assert.throws(()=>crossEntropy(data,{targets:soft,weights}),/smoothing/);
});

test('S12 weighted slice uses unreduced source losses, scale and denominator with no fabricated logits',()=>{
  const run=createLossRun();
  run.configure({source:'s12',reduction:'weighted'});
  const {total,rows}=run.frame().result;
  const ref=S12.expected_results;
  const {unreduced_losses,sample_targets}=S12.example_data;
  near(total.value,ref.weighted_ce);
  total.scales.forEach((value,i)=>near(value,ref.gradient_scales[i]));
  near(total.denominator,ref.class_weights[0]+ref.class_weights[2]);
  assert.equal(rows,null);
  finish(run);
  assert.equal(run.gradientPort(),null);
  assert.equal(run.outputPort().probabilities,null);
  assert.deepEqual(reduceLosses(unreduced_losses,{reduction:'none',hardTargets:sample_targets}).value,unreduced_losses);
});

test('O07 publication, eval/decision isolation, E13 history, E15 retry and stale L038',()=>{
  const head=createNeuronRun();
  const run=createLossRun(head.outputPort);
  run.configure({source:'head'});
  assert.match(run.frame().error,/L038/);
  head.configure({...neuronDefaults,experiment:'head'});
  finish(head);
  run.reset();
  assert.equal(run.frame().snapshot.event_id,'E15');
  finish(run);
  const gradient=run.gradientPort();
  assert.equal(gradient.source_snapshot_id,head.outputPort().snapshot_id);
  assert.equal(gradient.weight_version,head.outputPort().weight_version);
  assert.equal(run.select({klass:2}),true);
  assert.equal(run.seek(2),true);
  assert.deepEqual(run.gradientPort(),gradient);
  head.reset();
  assert.equal(run.gradientPort(),null);
  run.follow();
  assert.equal(run.frame().stale,true);
  run.configure({mode:'eval'});
  finish(run);
  assert.equal(run.gradientPort(),null);
  near(run.outputPort().total.value,S07.expected_results.forward_before.loss);
  run.configure({source:'backbone',target:'none'});
  assert.equal(run.frame().snapshot.state,'Q01');
  run.configure({target:'none'});
  finish(run);
  assert.equal(run.outputPort().total,null);
  assert.equal(run.gradientPort(),null);
});

test('S02 → O28 → O07 → O14 decision retains uncoupled label and weight identities',()=>{
  const rgb=createRGBRun();
  const backbone=createBackboneRun(rgb.outputPort);
  const run=createLossRun(undefined,backbone.logitsPort);
  finish(rgb);
  backbone.configure({experiment:'forward',weights:'scratch'});
  finish(backbone);
  const head=backbone.logitsPort();
  assert.equal(head.id,'fwd.logits');
  assert.equal(head.targets,null);
  run.configure({source:'backbone'});
  assert.match(run.frame().error,/yetkili hedefi yok/);
  run.configure({source:'backbone',target:'none'});
  finish(run);
  const decision=run.outputPort();
  assert.equal(decision.source_snapshot_id,head.snapshot_id);
  assert.equal(decision.weight_version,head.weight_version);
  assert.deepEqual(decision.rows[0].logits,head.values);
  assert.equal(decision.total,null);
  assert.equal(run.gradientPort(),null);
  rgb.reset();
  assert.equal(run.outputPort(),null);
});
