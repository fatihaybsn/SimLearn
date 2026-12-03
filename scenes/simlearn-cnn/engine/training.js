import { smoothedTarget } from './cross-entropy.js';
import { commitUpdate, proposeUpdate } from './optimizer.js';
import { sequence } from './rng.js';
import { replacementSample } from './imbalance.js';

const freeze=Object.freeze;
const integer=(value,min=1)=>Number.isSafeInteger(value)&&value>=min;
const product=shape=>shape.reduce((a,b)=>a*b,1);
export class TrainingInputError extends Error {}
function ensure(ok,message) {
  if(!ok) throw new TrainingInputError(message);
}

export function makeEpochPlan(port,{seed,epoch=1,batchSize,accumulation=1,dropLast=false,stop=false,sampler=null}={}) {
  if(stop) return null;
  const split=port?.split,members=split?.members?.train;
  ensure(port?.op_id==='O04'&&split.disjoint_verified&&members?.length,'O15 · Sızıntı denetiminden geçmiş train manifesti gerekli.');
  ensure(integer(seed,0)&&seed<=0xffffffff&&integer(epoch)&&integer(batchSize)&&integer(accumulation)&&typeof dropLast==='boolean',
    'Epoch seed, batch veya biriktirme ayarı geçersiz.');
  const refs=members.map(row=>{
    ensure(typeof row.sample_id==='string'&&row.sample_id&&['accepted'].includes(row.quality)&&[0,1,2].includes(row.truth),
      'Train örnek kimliği veya yetkili etiketi eksik.');
    return freeze({sample_id:row.sample_id,group_id:row.group_id,truth:row.truth});
  }).sort((a,b)=>a.sample_id<b.sample_id?-1:a.sample_id>b.sample_id?1:0);
  ensure(new Set(refs.map(row=>row.sample_id)).size===refs.length,'Train planında yinelenen örnek.');
  const rng=sequence(seed,'epoch/'+epoch);
  let rows=refs,sampleTrace=null;
  if(sampler){
    ensure(sampler.id==='batch.sampler_config'&&sampler.splitVersion===split.split_version&&sampler.replacement,
      'L057 · O21 sampler sürümü aynı O04 train split’e ait olmalı.');
    sampleTrace=replacementSample(refs,{draws:sampler.draws,seed:sampler.seed,epoch,domain:'O21'});
    rows=sampleTrace.ordered;
  }else{
    for(let i=refs.length-1;i>0;i--){
      const j=Math.floor(rng.next()*(i+1));
      [refs[i],refs[j]]=[refs[j],refs[i]];
    }
  }
  const batches=[];
  for(let start=0;start<rows.length;start+=batchSize){
    const batchRows=freeze(rows.slice(start,start+batchSize));
    if(batchRows.length===batchSize||!dropLast) batches.push(freeze({index:batches.length,rows:batchRows}));
  }
  ensure(batches.length>0,'Drop-last sonrasında çalıştırılacak train batch kalmadı.');
  const id=[split.split_version,epoch,seed,batchSize,accumulation,Number(dropLast),...(sampler?[sampler.snapshot_id]:[])].join('/');
  const windows=[];
  for(let start=0;start<batches.length;start+=accumulation){
    const micros=freeze(batches.slice(start,start+accumulation).map(row=>row.index));
    windows.push(freeze({id:id+'/window/'+windows.length,index:windows.length,micros}));
  }
  return freeze({id,splitVersion:split.split_version,epoch,seed,batchSize,accumulation,dropLast,count:rows.length,
    omitted:rows.length-batches.reduce((sum,row)=>sum+row.rows.length,0),
    batches:freeze(batches),windows:freeze(windows),rng:sampleTrace?.rng??rng.record(),samplerSnapshot:sampler?.snapshot_id??null});
}

