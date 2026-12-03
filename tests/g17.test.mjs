import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { calibratedLogits, calibrationReport, fitTemperature, freezeDecisionPolicy,
  validationPolicyDraft } from '../scenes/simlearn-cnn/engine/calibration.js';
import { createCalibrationRun } from '../scenes/simlearn-cnn/state/calibration-run.js';
import { createValidationRun } from '../scenes/simlearn-cnn/state/validation-run.js';
import { topology } from '../scenes/simlearn-cnn/engine/backbone.js';
import { initializeWeights } from '../scenes/simlearn-cnn/engine/neuron.js';
import { createInferenceBundle } from '../scenes/simlearn-cnn/engine/checkpoint.js';
import { referenceCheckpoint } from '../scenes/simlearn-cnn/state/checkpoint-run.js';
import { calibrationReadout } from '../scenes/simlearn-cnn/world/calibration-controls.js';

const {S06,S13}=Object.fromEntries(scenarioRecords().map(row=>[row.id,row]));
const near=(a,b,atol=1e-12)=>assert.ok(Math.abs(a-b)<=atol,a+' != '+b);
const finish=run=>{while(run.step(run.frame().snapshot.snapshot_id)){}};
const {temperature_demo:demo,reliability_demo:reliability}=S13.example_data;
const rows=reliability.confidence.map((confidence,i)=>({sample_id:'p'+i,confidence,correct:reliability.correct[i]===1}));
const port={id:'selection.calibration_rows',op_id:'O30',connection:'L053',state:'Q05',testLock:true,
  splitVersion:'qa/val-test',weightsVersion:'theta/qa',recipeId:'rgb/qa',snapshot_id:'VAL-3/2'};
port.rows=[0,0,0,1].map((y_true,i)=>({sample_id:'cal'+i,group_id:'group'+i,y_true,logits:[2,0,0],purpose:'calibration',
  provenance:'eval_no_grad',split_version:port.splitVersion,weights_version:port.weightsVersion}));

test('S13 temperature trace uses stabilized softmax and preserves argmax at T=1 and T=2',()=>{
  for(const T of demo.temperatures){
    const score=calibratedLogits(demo.logits,T),exps=demo.logits.map(z=>Math.exp((z-2)/T));
    const Z=exps.reduce((a,b)=>a+b);
    assert.equal(score.y_pred,0);
    score.p.forEach((p,k)=>near(p,exps[k]/Z));
    assert.deepEqual(score.p,calibratedLogits(demo.logits.map(v=>v+10000),T).p);
    assert.deepEqual(score.logits,demo.logits);
  }
  assert.equal(calibratedLogits([2,2,2],2).y_pred,0);
  assert.throws(()=>calibratedLogits(demo.logits,0),/T > 0/);
  assert.throws(()=>calibratedLogits([2,0],1),/Üç sonlu/);
  const run=createCalibrationRun();
  finish(run);
  assert.ok(run.select(2));
  assert.equal(run.frame().selection,2);
});

test('S13 reliability and inclusive rejection, invalid bins and empty support',()=>{
  const report=calibrationReport(rows,reliability.bin_edges,reliability.reject_threshold);
  near(report.ece,S13.expected_results.ece);
  assert.equal(report.coverage,S13.expected_results.coverage);
  assert.equal(report.selectiveAccuracy,S13.expected_results.selective_accuracy);
  assert.deepEqual(report.bins.map(row=>row.count),[2,2]);
  near(report.bins[0].confidence,.65);near(report.bins[1].confidence,.85);
  assert.deepEqual(report.bins.map(row=>row.accuracy),[.5,1]);
  assert.equal(report.accuracy,.75);
  const tie=calibrationReport([{sample_id:'tie',confidence:.75,correct:true},{sample_id:'one',confidence:1,correct:false}],
    [0,.25,.75,1],.75);
  assert.equal(tie.coverage,1);
  assert.deepEqual(tie.bins.map(row=>row.count),[0,0,2]);
  assert.equal(tie.bins[0].contribution,0);
  assert.equal(tie.bins[0].accuracy,null);
  assert.equal(calibrationReport(rows,[0,1],1).selectiveAccuracy,null);
  const run=createCalibrationRun();
  run.configure({experiment:'reliability',threshold:1});
  finish(run);
  assert.match(calibrationReadout(run.frame()).text,/Coverage 0\/4.*Tanımsız/);
  assert.equal(calibrationReport(rows,[0,1],null).coverage,1);
  assert.throws(()=>calibrationReport(rows,[0,.7,.7,1]),/Kova/);
  assert.throws(()=>calibrationReport(rows,[0,1],-.1),/τ/);
});

