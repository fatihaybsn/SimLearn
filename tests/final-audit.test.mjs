import test from 'node:test';
import assert from 'node:assert/strict';
import { calibratedLogits } from '../scenes/simlearn-cnn/engine/calibration.js';
import { classificationReport } from '../scenes/simlearn-cnn/engine/metrics.js';
import { createErrorRun } from '../scenes/simlearn-cnn/state/error-run.js';
import { createInferenceRun } from '../scenes/simlearn-cnn/state/inference-run.js';
import { createMetricRun } from '../scenes/simlearn-cnn/state/metric-run.js';
import { createTestReports } from '../scenes/simlearn-cnn/state/test-reports.js';
import { createOptimizerRun } from '../scenes/simlearn-cnn/state/optimizer-run.js';
import { createTrainingRun } from '../scenes/simlearn-cnn/state/training-run.js';
import { createValidationRun } from '../scenes/simlearn-cnn/state/validation-run.js';
import { sectionRelationships, operationLinks } from '../scenes/simlearn-cnn/world/relationships.js';
import { member } from './research-archive.mjs';

function finish(run){
  while(run.step()){}
}

test('O23 NLL and top-k use finite log-probabilities through underflow',()=>{
  const {p,logProb,y_pred}=calibratedLogits([0,-1000,-900],1);
  assert.deepEqual(p,[1,0,0]);
  const row={sample_id:'underflow',y_true:2,y_pred,p,logProb};
  const report=classificationReport([row]);
  assert.equal(report.nll,900);
  assert.deepEqual(report.topK.map(item=>item.n),[0,1,1]);
  assert.throws(()=>classificationReport([{...row,logProb:[0,-1000,-1]}]),/eşleşmeli/);
});

test('E09 alone publishes and L067 resolves its own frozen report after a new one is published',async()=>{
  const reports=createTestReports();
  const inference=createInferenceRun({publishReport:reports.publish});
  const metrics=createMetricRun(reports.read);
  const errors=createErrorRun(reports.read,metrics.cellPort);
  assert.ok(inference.step());
  assert.ok(await inference.freezeTest());
  assert.ok(await inference.startTest());
  assert.equal(reports.read(),null);
  finish(inference);
  const first=reports.read();
  assert.equal(first.event_id,'E09');
  metrics.configure({experiment:'frozen'});
  finish(metrics);
  const cell=metrics.cellPort();
  assert.equal(cell.fingerprint,first.fingerprint);
  assert.equal(cell.sampleIds.length,5);

  const second=Object.freeze({...first,fingerprint:'other',scenario_id:'S09'});
  assert.equal(reports.publish({...second,event_id:'E08'}),false);
  assert.equal(reports.read(),first);
  assert.ok(reports.publish(second));
  assert.ok(inference.seek(0));
  assert.equal(reports.read(),second);
  assert.equal(reports.read(first.fingerprint),first);
  errors.configure({});
  finish(errors);
  assert.equal(errors.frame().snapshot.scenario_id,'S13');
  assert.equal(errors.frame().bound.fingerprint,first.fingerprint);
});

test('E04 identifies actual commits and E06 identifies completed selection',()=>{
  const optimizer=createOptimizerRun();
  optimizer.configure({experiment:'micro'});
  const training=createTrainingRun();
  training.configure({experiment:'transaction'});
  const validation=createValidationRun();
  for(const run of [optimizer,training,validation]){
    const expected=run===validation?'E06':'E04';
    const phase=run===validation?'select':'commit';
    let sawPhase=false;
    const initialVersion=run.frame().snapshot.weight_version;
    while(run.step()){
      const {type,event_id,weight_version,gradient_id,update_id}=run.frame().snapshot;
      if(type==='draft'){
        assert.equal(weight_version,initialVersion);
        assert.equal(update_id,null);
      }
      if(type==='commit'){
        assert.notEqual(weight_version,initialVersion);
        const port=run===training?training.transactionPort():optimizer.outputPort();
        assert.equal(port.weight_version,weight_version);
        assert.ok(gradient_id&&update_id);
      }
      if(event_id===expected){
        sawPhase=true;
        assert.ok(type===phase||run===validation&&type==='publish');
      }else if(run!==validation){
        assert.notEqual(type,phase);
      }
    }
    assert.ok(sawPhase,phase);
  }
});

test('Every original L and CE is available through its actual operation or concept context',()=>{
  const {connections}=JSON.parse(member('simulation.json'));
  const {edges}=JSON.parse(member('concepts.json'));
  const modes=new Set(operationLinks.flatMap(link=>[link.from,link.to]));
  assert.ok(!modes.has(undefined));
  const sections=[...modes].map(sectionRelationships);
  for(const [items,key] of [[connections,'links'],[edges,'concepts']]){
    const shown=new Set(sections.flatMap(item=>item[key]).map(({id})=>id));
    assert.deepEqual([...shown].sort(),items.map(({id})=>id).sort());
  }
});
