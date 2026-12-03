import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { createTransferRun,transferPlan } from '../scenes/simlearn-cnn/state/transfer-run.js';
import { liveReadout } from '../scenes/simlearn-cnn/world/live-controls.js';

const source=scenarioRecords().find(row=>row.id==='S11');
const finish=run=>{while(run.step()){}};

test('S11 has a file-independent ResNet18 topology and the exact two optimizer phase plans',()=>{
  const one=transferPlan(1),two=transferPlan(2);
  assert.equal(one.head,source.expected_results.head_parameters);
  assert.deepEqual(one.normalization,source.example_data.normalization);
  assert.deepEqual(two.layers.map(row=>row.output),[[64,56,56],[64,56,56],[128,28,28],[256,14,14],[512,7,7],[512,1,1],[3,1,1]]);
  assert.deepEqual(two.layers.filter(row=>row.projection).map(row=>row.id),['layer2','layer3','layer4']);
  assert.deepEqual(one.layers.filter(row=>row.trainable).map(row=>row.id),['head']);
  assert.deepEqual(two.layers.filter(row=>row.trainable).map(row=>row.id),['layer4','head']);
  assert.equal(two.groups[0].lr,source.example_data.phase_2.head_lr);
  assert.equal(two.groups[1].lr,source.example_data.phase_2.layer4_lr);
  assert.equal(two.groups[1].count,8388608);
  assert.equal(two.bnFrozen,true);
  assert.throws(()=>transferPlan(0),/fazı/);
});

test('Transfer phase configuration and selection are immutable and phase history remains accessible',()=>{
  const run=createTransferRun();
  finish(run);
  const first=run.frame();
  assert.ok(run.select(4));
  assert.equal(run.frame().snapshot.snapshot_id,first.snapshot.snapshot_id);
  run.configure({phase:2});finish(run);
  assert.equal(run.frame().result.phase,2);
  assert.ok(run.seek(first.latestIndex,first.activeBranch));
  assert.equal(run.frame().result.phase,1);
  run.follow();
  assert.equal(run.frame().result.phase,2);
  run.configure({phase:-1});assert.equal(run.frame().snapshot.state,'Q01');
});

test('Phase-two display exposes an uncommitted candidate without moving the published step',()=>{
  const frame={snapshot:{type:'transfer-phase',scenario_id:'S11',op_id:'O20',
    data:{transferPhase:2,globalStep:1,optimizerGroups:[{name:'head',lr:.001},{name:'layer4_non_bn',lr:.0001}]}},
    config:{source:'analytic'},prepared:true};
  assert.match(liveReadout(frame).text,/Aday hesaplandı/);
  assert.match(liveReadout(frame).meta,/Yayımlanan step 1/);
});
