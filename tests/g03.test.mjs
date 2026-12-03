import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { collectComponents,runSplit,sampleAccess,SplitInputError } from '../scenes/simlearn-cnn/engine/group-split.js';
import { createIntakeRun } from '../scenes/simlearn-cnn/state/intake-run.js';
import { createSplitRun,splitDefaults,examineGroupProbe } from '../scenes/simlearn-cnn/state/split-run.js';

const readSource=()=>{
  return scenarioRecords().find(({id})=>id==='S01');
};
const stepAll=(run)=>{while(run.step()) { /* consume the active branch */ }};
const settings=(strategy,options={})=>({...splitDefaults,strategy,...options});
const row=(id,part,truth,options={})=>({
  sample_id:id,physical_part_id:part,truth,quality:'accepted',camera:'A',capture_session:'s-'+part,
  timestamp:'2026-08-02T13:20:00Z',site:'factory-1',lighting:'white',background:'clear',...options,
});
const port=(accepted,near_edges=[])=>({op_id:'O03',dataset_version:'qa',snapshot_id:'qa/7',accepted,near_edges});
const execute=(p,strategy,options={})=>runSplit(p,settings(strategy,options),'split-qa');
const intake=createIntakeRun();
stepAll(intake);
const source=intake.outputPort();
const tiny=port([row('a0','A',0),row('a1','A',0),row('b0','B',1),
  row('c0','C',2),row('d0','D',2),row('e0','E',0),row('f0','F',1)],[
  {from:'a0',to:'b0'}, {from:'b0',to:'c0'},
]);

test('O04 audits source quotas and preserves all stable IDs',()=>{
  const result=execute(source,'fixture_quota');
  const expected=readSource().expected_results;
  for (const lane of ['train','val','test']) {
    const {groups,counts,deviation}=result.audit.distribution[lane];
    assert.deepEqual({groups,counts},expected.quotas[lane]);
    assert.deepEqual(deviation,[0,0,0]);
  }
  assert.equal(result.audit.component_overlaps.length,expected.accepted_split_overlap);
  assert.equal(result.output.split.train_fit.length,700);
  assert.deepEqual(result.output.train_profile,[350,210,140]);
  assert.ok(result.output.split.members.test.some(({sample_id})=>sample_id==='TEST-2-01-09'));
  assert.equal(result.output.split.test_locked,true);
});

test('Connected components merge multiple transitive edges and existing physical groups',()=>{
  const [component]=collectComponents(tiny);
  assert.equal(component.id,'A');
  assert.deepEqual(component.physicalGroups,['A','B','C']);
  assert.deepEqual(component.members.map(({sample_id})=>sample_id),['a0','a1','b0','c0']);
  assert.throws(()=>collectComponents(port(tiny.accepted,[{from:'a0',to:'x'}])),SplitInputError);
  assert.throws(()=>collectComponents(port([row('a0','A',0),row('a0','B',0)])),SplitInputError);
});

test('Image-level stratification retains class quotas but blocks unsafe downstream use',()=>{
  const split=execute(source,'unsafe_image',{weights:[70,20,10]});
  assert.deepEqual(split.audit.distribution.train.counts,[350,210,140]);
  assert.equal(split.audit.disjoint_verified,false);
  assert.ok(split.audit.component_overlaps.some(({lanes})=>lanes.includes('test')&&lanes.includes('train')));
  assert.equal(split.output,null);
  assert.equal(sampleAccess(split.output,'TRAIN-0-00-00','fit').allowed,false);
  const small=execute(port(Array.from({length:7},(_,i)=>row('id'+i,'p'+i,0))),'unsafe_image',{weights:[33,33,34]});
  assert.equal(Object.values(small.members).flat().length,7);
});

test('The P07–P12 probe compares unsafe and safe containment without synthetic records',()=>{
  const unsafe=examineGroupProbe(source.group_probe,false);
  const safe=examineGroupProbe(source.group_probe,true);
  assert.deepEqual(unsafe.groups,['P07','P12']);
  assert.equal(unsafe.disjoint,false);
  assert.equal(safe.disjoint,true);
  assert.equal(safe.lanes[0],safe.lanes[1]);
  const run=createSplitRun();
  run.configure(settings('probe_unsafe'));
  stepAll(run);
  assert.equal(run.outputPort(),null);
  run.configure(settings('probe_safe'));
  stepAll(run);
  assert.equal(run.outputPort(),null);
});

test('Grouped holdout reports deviations, isolates components, and is stable under input order',()=>{
  const options={weights:[70,20,10]};
  const {output,audit}=execute(tiny,'group_holdout',options);
  const reversed=execute(port(tiny.accepted.slice().reverse(),tiny.near_edges.slice().reverse()),'group_holdout',options);
  assert.equal(audit.disjoint_verified,true);
  assert.deepEqual(output.split.members,reversed.output.split.members);
  const owner=Object.values(output.split.members).filter((members)=>members.some(({group_id})=>group_id==='A'));
  assert.equal(owner.length,1);
  assert.equal(owner[0].filter(({group_id})=>group_id==='A').length,4);
  assert.ok(Object.values(audit.distribution).some(({deviation})=>deviation.some((value)=>value!==0)));
  assert.throws(()=>execute(tiny,'group_holdout'),/ağırlığı/);
});

