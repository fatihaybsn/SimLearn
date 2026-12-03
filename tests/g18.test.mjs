import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { createInferenceRun } from '../scenes/simlearn-cnn/state/inference-run.js';
import { createValidationRun } from '../scenes/simlearn-cnn/state/validation-run.js';
import { createMetricRun,metricProbe } from '../scenes/simlearn-cnn/state/metric-run.js';
import { createCalibrationRun } from '../scenes/simlearn-cnn/state/calibration-run.js';
import { attachTruth, executeLockedTest, inferRGB, inferenceDecision,
  lockTestProtocol, metricProtocol, validateTestProtocol } from '../scenes/simlearn-cnn/engine/inference.js';
import { fingerprint } from '../scenes/simlearn-cnn/engine/checkpoint.js';
import { makeAnalyticFrame } from '../scenes/simlearn-cnn/engine/rgb.js';
import { topology } from '../scenes/simlearn-cnn/engine/backbone.js';
import { initializeWeights } from '../scenes/simlearn-cnn/engine/neuron.js';

const {S02,S06,S10,S13}=Object.fromEntries(scenarioRecords().map(row=>[row.id,row]));
const finish=run=>{while(run.step(run.frame().snapshot.snapshot_id)){}};
const near=(a,b)=>assert.ok(Math.abs(a-b)<=1e-12,a+' != '+b);

async function replay(run){
  assert.equal(await run.startTest(),false);
  assert.ok(run.step());
  assert.equal(run.frame().snapshot.state,'Q05');
  assert.equal(run.frame().snapshot.event_id,'E10');
  assert.equal(run.frame().row,null);
  assert.ok(await run.freezeTest());
  assert.equal(run.frame().snapshot.state,'Q06');
  assert.equal(run.frame().snapshot.event_id,'E07');
  assert.equal(run.frame().snapshot.test_lock,false);
  assert.ok(await run.startTest());
  assert.equal(run.frame().snapshot.event_id,'E08');
  assert.equal(run.outputPort(),null);
  assert.ok(run.step());
  assert.equal(Object.hasOwn(run.frame().row,'y_true'),false);
  assert.ok(run.step());
  assert.equal(Object.hasOwn(run.frame().row,'y_true'),false);
  assert.ok(run.step());assert.equal(run.frame().row.labelPhase,'after_decision');
  assert.ok(run.step());assert.equal(run.frame().snapshot.event_id,'E09');
  assert.equal(run.frame().snapshot.state,'Q08');
  assert.equal(run.step(),false);
  return run.outputPort();
}

test('S10 and independent S13 E07/E08/E09 replay produce the same frozen 100 rows and accuracy',async()=>{
  const standalone=createInferenceRun(),result=await replay(standalone);
  const selection=createValidationRun();finish(selection);
  const linked=createInferenceRun({getSelection:selection.outputPort});
  linked.configure({source:'s10'});
  const selected=await replay(linked);
  assert.equal(selected.weightsVersion,S10.example_data.bundle.weights_version);
  assert.equal(result.fingerprint,selected.fingerprint);
  assert.deepEqual(result.rows,selected.rows);
  assert.equal(result.rows.length,100);
  assert.equal(result.audit.updates,0);
  assert.ok(result.audit.labelsAfterDecision);
  assert.equal(result.audit.before,result.audit.after);
  assert.equal(result.audit.noGrad,true);
  assert.deepEqual(result.metrics.matrix,S13.expected_results.matrix);
  near(result.metrics.accuracy,S13.expected_results.accuracy);
  result.rows.forEach((row,i)=>{
    const original=S13.example_data.test_records[i];
    for(const key of ['sample_id','group_id','y_true','y_pred','accepted','slices','confidence','p']){
      assert.deepEqual(row[key],original[key]);
    }
    assert.equal(row.labelPhase,'after_decision');
  });
  assert.ok(linked.select(87));
  assert.equal(linked.outputPort().fingerprint,result.fingerprint);
  assert.ok(linked.seek(2));
  assert.equal(linked.frame().row,null);
  assert.deepEqual(linked.outputPort(),selected);
});

const rawImage=makeAnalyticFrame(S02.example_data.procedural_rgb_fixture);
const raw={image:rawImage,rawSize:[rawImage.width,rawImage.height],sourceId:'analytic.geometry',hash:'qa/content',provenance:'analytic'};
const member={sample_id:'test:qa',group_id:'g7',truth:0,rgb_source_id:raw.sourceId,content_hash:raw.hash};
const recipe={id:'analytic/recipe',size:8,mode:'fit',padRGB:[128,128,128],divisor:255,floor:1e-6};
const stats={recipeId:recipe.id,mean:[.5,.45,.4],std:[.25,.2,.2]};
const plan=topology(S06.example_data.architecture,{resolution:8});
const weights=initializeWeights(plan.weights,{seed:17,version:'analytic/theta'});
const model={weights,plan,recipe,stats};
const scope={datasetVersion:'qa/dataset',splitVersion:'qa/split',recipeId:recipe.id,protocolId:'test-qa/v1',weightsVersion:weights.version,
  classOrder:[0,1,2],provenance:'live',metricProtocol:metricProtocol()};
const policy={temperature:2,rejectThreshold:1};
const options={scope,members:[member]};
const decide=()=>inferenceDecision({sample_id:'test:qa',group_id:'g7',logits:[3,2,1]},policy);

