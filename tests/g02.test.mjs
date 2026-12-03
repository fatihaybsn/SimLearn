import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { defineTask,oneHot,registerManifest,curateManifest,evidenceByClass } from '../scenes/simlearn-cnn/engine/curation.js';
import { prepareIntake } from '../scenes/simlearn-cnn/state/curation-contract.js';
import { createIntakeRun } from '../scenes/simlearn-cnn/state/intake-run.js';

const source=scenarioRecords().find(({id})=>id==='S01');
const sample=(id,options={})=>({
  sample_id:id,physical_part_id:'part-'+id,capture_session:'session',camera:'cam-A',
  timestamp:'2026-10-10T10:10:00+03:00',lighting:'diffuse',background:'plain',source:'test observation',
  content_hash:id.charCodeAt(0).toString(16).repeat(32),usage_permission:'granted',labels_from_reviewers:[1,1],
  checks:{ decodable:true,channels:3,orientation_checked:true,orientation:null,parts:1,visible:true,blur:'clear' },
  ...options,
});
const curate=(samples,near_pairs=[])=>curateManifest(registerManifest({dataset_version:'test',samples,near_pairs}));

test('O01 fixed class order and one-hot',()=>{
  assert.deepEqual(defineTask().class_map,['cıvata','somun','pul']);
  assert.deepEqual(oneHot(2),[0,0,1]);
  assert.throws(()=>oneHot(3),RangeError);
});
test('S01 matches the source quotas, case outcomes and independent group probe',()=>{
  const data=prepareIntake();
  assert.equal(data.groups.length,100);
  assert.equal(new Set(data.product.accepted.map((row)=>row.sample_id)).size,1000);
  assert.ok(data.product.accepted.some(({sample_id})=>sample_id==='TEST-2-01-09'));
  for (const [lane,expected] of Object.entries(source.expected_results.quotas)) {
    const groups=data.groups.filter((g)=>g.source_lane===lane);
    const counts=[0,0,0];
    for (const g of groups) counts[g.truth]+=g.samples.length;
    assert.deepEqual({groups:groups.length,counts},expected);
  }
  assert.deepEqual(data.product.quality_log.map(({status})=>status),source.expected_results.review_states);
  assert.deepEqual(data.product.quality_log.map(({truth})=>truth),[null,null,2]);
  assert.deepEqual(data.product.near_edges,[]);
  assert.deepEqual(data.probe.physical_part_ids,['P07','P12']);
  assert.deepEqual(evidenceByClass(data.product.accepted,'camera','*').map(({unknown,matched})=>[unknown,matched]),[[500,0],[300,0],[200,0]]);
});
test('O02 validates identity, edge references and missing provenance',()=>{
  assert.throws(()=>curate([sample('A'),sample('A')]),/sample_id/);
  assert.throws(()=>curate([sample('A')],[['A','B']]),/Yakın/);
  const invalid=curate([sample('A',{timestamp:'2026-01-01',content_hash:'nope',source:null})]);
  assert.equal(invalid.quality_log[0].reason,'missing_metadata');
  assert.deepEqual(invalid.accepted,[]);
  assert.match(invalid.quality_log[0].trace.at(-2).note,/source.*timestamp_format.*content_hash_format/);
});
test('O03 rejects decode, format and permission failures and routes ambiguous frames',()=>{
  const checks=sample('A').checks;
  const choices=[
    ['A',{decodable:false},'rejected','decode_failed'],
    ['B',{channels:4},'rejected','unexpected_channels'],
    ['C',{parts:0},'review','empty_frame'],
    ['D',{parts:2},'review','multiple_parts'],
    ['E',{visible:false},'review','occluded'],
    ['F',{blur:'blurred'},'review','blurred'],
    ['G',{orientation_checked:false},'review','quality_unverified'],
    ['H',{integrity:false},'rejected','integrity_mismatch'],
  ];
  const rows=choices.map(([id,patch])=>sample(id,{checks:{...checks,...patch}}));
  rows.push(sample('I',{usage_permission:'denied'}));
  const out=curate(rows);
  assert.deepEqual(out.quality_log.map(({status,reason})=>[status,reason]),[...choices.map((x)=>x.slice(2)),['rejected','permission_denied']]);
  assert.equal(out.accepted.length,0);
});
test('O03 distinguishes unresolved votes, adjudication and missing votes',()=>{
  const out=curate([sample('A',{labels_from_reviewers:[0,2]}),
    sample('B',{labels_from_reviewers:[0,2],adjudicated_label:2}),sample('C',{labels_from_reviewers:[1]})]);
  assert.deepEqual(out.quality_log.map(({reason})=>reason),['label_disagreement','adjudicated','two_valid_votes']);
  assert.deepEqual(out.accepted.map(({truth,one_hot})=>[truth,one_hot]),[[2,[0,0,1]]]);
  assert.equal(out.accepted[0].group_id,null);
});
test('O03 exact duplicates choose the first ID and near edges resolve to accepted endpoints',()=>{
  const a=sample('A'), b=sample('B',{content_hash:a.content_hash}), c=sample('C');
  const d=sample('D',{checks:{decodable:false}});
  const out=curate([b,c,a,d],[['B','C'],['A','C'],['C','D'],['A','B']]);
  assert.deepEqual(out.accepted.map(({sample_id})=>sample_id).sort(),['A','C']);
  assert.equal(out.quality_log[0].canonical_id,'A');
  assert.equal(out.quality_log[0].reason,'exact_duplicate');
  assert.deepEqual(out.near_edges.map(({from,to,physical_part_ids})=>[from,to,physical_part_ids]),[['A','C',['part-A','part-C']]]);
  const conflict=curate([a,sample('B',{content_hash:a.content_hash,labels_from_reviewers:[2,2]})]);
  assert.deepEqual(conflict.quality_log.map(({status,reason})=>[status,reason]),Array(2).fill(['review','duplicate_label_conflict']));
});
test('S01 publication is atomic, history read-only, and revision IDs are protected',()=>{
  const run=createIntakeRun();
  const first=run.frame().snapshot.snapshot_id;
  assert.equal(run.outputPort(),null);
  assert.equal(run.step(first),true);
  assert.equal(run.step(first),false);
  assert.equal(run.select({kind:'case',id:'RAW-003'}),true);
  assert.deepEqual(run.frame().publishedCases,[]);
  assert.equal(run.frame().snapshot.index,1);
  assert.equal(run.seek(0),true);
  assert.equal(run.frame().historical,true);
  run.follow();
  while (run.step()) { /* complete only the active run */ }
  const old=run.outputPort();
  assert.equal(old.accepted.length,1000);
  assert.equal(run.frame().publishedCases.length,3);
  assert.equal(old.group_probe.provenance,'S01:leakage_probe');
  run.configure({dataset_version:'local-v2',samples:[sample('A')]});
  assert.equal(run.outputPort(),null);
  assert.throws(()=>run.configure({dataset_version:'local-v2',samples:[]}),/dataset_version/);
  assert.equal(run.seek(Number(old.snapshot_id.split('/').at(-1)),'S01-001'),true);
  assert.equal(run.frame().data.version,source.initial_conditions.manifest_version);
  run.reset();
  assert.equal(run.frame().snapshot.event_id,'E15');
});
