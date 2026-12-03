import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { crc32,deflateSync } from 'node:zlib';
import { createGateway,createRPC } from '../../scripts/live-bridge.mjs';
import { makeAnalyticFrame,resizeRGB,rgbFrame } from '../../scenes/simlearn-cnn/engine/rgb.js';
import scenarios from '../../scenes/simlearn-cnn/assets/scenarios.json' with {type:'json'};
import { createLiveRun } from '../../scenes/simlearn-cnn/state/live-run.js';

const python=process.env.SIMLEARN_PYTHON??'python3';
const frame=makeAnalyticFrame(scenarios.scenarios.find(row=>row.id==='S02').example_data.procedural_rgb_fixture);
function png(width,height,pixels){
  function chunk(name,data){
    const head=Buffer.alloc(8),tail=Buffer.alloc(4);
    head.writeUInt32BE(data.length,0);head.write(name,4);
    tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4),data])));
    return Buffer.concat([head,data,tail]);
  }
  const info=Buffer.alloc(13);
  info.writeUInt32BE(width,0);info.writeUInt32BE(height,4);info[8]=8;info[9]=2;
  const scan=Buffer.alloc(height*(3*width+1));
  for(let y=0;y<height;y++)Buffer.from(pixels.slice(y*3*width,(y+1)*3*width)).copy(scan,y*(3*width+1)+1);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',info),
    chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]);
}

function qaInputs(){
  const members={},images=new Map(),train=[];
  for(const [laneIndex,lane] of ['train','val','test'].entries()){
    members[lane]=[];
    for(let i=0;i<3;i++){
      const w=28+i,h=22+2*laneIndex,values=[];
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)values.push(...frame.pixel(30+i*23+x,26+laneIndex*10+y));
      const data=png(w,h,values),sample_id=lane+':'+i;
      const content_hash=createHash('sha256').update(data).digest('hex');
      members[lane].push({sample_id,group_id:'part:'+sample_id,truth:i,content_hash});
      images.set(sample_id,data.toString('base64'));
      if(lane==='train')train.push(rgbFrame(w,h,Uint8Array.from(values)));
    }
  }
  return {args:{datasetVersion:'S02/qa',splitVersion:'S02/qa/split',provenance:'analytic',members},images,train};
}

async function session(rpc,input){
  const {run}=await rpc.call({action:'open',...input.args});
  const call=(action,args={},opts={})=>rpc.call({action,run,...args},opts);
  await assert.rejects(call('ready'),/eksik/);
  for(const [sample,bytes] of input.images)await call('image',{sample,bytes});
  return {call,ready:await call('ready')};
}

test('PyTorch CPU decode, train-only fit, O29 parity, isolated commit, deterministic resume, and E07/E08/E09',async()=>{
  const rpc=createRPC(python);
  try{
    const ready=await rpc.call({action:'health'});
    assert.equal(ready.device,'cpu');assert.equal(ready.dtype,'torch.float32');assert.match(ready.torch,/\+cpu/);
    const data=qaInputs();
    const a=await session(rpc,data);
    const bad=structuredClone(data.args);
    bad.members.test[0].group_id=bad.members.train[0].group_id;
    await assert.rejects(rpc.call({action:'open',...bad}),/sızıntısı/);
    assert.equal(a.ready.statistics.countPerChannel,3*64*64);
    const sum=[0,0,0];
    for(const image of data.train){
      const normalized=resizeRGB(image,{size:64,mode:'fit',padRGB:[128,128,128]}).image;
      for(let y=0;y<64;y++)for(let x=0;x<64;x++)normalized.pixel(x,y).forEach((v,c)=>{sum[c]+=v/255;});
    }
    sum.forEach((n,c)=>assert.ok(Math.abs(n/(3*64*64)-a.ready.statistics.mean[c])<1e-4));
    assert.equal(a.ready.globalStep,0);
    await assert.rejects(a.call('test',{fingerprint:'sha256:other'}),/kilidi/);
    await assert.rejects(a.call('save',{expected:0}),/sınırında/);
    const candidate=await a.call('prepare',{expected:0});
    const {trace}=candidate.preview, conv=trace.layers[0];
    assert.equal(trace.globalStep,1);
    assert.equal(trace.optimizerStep,1);
    assert.equal(trace.runningCount,1);
    assert.equal(trace.sampleIds.length,3);
    assert.equal(trace.lr,.001);
    const expected=conv.inputs.reduce((z,x,i)=>z+x*conv.filter[i],0);
    assert.ok(Math.abs(expected-conv.z)<2e-6);
    assert.equal((await a.call('status')).globalStep,0);
    assert.deepEqual(await a.call('prepare',{expected:0}),candidate);
    await assert.rejects(a.call('commit',{expected:0,token:'other'}),/eşleşmeyen/);
    const ack={expected:0,token:candidate.token};
    const commit=await a.call('commit',ack);
    assert.equal(commit.phase,'validate');
    assert.deepEqual(await a.call('commit',ack),commit);
    await assert.rejects(a.call('prepare',{expected:0}),/sürüm/);
    const val=await a.call('prepare',{expected:1});
    assert.equal(val.preview.trace.op_id,'O30');
    assert.equal((await a.call('status')).phase,'validate');
    const end=await a.call('commit',{expected:1,token:val.token});
    assert.equal(end.phase,'boundary');assert.equal(end.best.epoch,1);assert.equal(end.globalStep,1);
    const file=await a.call('save',{expected:2});
    const b=await session(rpc,data);
    await assert.rejects(b.call('restore',{expected:0,envelope:{...file,sha256:'bad'}}),/SHA-256/);
    const restored=await b.call('restore',{expected:0,envelope:file});
    assert.equal(restored.phase,'boundary');
    const resumed=await b.call('prepare',{expected:1});
    const uninterrupted=await a.call('prepare',{expected:2});
    assert.equal(resumed.preview.epoch,2);
    assert.equal(resumed.preview.globalStep,2);
    assert.deepEqual(resumed.preview.trace,uninterrupted.preview.trace);
    const c=await session(rpc,data);
    await c.call('restore',{expected:0,envelope:file});
    const sealed=await c.call('seal',{expected:1});
    assert.equal(sealed.testLock,false);
    assert.match(sealed.frozenWeightsVersion,/\/theta\/1$/);
    await assert.rejects(c.call('test',{fingerprint:'bad'}),/fingerprint/);
    const result=await c.call('test',{fingerprint:sealed.fingerprint});
    assert.equal(result.metrics.support,3);
    assert.equal(result.provenance,'analytic');
    assert.equal(result.audit.updates,0);
    assert.equal(result.audit.before,result.audit.after);
    assert.ok(result.rows.every(row=>row.labelPhase==='after_decision'&&row.sample_id.startsWith('test:')));
    assert.deepEqual(await c.call('test',{fingerprint:sealed.fingerprint}),result);
  }finally{await rpc.close();}
});

