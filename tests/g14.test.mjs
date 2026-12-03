import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { classificationReport, oneVsRestAt, oneVsRestCurve } from '../scenes/simlearn-cnn/engine/metrics.js';
import { createMetricRun, metricProbe } from '../scenes/simlearn-cnn/state/metric-run.js';
import { createSplitRun } from '../scenes/simlearn-cnn/state/split-run.js';

const source=scenarioRecords().find(({id})=>id==='S13');
const ref=source.expected_results,example=source.example_data;
const near=(n,e)=>assert.ok(Math.abs(n-e)<1e-9,n+' != '+e);
const finish=run=>{while(run.step(run.frame().snapshot.snapshot_id)) {}};

test('S13 100 rows, all per-class and aggregate metrics, scored top-k and NLL',()=>{
  const {test_records:rows}=example;
  const r=classificationReport(rows);
  assert.deepEqual(r.matrix,ref.matrix);
  for(const [i,row] of r.classes.entries()){
    near(row.precision,ref.precision[i]);near(row.recall,ref.recall[i]);near(row.f1,ref.f1[i]);
  }
  near(r.accuracy,ref.accuracy);near(r.micro.f1,ref.accuracy);
  near(r.macroPrecision,ref.macro_precision);near(r.macroF1,ref.macro_f1);
  near(r.weightedF1,ref.weighted_f1);near(r.balancedAccuracy,ref.balanced_accuracy);
  assert.equal(r.cells[2][1].length,ref.pul_to_somun_count);
  assert.equal(new Set(rows.map(row=>row.group_id)).size,ref.group_count);
  near(r.nll,-rows.reduce((sum,row)=>sum+Math.log(row.p[row.y_true]),0)/rows.length);
  assert.equal(r.topK[0].n,80);assert.equal(r.topK[2].n,100);
  const split=createSplitRun();finish(split);
  const members=new Map(split.outputPort().split.members.test.map(row=>[row.sample_id,row]));
  rows.forEach(row=>{assert.equal(members.get(row.sample_id).group_id,row.group_id);assert.equal(members.get(row.sample_id).truth,row.y_true);});
});

test('OvR groups ties, source thresholds, AP, Wilcoxon AUC and single-class absence',()=>{
  const {y,scores,thresholds}=example.ovr;
  thresholds.forEach((threshold,i)=>{
    const row=oneVsRestAt(y,scores,threshold);
    assert.deepEqual([row.tp,row.fp,row.fn,row.tn],ref.ovr_counts[i]);
  });
  const curve=oneVsRestCurve(y,scores);
  near(curve.ap,ref.ap);near(curve.auc,ref.roc_auc);
  const tied=oneVsRestCurve([1,0,1,0],[.6,.6,.2,.1]);
  assert.equal(tied.points.length,4);
  near(tied.auc,2.5/4);
  assert.equal(oneVsRestCurve([1,1],[.7,.5]).auc,null);
  assert.equal(oneVsRestCurve([0,0],[.7,.5]).ap,null);
  assert.throws(()=>oneVsRestAt([0,2],[.3,.5],.4),/OvR/);
});

test('Zero denominator, absent score, fixed macro F1 and top-k tie use source conventions',()=>{
  const r=classificationReport([{sample_id:'a',y_pred:0,y_true:0,p:[1/3,1/3,1/3]}]);
  assert.equal(r.classes[1].precision,null);
  assert.equal(r.classes[1].recall,null);
  assert.equal(r.classes[1].f1,null);
  assert.deepEqual(r.missing,[1,2]);
  near(r.macroF1,1/3);near(r.balancedAccuracy,1);
  assert.equal(r.topK[0].n,1);
  const noScore=classificationReport([{sample_id:'a',y_pred:0,y_true:1}]);
  assert.equal(noScore.nll,null);assert.equal(noScore.topK,null);
  assert.throws(()=>classificationReport([{sample_id:'a',y_pred:0,y_true:1,p:[.2,.2,.2]}]),/olasılık/);
  assert.throws(()=>classificationReport([{sample_id:'a',y_pred:0,y_true:1},{sample_id:'a',y_pred:1,y_true:2}]),/yinelenmiş/);
});

test('E13 cell and independent OvR probe preserve fixture predictions and matrix',()=>{
  const run=createMetricRun();finish(run);
  const port=run.outputPort(),fingerprint=JSON.stringify(port);
  assert.equal(port.scope,'fixture');
  assert.equal(port.protocol_id,'parts-fixture-test-v1');
  assert.ok(run.select({truth:2,predicted:1,row:0}));
  assert.equal(metricProbe(run.frame()).ids.length,5);
  assert.ok(run.select({row:3}));
  assert.equal(metricProbe(run.frame()).record.y_true,2);
  assert.equal(JSON.stringify(run.outputPort()),fingerprint);
  run.configure({experiment:'ovr'});finish(run);
  const snap=run.frame().snapshot.snapshot_id;
  assert.ok(run.select({threshold:.75}));
  assert.equal(metricProbe(run.frame()).binary.tp,1);
  assert.equal(run.frame().snapshot.snapshot_id,snap);
  assert.equal(run.outputPort(),null);
  assert.ok(run.seek(4,port.branch_id));
  assert.equal(run.frame().result.report,port.report);
  assert.equal(JSON.stringify(port),fingerprint);
});