test('Deterministic golden-section fits only L053 and reaches an independent interior NLL optimum',()=>{
  const search=fitTemperature(port),target=2/Math.log(6);
  near(search.temperature,target,1e-7);
  assert.ok(search.nll<search.baseline);
  assert.ok(search.logInterval[1]-search.logInterval[0]<=1e-8||search.trace.length===80);
  assert.deepEqual(search,fitTemperature(port));
  assert.ok(Object.isFrozen(search.trace));
  const flat=fitTemperature({...port,rows:port.rows.map(row=>({...row,logits:[9,9,9]}))});
  assert.equal(flat.temperature,1);
  assert.equal(fitTemperature({...port,rows:port.rows.map(row=>({...row,y_true:0}))}).temperature,.05);
  assert.equal(fitTemperature({...port,rows:port.rows.map(row=>({...row,y_true:1}))}).temperature,20);
  assert.throws(()=>fitTemperature({...port,id:'eval.test_rows',testLock:false}),/L053/);
  assert.throws(()=>fitTemperature({...port,rows:port.rows.map(row=>({...row,purpose:'selection'}))}),/seçim\/test/);
  assert.throws(()=>fitTemperature({...port,rows:[port.rows[0],port.rows[0]]}),/uyumsuz/);
});

test('E12 publishes an immutable L059 policy, with NLL, Brier, and a separate rejection report',async()=>{
  let input=port;
  const run=createCalibrationRun(()=>input);
  finish(run);assert.equal(run.policyPort(),null);
  run.configure({experiment:'reliability',threshold:1});
  finish(run);assert.equal(run.policyPort(),null);
  assert.equal(run.frame().result.report.accepted,0);
  run.configure({experiment:'val'});
  assert.equal(run.frame().snapshot.event_id,'E12');assert.equal(run.policyPort(),null);
  finish(run);const output=run.policyPort();
  assert.equal(output.state,'Q05');assert.equal(output.connection,'L059');
  assert.equal(output.status,'draft');assert.equal(output.test_lock,true);
  near(output.report.nll,-(.75*Math.log(.75)+.25*Math.log(.125)),1e-12);
  near(output.report.brier,.40625,1e-7);
  assert.equal(output.report.accuracy,.75);
  const gate={weightsVersion:port.weightsVersion,splitVersion:port.splitVersion,recipeId:port.recipeId};
  assert.ok(Object.isFrozen(freezeDecisionPolicy(output,gate).binEdges));
  assert.throws(()=>freezeDecisionPolicy(output,{...gate,recipeId:'x'}),/farklı ağırlık/);
  assert.ok(run.select(0));assert.equal(run.policyPort().snapshot_id,output.snapshot_id);
  const reference=referenceCheckpoint(),theta={...reference.theta,version:port.weightsVersion};
  const contract={...reference.contract,split:port.splitVersion,recipe:port.recipeId};
  const bundle=await createInferenceBundle({theta,bn:reference.bn,contract,policyDraft:output,provenance:'analytic',reference:'qa'});
  assert.equal(bundle.payload.policy.source,port.snapshot_id);
  assert.equal(bundle.payload.policy.temperature,output.policy.temperature);
  assert.equal(bundle.payload.testLock,true);
  input=null;
  assert.equal(run.policyPort(),null);
  assert.match(run.frame().error,/değişti/);
  assert.ok(run.seek(output.index));
  assert.equal(run.frame().historical,true);
  assert.equal(run.frame().result.after.nll,output.report.nll);
  assert.deepEqual(port.rows.map(row=>row.logits),Array.from({length:4},()=>[2,0,0]));
});

test('An actual O30 eval output fits only its authorized calibration subset',()=>{
  const sample=(id,k)=>({sample_id:id,group_id:id+'-g',truth:k,quality:'accepted'});
  const calibration=[sample('a',0),sample('b',2)];
  const selected=[sample('s',1)];
  const split={op_id:'O04',split:{split_version:'split/qa',disjoint_verified:true,test_locked:true,
    members:{train:[sample('tr',0)],val:[...calibration,...selected],test:[sample('test',2)]},
    val_purposes:{selection:selected,calibration}}};
  const plan=topology(S06.example_data.architecture,{resolution:8});
  const weights=initializeWeights(plan.weights,{seed:17,version:'theta/live-qa'});
  const before=JSON.stringify(weights);
  const batch={X:{shape:[2,3,8,8],values:Array.from({length:384},(_,i)=>Math.sin(i*.22))},
    sample_refs:calibration,targets:calibration.map(row=>row.truth)};
  const val=createValidationRun(()=>({plan,weights,batch,recipeId:'eval/qa',sourceId:'frame/head/1',
    purpose:'calibration',splitVersion:'split/qa'}),()=>split);
  val.configure({source:'linked',purpose:'calibration'});finish(val);
  const output=val.outputPort();
  const report=validationPolicyDraft(output);
  assert.equal(report.after.N,2);
  assert.deepEqual(report.after.rows.map(row=>row.sample_id),['a','b']);
  assert.equal(report.draft.weightsVersion,weights.version);
  assert.equal(JSON.stringify(weights),before);
});