test('Timed out and cancelled RPC requests release the caller and permit a fresh request',async()=>{
  const rpc=createRPC(python,{timeout:30000});
  try{
    await assert.rejects(rpc.call({action:'health'},{timeoutMs:1}),/zaman aşımı/);
    const cancelled=new AbortController();
    const waiting=rpc.call({action:'health'},{signal:cancelled.signal});
    cancelled.abort();
    await assert.rejects(waiting,/iptal/);
    assert.equal((await rpc.call({action:'health'})).device,'cpu');
  }finally{await rpc.close();}
});

test('Same-origin HTTP gateway blocks cross-origin and missing-service cases without changing ordinary scene routes',async()=>{
  const rpc={call:async args=>{if(args.action==='health')return {device:'cpu'};throw new Error('missing');}};
  const server=createGateway(rpc,1).listen(0,'127.0.0.1');
  await once(server,'listening');
  const root='http://127.0.0.1:'+server.address().port;
  const request=(action,headers={})=>fetch(root+'/simlearn-api',{method:'POST',
    headers:{'content-type':'application/json',...headers},body:JSON.stringify({action})});
  try{
    assert.equal((await request('health',{origin:'https://example.com'})).status,405);
    assert.equal((await request('invalid')).status,400);
    assert.deepEqual(await (await request('health',{origin:root})).json(),{result:{device:'cpu'}});
    assert.equal((await fetch(root+'/?scene=simlearn-cnn')).status,503);
  }finally{await new Promise(resolve=>server.close(resolve));}
});

test('E14 opens a new Scenie branch while the previous CPU snapshots stay readable',async()=>{
  const ready={revision:0,phase:'train',globalStep:0};
  const resumed={revision:1,phase:'boundary',globalStep:4};
  const closed=[];
  const run=createLiveRun({getLocal:()=>({members:{train:[],val:[],test:[]},files:new Map()}),
    rpc:async(action,args)=>{
      if(action==='ready')return ready;
      if(action==='restore')return resumed;
      if(action==='close')closed.push(args.run);
      return {};
    }});
  await run.start({source:'local'});
  const previous=run.frame();
  assert.equal(previous.snapshot.type,'ready');
  assert.ok(await run.restore({format:'test'}));
  const restored=run.frame();
  assert.notEqual(restored.activeBranch,previous.activeBranch);
  assert.equal(restored.snapshot.event_id,'E14');
  assert.equal(restored.snapshot.state,'Q02');
  assert.equal(restored.snapshot.data.globalStep,4);
  assert.ok(run.seek(previous.snapshot.index,previous.activeBranch));
  assert.equal(run.frame().snapshot.data.globalStep,0);
  run.follow();
  assert.equal(run.frame().snapshot.data.globalStep,4);
  run.dispose();
  assert.equal(closed.length,1);
});
