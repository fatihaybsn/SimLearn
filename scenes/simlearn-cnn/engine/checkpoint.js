import { deepSnapshot } from './validation.js';
import { sequence } from './rng.js';
import { freezeDecisionPolicy } from './calibration.js';

const freeze=Object.freeze;
export const resumeFormat='simlearn.resume/v1';
export const inferenceFormat='simlearn.inference/v1';
export class CheckpointInputError extends Error {}
function ensure(ok,message){if(!ok)throw new CheckpointInputError(message);}
const digestPattern=/^sha256:[a-f0-9]{64}$/;
const uint=value=>Number.isInteger(value)&&value>=0&&value<=0xffffffff;
const nonempty=value=>typeof value==='string'&&value.length>0;

export function canonicalJSON(value){
  if(value===null||typeof value==='boolean'||typeof value==='string')return JSON.stringify(value);
  if(typeof value==='number'){
    ensure(Number.isFinite(value),'Checkpoint sonlu olmayan değer içeriyor.');
    return Object.is(value,-0)?'-0':JSON.stringify(value);
  }
  if(Array.isArray(value))return '['+value.map(canonicalJSON).join(',')+']';
  ensure(value&&Object.getPrototypeOf(value)===Object.prototype,'Checkpoint değeri düz JSON olmalı.');
  return '{'+Object.keys(value).sort().map(name=>JSON.stringify(name)+':'+canonicalJSON(value[name])).join(',')+'}';
}

export async function fingerprint(value){
  const bytes=new TextEncoder().encode(canonicalJSON(value));
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return 'sha256:'+Array.from(hash,byte=>byte.toString(16).padStart(2,'0')).join('');
}

function common(contract){
  ensure(contract&&['dataset','split','recipe','architecture','environment','metricProtocol'].every(key=>nonempty(contract[key]))&&
    Array.isArray(contract.classOrder)&&contract.classOrder.join()==='0,1,2','Dataset/split/reçete/ortam veya sınıf sırası eksik.');
}

export function restoredSequence(record){
  ensure(record?.algorithm==='mulberry32-v1'&&uint(record.seed)&&uint(record.state)&&nonempty(record.domain)&&
    Number.isSafeInteger(record.count)&&record.count>=0,'RNG sürümü veya imleci geçersiz.');
  const initial=sequence(record.seed,record.domain).record().state;
  const at=(initial+Math.imul(record.count,0x6d2b79f5))>>>0;
  ensure(at===record.state,'RNG durumu seed ve imleçle uyuşmuyor.');
  const rng=sequence(record.seed,record.domain,{state:record.state,count:record.count});
  return rng;
}

function weightsAndBN(theta,bn){
  ensure(nonempty(theta?.version)&&Array.isArray(theta.parameters)&&theta.parameters.length>0&&theta.parameters.every(row=>
    nonempty(row?.layer)&&nonempty(row.id)&&Array.isArray(row.shape)&&row.shape.every(n=>Number.isSafeInteger(n)&&n>0)&&
    Array.isArray(row.values)&&row.values.length===row.shape.reduce((size,n)=>size*n,1)&&row.values.every(Number.isFinite)),
  'Checkpoint θ şekli veya ağırlık sürümü geçersiz.');
  ensure(bn&&typeof bn==='object'&&!Array.isArray(bn)&&Object.values(bn).every(row=>nonempty(row?.version)&&Number.isSafeInteger(row.count)&&row.count>=0&&
    Array.isArray(row.mean)&&row.mean.length>0&&row.mean.every(Number.isFinite)&&Array.isArray(row.variance)&&row.variance.length===row.mean.length&&
    row.variance.every(value=>Number.isFinite(value)&&value>=0)),'Checkpoint BN tamponu geçersiz.');
}

