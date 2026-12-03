import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioRecords } from './research-archive.mjs';
import { augmentation, axisWeights, chwTensor, orientRGB, rawAddress, resizeRGB, rgbFrame, stackTensors, statsFitter } from '../scenes/simlearn-cnn/engine/rgb.js';
import { createRGBRun, pixelEvidence, rgbDefaults } from '../scenes/simlearn-cnn/state/rgb-run.js';
import { decodeLocalRGB, headerFor } from '../scenes/simlearn-cnn/state/local-rgb.js';

const oracle=scenarioRecords().find(row=>row.id==='S02');
const near=(actual,expected,tolerance=1e-12)=>assert.ok(Math.abs(actual-expected)<tolerance,actual+' ≠ '+expected);
const runToEnd=run=>{while (run.step(run.frame().snapshot.snapshot_id)) {} return run.frame();};
const gray=(w,h,values)=>rgbFrame(w,h,Uint8Array.from(values.flatMap(v=>[v,v,v])));
const rec=(size,mode='fit')=>({id:'unit-rgb',size,mode,padRGB:[128,128,128],divisor:255,floor:1e-6});

test('S02 · ZIP oracle: pre-resize probe, fixed draw, dimensions, indexed CHW/NCHW',()=>{
  const run=createRGBRun();
  assert.equal(run.outputPort(),null);
  const {result}=runToEnd(run);
  const item=result.items[0];
  const e=pixelEvidence(result,item);
  const expectations=oracle.expected_results;
  assert.deepEqual(e.inRGB,oracle.example_data.rgb_pixel);
  assert.equal(e.dest[0],expectations.flipped_col);
  assert.deepEqual(e.augRGB,expectations.augmented_rgb);
  assert.deepEqual(e.beforeLight,e.inRGB);
  assert.deepEqual(e.normalizedProbe,expectations.pixel_no_augmentation);
  assert.deepEqual(item.resize.resized,expectations.resized_wh);
  assert.deepEqual(item.resize.pad,expectations.pad_ltrb);
  assert.deepEqual(item.tensor.shape,expectations.chw);
  const {batch}=run.outputPort();
  assert.deepEqual(batch.X.shape,[1,...expectations.chw]);
  assert.deepEqual(batch.X.values,item.tensor.values);
  assert.equal(batch.targets,null);
  assert.notDeepEqual(e.trace.rgb,e.augRGB);
  assert.equal(e.trace.terms.length,25);
  near(e.trace.terms.reduce((sum,{weight})=>sum+weight,0),1);
  for (let c=0;c<3;c++) {
    near(e.trace.sum[c],e.trace.terms.reduce((sum,{rgb,weight})=>sum+rgb[c]*weight,0));
    near(e.normalized[c],(e.trace.rgb[c]/255-result.stats.mean[c])/result.stats.std[c]);
  }
  assert.deepEqual(e.tapOrigin(e.trace.terms[0].xy),[159-e.trace.terms[0].xy[0],e.trace.terms[0].xy[1]]);
});

test('EXIF 1–8 actual source-to-output coordinates, shape and immutable RGB copies',()=>{
  const image=gray(3,2,[1,2,3,4,5,6]);
  const oracle=[
    [1,2,3,4,5,6],[3,2,1,6,5,4],[6,5,4,3,2,1],[4,5,6,1,2,3],
    [1,4,2,5,3,6],[4,1,5,2,6,3],[6,3,5,2,4,1],[3,6,2,5,1,4],
  ];
  for (const [i,expected] of oracle.entries()) {
    const oriented=orientRGB(image,i+1);
    assert.deepEqual(oriented.shape,i<4?[2,3,3]:[3,2,3]);
    assert.deepEqual(Array.from(oriented.bytes()).filter((_,j)=>j%3===0),expected);
    for (let y=0;y<oriented.height;y++) for (let x=0;x<oriented.width;x++) {
      assert.deepEqual(oriented.pixel(x,y),image.pixel(...rawAddress(3,2,i+1,x,y)));
    }
  }
  const copy=image.bytes();
  copy.fill(0);
  assert.equal(image.pixel(0,0)[0],1);
  assert.throws(()=>orientRGB(image,0),/EXIF/);
  assert.throws(()=>image.pixel(-1,0),/dışında/);
});