export function verifyResume(plan,resume) {
  ensure(resume?.plan_id===plan.id&&integer(resume.cursor,0)&&resume.cursor<=plan.windows.length,
    'Resume planı veya pencere imleci uyuşmuyor.');
  return resume.cursor;
}

export function regularizeHead(input,{mode='train',probability=0,seed=0,domain='dropout',mask=null,targets=null,smoothing=0}={}) {
  const [N,C]=input?.shape??[];
  ensure(Array.isArray(input?.shape)&&input.shape.length===2&&integer(N)&&integer(C)&&input.values?.length===N*C&&
    Array.from(input.values).every(Number.isFinite),'O18 · GAP NC şekli geçersiz.');
  ensure(['train','eval'].includes(mode)&&Number.isFinite(probability)&&probability>=0&&probability<1&&
    Number.isFinite(smoothing)&&smoothing>=0&&smoothing<=1&&integer(seed,0)&&seed<=0xffffffff,'Dropout, seed veya smoothing geçersiz.');
  ensure(targets==null||targets.length===N&&Array.from(targets).every(value=>[0,1,2].includes(value)),'O18 hedefler N ile hizalanmalı.');
  const shape=freeze([...input.shape]),train=mode==='train';
  const enabled=train&&probability>0;
  const rng=enabled&&mask==null?sequence(seed,domain):null;
  if(enabled&&mask!=null) ensure(mask.length===N*C&&Array.from(mask).every(value=>value===0||value===1),'Dropout maskesi NC şekliyle eşleşmeli.');
  const keep=freeze(Array.from(input.values,(_,i)=>enabled?(rng?Number(rng.next()>=probability):mask[i]):1));
  const scale=enabled?1/(1-probability):1;
  const values=freeze(Array.from(input.values,(x,i)=>keep[i]?x*scale:0));
  ensure(values.every(Number.isFinite),'Dropout Float64 sınırını aştı.');
  const smoothed=train&&smoothing>0;
  const labels=targets==null?null:freeze({kind:smoothed?'soft':'hard',
    values:freeze(Array.from(targets,id=>smoothed?smoothedTarget(id,3,smoothing):id))});
  return freeze({headInput:freeze({shape,values}),targets:labels,
    dropout:freeze({shape,mode,mask:keep,scale,rng:rng?.record()??null,fixed:enabled&&mask!=null})});
}

export function mergeLossStats(records) {
  ensure(records.length>0,'Mikro kayıp kaydı bekleniyor.');
  const sums=records.reduce(({numerator,denominator},row)=>{
    ensure(Number.isFinite(row.numerator)&&row.numerator>=0&&Number.isFinite(row.denominator)&&row.denominator>0,'Mikro kayıp payı/payda geçersiz.');
    return {numerator:numerator+row.numerator,denominator:denominator+row.denominator};
  },{numerator:0,denominator:0});
  ensure(Number.isFinite(sums.numerator)&&Number.isFinite(sums.denominator),'Epoch kayıp toplamı Float64 sınırını aştı.');
  return freeze({...sums,mean:sums.numerator/sums.denominator});
}

export function trainingState(theta,{plan,bn={},cursor=0,globalStep=theta.step}={}) {
  ensure(plan?.windows?.length&&integer(cursor,0)&&cursor<=plan.windows.length&&integer(globalStep,0)&&
    theta?.step===globalStep,'Epoch planı, optimizer ve global step uyuşmuyor.');
  return freeze({theta,plan,bn:freeze({...bn}),cursor,globalStep,epochOnline:freeze({numerator:0,denominator:0}),
    committed:freeze([]),summary:null});
}

export function openWindow(state) {
  const window=state.plan.windows[state.cursor];
  ensure(window,'O29 · Epoch penceresi yok.');
  return freeze({base:state,window,micros:freeze([]),bn:state.bn});
}