test('Optional isolation coalesces sessions and rejects absent site metadata',()=>{
  const examples=port([row('a','A',0,{capture_session:'paired'}),row('b','B',1,{capture_session:'paired'}),
    row('c','C',0,{site:null})]);
  assert.deepEqual(collectComponents(examples,'capture_session')[0].physicalGroups,['A','B']);
  assert.throws(()=>collectComponents(examples,'site'),/site/);
});

test('Temporal holdout uses UTC instants and blocks components spanning the boundary',()=>{
  const dated=[row('early','A',0),row('older','B',1),
    row('late','C',2,{timestamp:'2026-08-04T03:00:00+03:00'})];
  const options={cutoff:'2026-08-04T00:00:00Z',weights:[80,20]};
  assert.deepEqual(execute(port(dated),'temporal_holdout',options).output.split.members.test.map(({sample_id})=>sample_id),['late']);
  assert.throws(()=>execute(port(dated,[{from:'early',to:'late'}]),'temporal_holdout',options),/sınırının/);
  assert.throws(()=>execute(source,'temporal_holdout',options),/timestamp/);
});
test('Camera and site holdouts reserve only the selected observations',()=>{
  const p=port([row('a','A',0),row('b','B',1),row('c','C',2,{camera:'B',site:'factory-2'})]);
  for (const [holdoutField,holdoutValue] of [['camera','B'],['site','factory-2']]) {
    const result=execute(p,'camera_holdout',{holdoutField,holdoutValue,weights:[80,20]});
    assert.deepEqual(result.output.split.members.test.map(({sample_id})=>sample_id),['c']);
  }
  assert.throws(()=>execute(p,'camera_holdout',{holdoutField:'camera',holdoutValue:'Z',weights:[80,20]}),/rastlanmadı/);
});
test('Every CV component is validation exactly once, and no fold impersonates test',()=>{
  const results=[1,2,3].map((fold)=>execute(tiny,'group_cv',{k:3,fold}));
  assert.ok(results.every(({output})=>output.split.scope==='internal_cv' && output.split.members.test.length===0));
  const firsts=results.flatMap(({output})=>[...new Set(output.split.members.val.map(({group_id})=>group_id))]);
  assert.deepEqual(firsts.slice().sort(),collectComponents(tiny).map(({id})=>id));
  assert.deepEqual(results[0].folds,results[1].folds);
});
test('Fit, augmentation, selection, calibration and test authorization respect membership',()=>{
  const out=execute(source,'fixture_quota',{calibration:0.25}).output;
  const [{sample_id:train}]=out.split.members.train;
  const [{sample_id:testId}]=out.split.members.test;
  const [{sample_id:selection}]=out.split.val_purposes.selection;
  const [{sample_id:calib}]=out.split.val_purposes.calibration;
  const groupSet=new Set(out.split.val_purposes.selection.map(({group_id})=>group_id));
  assert.ok(out.split.val_purposes.calibration.every(({group_id})=>!groupSet.has(group_id)));
  assert.equal(out.split.val_purposes.selection.length+out.split.val_purposes.calibration.length,200);
  for (const [id,intent,allowed] of [[train,'fit',true],[train,'augment',true],[testId,'fit',false],
    [selection,'augment',false],[selection,'selection',true],[calib,'calibration',true],
    [selection,'calibration',false],[testId,'test',false]]) assert.equal(sampleAccess(out,id,intent).allowed,allowed);
});
test('O04 waits for upstream publication, snapshots and history do not publish partial results',()=>{
  const upstream=createIntakeRun();
  const run=createSplitRun(upstream.outputPort);
  const config=settings('group_holdout',{source:'intake',weights:[70,20,10]});
  run.configure(config);
  assert.equal(run.frame().snapshot.state,'Q01');
  assert.equal(run.step(),false);
  stepAll(upstream);
  run.configure(config);
  const id=run.frame().snapshot.snapshot_id;
  assert.equal(run.step(id),true);
  assert.equal(run.step(id),false);
  assert.equal(run.outputPort(),null);
  assert.equal(run.select('TRAIN-0-00'),true);
  stepAll(run);
  const ready=run.outputPort();
  assert.equal(ready.split.source_snapshot_id,upstream.outputPort().snapshot_id);
  assert.equal(run.seek(2),true);
  assert.equal(run.frame().historical,true);
  assert.equal(run.outputPort(),ready);
});

test('A frozen report can resolve its source split after the active split changes',()=>{
  const run=createSplitRun();
  stepAll(run);
  const old=run.outputPort().split;
  assert.equal(run.publishedSplit(old.split_version),old);
  run.configure(settings('fixture_quota',{calibration:0.25}));
  assert.equal(run.outputPort(),null);
  assert.equal(run.publishedSplit(old.split_version),old);
  stepAll(run);
  assert.notEqual(run.outputPort().split.split_version,old.split_version);
  assert.equal(run.publishedSplit(old.split_version).source_snapshot_id,old.source_snapshot_id);
  assert.equal(run.publishedSplit('unknown split'),null);
});