test('Triangle antialias independent rational weights, half-up, min-1 and right/bottom remainder',()=>{
  const taps=axisWeights(4,2);
  assert.deepEqual(taps.map(axis=>axis.map(({index})=>index)),[[0,1,2],[1,2,3]]);
  for (const [i,expected] of [[3/7,3/7,1/7],[1/7,3/7,3/7]].entries()) {
    taps[i].forEach(({weight},j)=>near(weight,expected[j]));
  }
  const resized=resizeRGB(gray(4,1,[0,7,14,35]),rec(2));
  assert.deepEqual(resized.resized,[2,1]);
  assert.deepEqual(resized.pad,[0,0,0,1]);
  assert.deepEqual(resized.image.pixel(0,0),[5,5,5]);
  assert.deepEqual(resized.image.pixel(1,0),[22,22,22]);
  assert.deepEqual(resized.pixelTrace(1,1).terms,[]);
  assert.deepEqual(resized.image.pixel(1,1),[128,128,128]);
  assert.deepEqual(resizeRGB(gray(1,4,[0,1,2,3]),rec(2)).pad,[0,0,1,0]);
  assert.deepEqual(resizeRGB(gray(180,1,Array(180).fill(1)),rec(2)).resized,[2,1]);
  const tie=resizeRGB(gray(2,1,[0,1]),rec(1));
  assert.deepEqual(tie.image.pixel(0,0),[1,1,1]);
  const stretch=resizeRGB(gray(4,2,[10,20,30,40,40,30,20,10]),rec(4,'stretch'));
  const center=resizeRGB(gray(4,2,[10,20,30,40,40,30,20,10]),rec(4,'center'));
  assert.deepEqual(stretch.resized,[4,4]);
  assert.deepEqual(center.resized,[8,4]);
  assert.deepEqual(center.trim,[2,0,2,0]);
  assert.notDeepEqual(stretch.image.bytes(),center.image.bytes());
});

test('Population train-fit, constant-channel epsilon, recipe mismatch and batch rejection',()=>{
  const stats=statsFitter('unit-rgb');
  const base=rgbFrame(2,1,Uint8Array.of(0,55,255,255,55,0));
  stats.add(base,'train-1');
  assert.deepEqual(stats.result().std,[.5,0,.5]);
  assert.deepEqual(stats.result().mean,[.5,55/255,.5]);
  assert.throws(()=>stats.add(base,'train-1'),/tekrarlanıyor/);
  const one=chwTensor(base,stats.result(),rec(2));
  assert.deepEqual(one.values,[-1,1,0,0,1,-1]);
  assert.throws(()=>chwTensor(base,stats.result(),{...rec(2),id:'different'}),/aynı reçeteden/);
  const two=chwTensor(rgbFrame(2,1,Uint8Array.of(0,56,0,255,55,255)),stats.result(),rec(2));
  near(two.values[2],(1/255)/1e-6,1e-8);
  const batch=stackTensors([{id:'B',tensor:one,truth:2},{id:'A',tensor:two,truth:1}],{targets:true});
  assert.deepEqual(batch.X.shape,[2,3,1,2]);
  assert.deepEqual(batch.X.values,[...one.values,...two.values]);
  assert.deepEqual(batch.sample_refs.map(row=>row.sample_id),['B','A']);
  assert.deepEqual(batch.targets,[2,1]);
  assert.throws(()=>stackTensors([{id:'A',tensor:one},{id:'B',tensor:{...two,shape:[3,2,1]}}]),/CHW/);
});

test('Per-sample seeded augment, eval bypass and verified crop bounds',()=>{
  const source=gray(4,2,[0,50,70,100,40,75,125,250]);
  const args={sampleId:'actual-id',split:'train',truth:2,policy:'seeded',seed:5,epoch:1,probability:1,range:[1.1,1.1]};
  const first=augmentation(source,args);
  const second=augmentation(source,args);
  assert.deepEqual(first.image.bytes(),second.image.bytes());
  assert.deepEqual(first.trace.draws,second.trace.draws);
  assert.equal(first.rngDraws,2);
  assert.equal(first.trace.parent_id,'actual-id');
  assert.equal(first.trace.truth,2);
  assert.deepEqual(first.image.pixel(0,1),[255,255,255]);
  assert.notDeepEqual(first.trace.draws,augmentation(source,{...args,epoch:2}).trace.draws);
  for (const split of ['val','test']) {
    const evalResult=augmentation(source,{...args,split,crop:[0,0,1,1]});
    assert.equal(evalResult.image,source);
    assert.equal(evalResult.trace,null);
    assert.equal(evalResult.rngDraws,0);
  }
  const valid=augmentation(source,{...args,crop:[1,0,4,2],subject:[1,1,3,2]});
  assert.deepEqual(valid.cropped.pixel(0,0),[50,50,50]);
  assert.deepEqual(valid.trace.address(0,0),[3,0]);
  assert.throws(()=>augmentation(source,{...args,crop:[1,0,4,2],subject:[0,1,3,2]}),/Kadraj|kadraj/);
});

