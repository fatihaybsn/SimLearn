import test from 'node:test';
import assert from 'node:assert/strict';
import { createRGBRun, pixelEvidence } from '../scenes/simlearn-cnn/state/rgb-run.js';
import { createBackboneRun, backboneLayerProbe } from '../scenes/simlearn-cnn/state/backbone-run.js';
import { createLossRun } from '../scenes/simlearn-cnn/state/loss-run.js';
import { flows, flowIdentity } from '../scenes/simlearn-cnn/state/flow.js';
import { operationLinks } from '../scenes/simlearn-cnn/world/relationships.js';
import { campusRoutes, flowCorridors, routePoints, stationCenters, stationCorridors, stationFootprints } from '../scenes/simlearn-cnn/world/station-layout.js';

const finish=run=>{while(run.step()){}};

test('S02 published pixels and the first RGB tensor feed every true CNN layer in order',()=>{
  const rgb=createRGBRun();
  assert.equal(rgb.preview(rgb.frame().snapshot.snapshot_id,0),null);
  finish(rgb);
  const frames=rgb.frame();
  const item=frames.result.items[0];
  const pixel=pixelEvidence(frames.result,item,{surface:'source',x:24,y:35});
  assert.ok(pixel.trace.terms.some(tap=>tap.xy.join()===pixel.dest.join()));
  const source=rgb.outputPort();
  assert.equal(rgb.preview(source.snapshot_id,0),item);
  assert.equal(rgb.preview(source.snapshot_id,1),null);
  const cnn=createBackboneRun(rgb.outputPort);
  cnn.configure({experiment:'forward',weights:'scratch'});
  const seen=[];
  while(cnn.step()){
    const probe=backboneLayerProbe(cnn.frame());
    if(probe)seen.push(probe);
  }
  assert.equal(seen[0].input,source.batch.X);
  assert.equal(seen[0].inputRevision,source.snapshot_id);
  assert.equal(seen[0].sample,source.batch.sample_refs[0]);
  assert.deepEqual(seen.map(row=>row.op_id),Array(3).fill(['O09','O11','O08','O10']).flat());
  for(let i=1;i<seen.length;i++){
    assert.equal(seen[i].input,seen[i-1].output);
    assert.equal(seen[i].inputRevision,seen[i-1].revision);
    assert.equal(seen[i].sample,seen[0].sample);
  }
  assert.deepEqual(seen[0].input.shape,[1,3,64,64]);
  assert.deepEqual(seen.at(-1).output.shape,[1,64,8,8]);
  const decision=createLossRun(undefined,cnn.logitsPort);
  decision.configure({source:'backbone',target:'none',mode:'eval'});
  finish(decision);
  assert.equal(decision.frame().result.port.sample_refs[0],source.batch.sample_refs[0]);
  assert.equal(rgb.preview(decision.frame().result.port.source_snapshot_id,0),item);
  assert.equal(decision.gradientPort(),null);
  assert.equal(flowIdentity(decision.outputPort()).sample,source.batch.sample_refs[0].sample_id);
  rgb.reset();
  assert.equal(rgb.preview(source.snapshot_id,0),item);
  assert.equal(cnn.logitsPort(),null);
  assert.equal(decision.outputPort(),null);
});

test('Guided handoffs have explicit source contracts and every station has an assigned corridor',()=>{
  const modes=flowCorridors.flatMap(row=>row.modes);
  assert.deepEqual([...modes].sort(),Object.keys(stationCenters).sort());
  const links=new Set(operationLinks.map(link=>link.id));
  for(const {steps} of Object.values(flows)){
    assert.ok(steps.every(step=>modes.includes(step.mode)));
    assert.ok(steps.slice(1).every(step=>links.has(step.link)));
  }
  assert.equal(flows.data.steps.find(step=>step.mode==='rgb').requiresFiles,true);
  assert.equal(flows.test.steps.find(step=>step.mode==='inference').gate,true);
});

test('Overview arrows connect the source and destination platforms in their process order',()=>{
  const front=flowCorridors.slice(0,2).flatMap(row=>row.modes);
  assert.deepEqual(front,['intake','split','training','rgb','backbone','loss']);
  assert.ok(front.slice(1).every((mode,index)=>stationCenters[mode][0]>stationCenters[front[index]][0]));
  assert.equal(stationCenters.training[1],stationCenters.rgb[1]);
  assert.notEqual(stationCorridors.rgb,stationCorridors.backbone);
  const contracts=new Map(operationLinks.map(link=>[link.id,link]));
  for(const route of campusRoutes){
    const link=contracts.get(route.id);
    assert.equal(route.to,link.to,route.id);
    // The topology view also executes the O07 head and shows its logits leaving the CNN.
    assert.equal(route.from,route.id==='L038'?'backbone':link.from,route.id);
    const points=routePoints(route);
    for(const [mode,[x,y,z]] of [[route.from,points[0]],[route.to,points.at(-1)]]){
      const [cx,cz]=stationCenters[mode];
      const [width,depth]=stationFootprints[mode];
      const boundary=Math.max(Math.abs(x-cx)/(width+.8),Math.abs(z-cz)/(depth+.8));
      assert.ok(Math.abs(boundary-1)<1e-9,route.id);
      assert.equal(y,stationCorridors[mode].height-.2);
    }
  }
  assert.ok(['L039','L045','L061','L066'].every(id=>campusRoutes.find(route=>route.id===id)?.conditional));
});

test('S07 backward uses the activation and GAP saved by the same guided forward pass',async()=>{
  const {createWindowRun}=await import('../scenes/simlearn-cnn/state/window-run.js');
  const {createNeuronRun,microConvolution}=await import('../scenes/simlearn-cnn/state/neuron-run.js');
  const {createPoolingRun}=await import('../scenes/simlearn-cnn/state/pooling-run.js');
  const {createBackwardRun}=await import('../scenes/simlearn-cnn/state/backward-run.js');
  const {createOptimizerRun}=await import('../scenes/simlearn-cnn/state/optimizer-run.js');
  const conv=createWindowRun({microEngine:microConvolution()});
  finish(conv);
  const act=createNeuronRun(conv.outputPort);
  act.configure({experiment:'conv'});
  finish(act);
  assert.equal(act.outputPort().source_snapshot_id,conv.outputPort().snapshot_id);
  const pool=createPoolingRun(act.activationPort);
  pool.configure({source:'linked',kind:'gap'});
  finish(pool);
  const head=createNeuronRun(undefined,undefined,undefined,pool.outputPort);
  head.configure({experiment:'head',headSource:'flow'});
  finish(head);
  assert.equal(head.outputPort().sample_id,conv.outputPort().sample_id);
  assert.equal(head.outputPort().micro_cache,head.frame().result.head.micro_cache);
  const loss=createLossRun(head.outputPort);
  loss.configure({source:'head'});
  finish(loss);
  const bwd=createBackwardRun(loss.gradientPort);
  bwd.configure({source:'linked'});
  finish(bwd);
  assert.equal(bwd.frame().result.activation,head.outputPort().micro_cache.activation);
  const optimizer=createOptimizerRun(bwd.outputPort);
  optimizer.configure({experiment:'micro',source:'linked'});
  finish(optimizer);
  assert.ok(Math.abs(optimizer.frame().result.loss.rows[0].loss-1.041775708)<1e-9);
});