test('O26 refuses altered fingerprints, locked test, incorrect split and altered membership',async()=>{
  const envelope=await lockTestProtocol(scope,[member],{model,policy});
  await assert.rejects(validateTestProtocol(envelope,'sha256:'+'a'.repeat(64),scope,[member]),/fingerprint/);
  const changed={...envelope,payload:{...envelope.payload,recipeId:'changed'}};
  await assert.rejects(validateTestProtocol(changed,envelope.fingerprint,scope,[member]),/SHA-256/);
  const {fingerprint:_,...body}=envelope;
  body.payload={...body.payload,testLock:true};
  const locked={...body,fingerprint:await fingerprint(body)};
  await assert.rejects(validateTestProtocol(locked,locked.fingerprint,scope,[member]),/kilidi/);
  await assert.rejects(validateTestProtocol(envelope,envelope.fingerprint,{...scope,splitVersion:'other'},[member]),/split/);
  await assert.rejects(validateTestProtocol(envelope,envelope.fingerprint,scope,[{...member,truth:1}]),/üyelik/);
  await assert.rejects(lockTestProtocol({...scope,classOrder:['0',1,2]},[member],{model,policy}),/sınıf sırası/);
});

test('Actual single-image O31→O14 eval stays unlabeled and attaches truth only to a finished decision',()=>{
  const input={...raw,sample_id:member.sample_id,group_id:member.group_id};
  const res=inferRGB(input,model,policy),old=JSON.stringify(model);
  assert.deepEqual(res.order,['O31','O05','O27','O28','O18','O07','O14']);
  assert.deepEqual(res.input.inputShape,[3,8,8]);assert.equal(res.input.preview.length,64);
  assert.equal(res.noGrad,true);assert.equal(res.decision.accepted,false);
  assert.deepEqual(inferRGB(input,model,policy),res);
  assert.equal(JSON.stringify(model),old);
  assert.throws(()=>inferRGB({...input,y_true:0},model,policy),/etiketsiz/);
  assert.throws(()=>inferenceDecision({sample_id:'x',group_id:'g',logits:[3,2,1],truth:0},policy),/karar sonrasında/);
  const caseDecision=decide();
  assert.equal(Object.hasOwn(caseDecision,'y_true'),false);
  assert.throws(()=>attachTruth({...caseDecision},member),/Önce karar/);
  assert.throws(()=>attachTruth(caseDecision,{...member,group_id:'bad'}),/yetkili örnek/);
  assert.equal(attachTruth(caseDecision,member).y_true,member.truth);
});

test('Locked real compute excludes labels, keeps rejected rows, and detects test-time updates',async()=>{
  const file=await lockTestProtocol(scope,[member],{model,policy});
  const state={weights,optimizer:{step:0},scheduler:{step:0}};
  const run={...options,expectedFingerprint:file.fingerprint,mutableState:state};
  const result=await executeLockedTest(file,{...run,resolve:ref=>{
    assert.equal(Object.hasOwn(ref,'truth'),false);
    assert.equal(Object.hasOwn(ref,'y_true'),false);
    assert.equal(ref.content_hash,member.content_hash);
    return raw;
  }});
  assert.equal(result.rows[0].accepted,false);
  assert.equal(result.calibration.coverage,0);
  assert.equal(result.calibration.selectiveAccuracy,null);
  assert.equal(result.metrics.N,1);
  assert.equal(result.audit.before,result.audit.after);
  await assert.rejects(executeLockedTest(file,{...run,resolve:()=>({...raw,hash:'other'})}),/SHA-256/);
  await assert.rejects(executeLockedTest(file,{...run,resolve:()=>{
    state.optimizer.step++;
    return raw;
  }}),/digest’i değişti/);
});

test('L064 and L066 consume the published locked snapshots without modifying their policy',async()=>{
  const run=createInferenceRun();
  const metric=createMetricRun(run.outputPort),cal=createCalibrationRun(undefined,run.outputPort);
  metric.configure({experiment:'frozen'});cal.configure({experiment:'frozen'});
  assert.match(metric.frame().error,/L064/);assert.match(cal.frame().error,/L066/);
  const result=await replay(run);
  metric.configure({experiment:'frozen'});finish(metric);
  cal.configure({experiment:'frozen',temperature:20,threshold:1});finish(cal);
  assert.equal(metric.outputPort().fingerprint,result.fingerprint);
  assert.deepEqual(metric.outputPort().report.matrix,result.metrics.matrix);
  assert.equal(metricProbe(metric.frame()).ids.length,5);
  assert.equal(cal.policyPort(),null);
  assert.equal(cal.frame().result.fingerprint,result.fingerprint);
  assert.deepEqual(cal.frame().result.policy,result.policy);
  assert.equal(cal.frame().result.report.coverage,1);
  assert.equal(run.outputPort().policy.temperature,1);
});

test('Missing S10 selection stays closed and stale asynchronous E07 cannot publish to a new branch',async()=>{
  const run=createInferenceRun();
  run.configure({source:'s10'});
  assert.equal(run.frame().snapshot.state,'Q01');
  assert.equal(await run.freezeTest(),false);
  run.configure({source:'s13'});
  assert.ok(run.step());
  const pending=run.freezeTest();
  run.reset();
  assert.equal(await pending,false);
  assert.equal(run.frame().snapshot.test_lock,true);
  assert.equal(run.frame().envelope,null);
  run.configure({source:'single'});finish(run);
  assert.equal(run.frame().snapshot.state,'Q08');
  assert.ok(run.frame().single.noGrad);
  assert.equal(run.outputPort(),null);
});