test('RGB snapshot release, read-only history/selection, blocked crop, reset and parameter branch',()=>{
  const run=createRGBRun();
  const ready=run.frame().snapshot.snapshot_id;
  assert.equal(run.step(ready),true);
  assert.equal(run.step(ready),false);
  assert.equal(run.select({surface:'output',x:0,y:0}),false);
  const first=runToEnd(run);
  const fingerprint=JSON.stringify(run.outputPort());
  assert.equal(run.select({surface:'output',x:0,y:0}),true);
  assert.equal(run.select({surface:'source',x:-1,y:0}),false);
  assert.equal(run.seek(1),true);
  assert.equal(JSON.stringify(run.outputPort()),fingerprint);
  run.configure({...rgbDefaults,crop:'unsafe'});
  assert.match(run.frame().error,/kadraj/);
  assert.equal(run.outputPort(),null);
  run.configure({...rgbDefaults,policy:'seeded',probability:0,lo:.9,hi:.9});
  assert.equal(run.frame().result.items[0].augment.trace.flip,false);
  assert.equal(run.frame().result.items[0].augment.trace.brightness,.9);
  assert.notDeepEqual(runToEnd(run).result.batch.X.values,first.result.batch.X.values);
  run.reset();
  assert.equal(run.frame().snapshot.event_id,'E15');
  assert.equal(run.outputPort(),null);
});

test('O04 authorized train-only fit, val identity, ordered batch and stale revision isolation',async ()=>{
  const train=[{sample_id:'t1',truth:0},{sample_id:'t2',truth:1}];
  const val=[{sample_id:'v1',truth:2}];
  const makePort=split_version=>({op_id:'O04',split:{dataset_version:'fixture-file-qa',split_version,disjoint_verified:true,
    source_snapshot_id:'test-source/1',members:{train,val,test:[]},val_purposes:{selection:val,calibration:[]}}});
  let port=makePort('s1');
  const resolved=[];
  const run=createRGBRun(()=>port,async (_split,ref)=>{
    resolved.push(ref.sample_id);
    return {image:gray(2,2,Array(4).fill({t1:0,t2:255,v1:190}[ref.sample_id])),sourceId:ref.sample_id,orientation:1,rawSize:[2,2]};
  });
  const request={...rgbDefaults,source:'local',policy:'seeded'};
  const loading=run.configure({...request,purpose:'selection'});
  assert.equal(run.frame().snapshot.type,'loading');
  assert.equal(run.step(),false);
  await loading;
  const f=runToEnd(run);
  assert.deepEqual(resolved,['t1','t2','v1']);
  assert.deepEqual(f.result.stats.sample_ids,['t1','t2']);
  assert.equal(f.result.stats.count,2*64*64);
  near(f.result.stats.mean[0],.5);
  near(f.result.stats.std[0],.5);
  assert.equal(f.result.items[0].augment.trace,null);
  assert.deepEqual(run.outputPort().batch.targets,[2]);
  port=makePort('s2');
  assert.equal(run.outputPort(),null);
  assert.equal(run.frame().stale,true);
  await run.configure({...request,count:2});
  assert.deepEqual(runToEnd(run).result.batch.sample_refs.map(row=>row.sample_id),['t1','t2']);
  assert.deepEqual(run.outputPort().batch.targets,[0,1]);
  const previous=resolved.length;
  await run.configure({...request,purpose:'test'});
  assert.match(run.frame().error,/kilitli/);
  assert.equal(resolved.length,previous);
  await run.configure({...request,start:'v1'});
  assert.match(run.frame().error,/izinli/);
  port=null;
  await run.configure(request);
  assert.match(run.frame().error,/O04/);
});

test('Malformed image header and byte mismatch fail before browser decode',async()=>{
  const file=new Blob([Uint8Array.of(0,1,2,3)]);
  assert.throws(()=>headerFor(Uint8Array.of(0,1,2).buffer),/başlığı/);
  await assert.rejects(()=>decodeLocalRGB(file,{sample_id:'x',content_hash:'bad'}),/SHA-256/);
});