function validateResume(payload){
  ensure(payload?.boundary==='epoch_end'&&Number.isSafeInteger(payload.epoch)&&payload.epoch>=0&&
    Number.isSafeInteger(payload.globalStep)&&payload.globalStep>=0&&payload.optimizer?.step===payload.globalStep&&
    payload.sampler?.epoch===payload.epoch&&payload.sampler.nextPosition===0,'Resume yalnız epoch sınırı ve uyumlu step/sampler ile açılır.');
  common(payload.contract);
  weightsAndBN(payload.theta,payload.bn);
  ensure(payload.optimizer.moments&&Array.isArray(payload.optimizer.consumed)&&nonempty(payload.optimizerConfig?.method)&&
    Number.isFinite(payload.optimizerConfig.lr)&&payload.optimizerConfig.lr>=0&&payload.scheduler&&
    Number.isSafeInteger(payload.selection?.bestEpoch)&&Number.isFinite(payload.selection.bestScore)&&
    Number.isSafeInteger(payload.selection.badEpochs)&&payload.selection.badEpochs>=0&&payload.selection.testLock===true&&
    Object.hasOwn(payload,'scaler')&&Array.isArray(payload.sampler.refs)&&payload.sampler.refs.every(nonempty),
  'Optimizer, scheduler, sampler veya early-stop durumu eksik.');
  ensure(payload.rng&&['sampleOrder','augmentation','dropout','init'].every(key=>payload.rng[key]),'Ayrı RNG akışları eksik.');
  const rng=Object.values(payload.rng);
  ensure(new Set(rng.map(row=>row.domain)).size===rng.length,'RNG akış adları ayrı olmalı.');
  rng.forEach(restoredSequence);
  Object.entries(payload.optimizer.moments).forEach(([key,row])=>{
    const param=payload.theta.parameters.find(item=>item.layer+'/'+item.id===key);
    const count=param?.values.length;
    ensure(param&&Number.isSafeInteger(row?.step)&&row.step>=0&&row.step<=payload.globalStep&&
      Array.isArray(row.m)&&Array.isArray(row.v)&&row.m.length===count&&row.v.length===count&&
      row.m.every(Number.isFinite)&&row.v.every(v=>Number.isFinite(v)&&v>=0),
    'Checkpoint optimizer anları uyumsuz.');
  });
}

async function envelope(format,payload){
  const body=deepSnapshot(payload);
  return freeze({format,payload:body,fingerprint:await fingerprint({format,payload:body})});
}

export async function saveCheckpoint(payload){
  validateResume(payload);
  return envelope(resumeFormat,payload);
}

export function serializeBundle(item){
  return canonicalJSON(item);
}

export async function verifyEnvelope(input,format){
  let item;
  try{item=typeof input==='string'?JSON.parse(input):input;}catch{throw new CheckpointInputError('Checkpoint JSON kesilmiş veya geçersiz.');}
  ensure(item?.format===format&&Object.keys(item).length===3&&Object.hasOwn(item,'payload')&&
    digestPattern.test(item.fingerprint??''),'Checkpoint şeması veya fingerprint geçersiz.');
  const {fingerprint:digest}=item,body=JSON.parse(canonicalJSON({format:item.format,payload:item.payload}));
  const expected=await fingerprint(body);
  ensure(expected===digest,'Checkpoint SHA-256 değeri uyuşmuyor.');
  return deepSnapshot({...body,fingerprint:digest});
}

export async function restoreCheckpoint(input,contract){
  const item=await verifyEnvelope(input,resumeFormat);
  validateResume(item.payload);
  ensure(canonicalJSON(item.payload.contract)===canonicalJSON(contract),'Dataset, split, reçete veya ortam uyumsuz.');
  return item;
}

export async function createInferenceBundle({theta,bn,contract,policy,policyDraft,provenance,reference}){
  common(contract);weightsAndBN(theta,bn);
  ensure((policy||policyDraft)&&['analytic','protocol_fixture','live'].includes(provenance)&&nonempty(reference),'Inference politika ve köken bilgisi eksik.');
  const resolved=policyDraft?freezeDecisionPolicy(policyDraft,{weightsVersion:theta.version,
    splitVersion:contract.split,recipeId:contract.recipe}):policy;
  const model=freeze({version:theta.version,parameters:theta.parameters});
  return envelope(inferenceFormat,{theta:model,bn,contract,policy:resolved,provenance,reference,testLock:true});
}
