import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { bootstrapGroups, joinErrorCell, linearPercentile, summarizeSlice } from '../scenes/simlearn-cnn/engine/error-analysis.js';
import { createInferenceRun } from '../scenes/simlearn-cnn/state/inference-run.js';
import { createMetricRun } from '../scenes/simlearn-cnn/state/metric-run.js';
import { createErrorRun } from '../scenes/simlearn-cnn/state/error-run.js';

const S13=scenarioRecords().find(row=>row.id==='S13');
const source=S13.example_data;
const finish=run=>{while(run.step(run.frame().snapshot.snapshot_id)){}};
const inference=createInferenceRun();
inference.step();
await inference.freezeTest();await inference.startTest();finish(inference);
const testPort=inference.outputPort();
const metrics=createMetricRun(inference.outputPort);
metrics.configure({experiment:'frozen'});finish(metrics);
const cell=metrics.cellPort();

test('L065/L067 connect five S13 pul→somun records in original order and reject cross-protocol rows',()=>{
  const bound=joinErrorCell(testPort,cell);
  const expected=source.test_records.filter(row=>row.y_true===2&&row.y_pred===1);
  assert.equal(bound.selected.length,S13.expected_results.pul_to_somun_count);
  assert.deepEqual(bound.selected.map(row=>row.sample_id),expected.map(row=>row.sample_id));
  assert.equal(bound.fingerprint,testPort.fingerprint);
  assert.throws(()=>joinErrorCell(null,cell),/L065/);
  assert.throws(()=>joinErrorCell(testPort,{...cell,fingerprint:'another'}),/L067/);
  assert.throws(()=>joinErrorCell(testPort,{...cell,sampleIds:[...cell.sampleIds].reverse()}),/sırası/);
  assert.throws(()=>joinErrorCell({...testPort,audit:{...testPort.audit,updates:1}},cell),/L065/);
});

test('Slice support, explicit unknown metadata, confidence filter and unverified cause',()=>{
  const bound=joinErrorCell(testPort,cell);
  const all=summarizeSlice(bound);
  assert.equal(all.support,100);
  assert.equal(all.groupCount,S13.expected_results.group_count);
  assert.equal(all.errorCount,20);
  assert.equal(all.oneFrameEffect,.01);
  assert.equal(all.finding,'incelenecek');assert.ok(all.checks.includes('yansıma'));
  const expected=source.test_records.filter(row=>row.slices.camera==='B');
  const slice=summarizeSlice(bound,{field:'camera',value:'B'});
  assert.equal(slice.support,expected.length);
  assert.equal(slice.groupCount,new Set(expected.map(row=>row.group_id)).size);
  assert.equal(slice.selected.length,expected.filter(row=>row.y_true===2&&row.y_pred===1).length);
  assert.equal(slice.metrics.accuracy,expected.filter(row=>row.y_true===row.y_pred).length/expected.length);
  const unknown=summarizeSlice(bound,{field:'background',value:null});
  assert.equal(unknown.support,100);
  assert.equal(summarizeSlice(bound,{minConfidence:1}).support,0);
  assert.throws(()=>summarizeSlice(bound,{field:'camera',value:'zz'}),/dilim/);
  assert.throws(()=>summarizeSlice(bound,{minConfidence:-1}),/confidence/);
});

test('1,000 physical-group resamples preserve whole contributions, deterministic interval and source rules',()=>{
  const result=bootstrapGroups(testPort.rows,source.bootstrap);
  assert.equal(result.unit,source.bootstrap.unit);
  assert.equal(result.replicates,source.bootstrap.replicates);
  assert.equal(result.groupIds.length,S13.expected_results.group_count);
  assert.deepEqual(bootstrapGroups(testPort.rows,source.bootstrap),result);
  assert.equal(result.valid,1000);assert.equal(result.invalid,0);
  const byGroup=new Map();
  for(const row of source.test_records)byGroup.set(row.group_id,[...(byGroup.get(row.group_id)??[]),row]);
  const independentlyScored=result.traces.map(({draw,support,value})=>{
    const samples=draw.flatMap(id=>byGroup.get(id));
    const accuracy=samples.filter(row=>row.y_true===row.y_pred).length/samples.length;
    assert.equal(support,samples.length);
    assert.equal(value,accuracy);
    return accuracy;
  }).sort((a,b)=>a-b);
  const sorted=independentlyScored;
  assert.deepEqual(result.interval,[.025,.975].map(p=>{
    const rank=999*p;
    return sorted[Math.floor(rank)]*(1-rank%1)+sorted[Math.ceil(rank)]*(rank%1);
  }));
  assert.deepEqual(result.interval,[.69,.9]);
  assert.ok(new Set(result.traces[0].draw).size<result.groupIds.length);
  assert.equal(result.traces[0].value,.76);
  assert.equal(linearPercentile([0,2,4,8],.25),1.5);
});

test('Absent recall support counts invalid replicates and rejects matrix-only uncertainty',()=>{
  const rows=[
    {sample_id:'a',group_id:'A',y_true:0,y_pred:0},
    {sample_id:'b',group_id:'B',y_true:2,y_pred:2},
    {sample_id:'c',group_id:'B',y_true:2,y_pred:1},
  ];
  const result=bootstrapGroups(rows,{metric:'recall2',replicates:100,seed:17});
  assert.ok(result.invalid>0);
  assert.equal(result.invalid,result.traces.filter(row=>row.draw.every(group=>group==='A')).length);
  assert.ok(result.traces.some(row=>row.draw.every(group=>group==='B')&&row.support===4&&row.value===.5));
  assert.equal(bootstrapGroups(rows.slice(0,1),{metric:'recall2',replicates:10}).interval,null);
  assert.throws(()=>bootstrapGroups(testPort.metrics.matrix),/kimliği/);
  assert.throws(()=>bootstrapGroups(rows,{seed:-1}),/ayarları/);
});

test('New capture branch, inspections and empty slices leave locked outputs untouched',()=>{
  const run=createErrorRun(inference.outputPort,metrics.cellPort);
  const before=inference.outputPort(),matrixBefore=metrics.outputPort();
  finish(run);
  const first=run.outputPort();
  assert.equal(first.sourceFingerprint,before.fingerprint);
  assert.ok(run.select({row:4,replicate:999}));
  assert.equal(run.outputPort().report.bootstrap,first.report.bootstrap);
  assert.ok(run.newCapture());
  assert.notEqual(run.frame().activeBranch,first.branch_id);
  assert.equal(run.frame().snapshot.event_id,'E11');finish(run);
  assert.equal(run.outputPort().id,'task.capture_plan');
  assert.equal(run.outputPort().report.capture.nextProtocolRequired,true);
  assert.deepEqual(run.outputPort().report.capture.records,cell.sampleIds);
  run.configure({minConfidence:1});finish(run);
  assert.equal(run.outputPort().report.summary.support,0);
  assert.equal(run.outputPort().report.bootstrap,null);
  assert.deepEqual(inference.outputPort(),before);assert.deepEqual(metrics.outputPort(),matrixBefore);
});