export function appendMicro(transaction,micro) {
  const current=transaction.micros.length;
  ensure(micro?.weightVersion===transaction.base.theta.version&&micro.batchIndex===transaction.window.micros[current]&&
    typeof micro.id==='string'&&!transaction.micros.some(row=>row.id===micro.id),'Mikro batch sıra, sürüm veya tekrar hatası.');
  mergeLossStats([micro.loss]);
  const expected=transaction.base.theta.parameters;
  ensure(micro.gradients?.length===expected.length&&expected.every((p,i)=>{
    const row=micro.gradients[i],tensor=row?.numerator;
    return row?.layer===p.layer&&row.id===p.id&&
      (row.frozen?tensor===null:tensor?.shape?.join()===p.shape.join()&&tensor.values.length===product(p.shape)&&
      Array.from(tensor.values).every(Number.isFinite));
  }),'Biriktirme gradyan şekli veya freeze uyuşmuyor.');
  const first=transaction.micros[0]?.gradients;
  ensure(!first||micro.gradients.every((row,i)=>!!row.frozen===!!first[i].frozen),'Pencere içinde freeze değişemez.');
  const grad=freeze(micro.gradients.map(row=>freeze({...row,numerator:row.numerator?freeze({
    shape:freeze([...row.numerator.shape]),values:freeze(Array.from(row.numerator.values)),
  }):null})));
  const buffers={...transaction.bn};
  for(const [layer,buffer] of Object.entries(micro.bnPending??{})){
    const past=buffers[layer];
    ensure(past&&micro.bnBaseVersions?.[layer]===past.version&&buffer?.count===past.count+1&&buffer.version!==past.version&&buffer.mean?.length===past.mean.length&&
      buffer.variance?.length===past.variance.length&&[...buffer.mean,...buffer.variance].every(Number.isFinite)&&
      buffer.variance.every(value=>value>=0),'BN adayı aynı pencerenin önceki buffer sürümünü izlemeli.');
    buffers[layer]=freeze({...buffer,mean:freeze([...buffer.mean]),variance:freeze([...buffer.variance])});
  }
  const row=freeze({id:micro.id,loss:freeze({...micro.loss}),gradients:grad});
  return freeze({...transaction,micros:freeze([...transaction.micros,row]),bn:freeze(buffers)});
}

export function prepareCommit(transaction,recipe,version) {
  ensure(transaction.micros.length===transaction.window.micros.length,'Yarım pencere optimizer adımı sayılmaz.');
  const loss=mergeLossStats(transaction.micros.map(row=>row.loss));
  const gradients=freeze(transaction.micros[0].gradients.map((row,index)=>{
    if(row.frozen) return freeze({layer:row.layer,id:row.id,frozen:true,update:null});
    const update=freeze({shape:row.numerator.shape,values:freeze(row.numerator.values.map((_,i)=>
      transaction.micros.reduce((total,micro)=>total+micro.gradients[index].numerator.values[i],0)/loss.denominator))});
    return freeze({layer:row.layer,id:row.id,update});
  }));
  const gradient=freeze({id:'bwd.grads',snapshot_id:transaction.window.id,weight_version:transaction.base.theta.version,gradients});
  const candidate=proposeUpdate(transaction.base.theta,gradient,recipe,version);
  return freeze({transaction,loss,candidate});
}

export function commitWindow(state,prepared) {
  const {transaction,loss,candidate}=prepared;
  const id=transaction.window.id;
  ensure(transaction.base===state&&!state.committed.includes(id),'O29 · Eski veya yinelenen pencere commit’i.');
  const theta=commitUpdate(state.theta,candidate);
  const cursor=state.cursor+1,online=state.epochOnline.denominator>0?mergeLossStats([state.epochOnline,loss]):loss;
  const summary=cursor===state.plan.windows.length?freeze({...online,epoch:state.plan.epoch,weightVersion:theta.version,origin:'online'}):null;
  return freeze({...state,theta,bn:transaction.bn,cursor,globalStep:state.globalStep+1,epochOnline:online,
    committed:freeze([...state.committed,id]),summary});
}
