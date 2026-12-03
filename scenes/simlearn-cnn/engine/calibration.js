import { softmaxLogits } from './cross-entropy.js';

const freeze=Object.freeze;
const MIN_T=.05,MAX_T=20,STOP=1e-8,LIMIT=80;
const phi=(Math.sqrt(5)-1)/2;
export const DEFAULT_BINS=freeze([0,.2,.4,.6,.8,1]);
export class CalibrationInputError extends Error {}
function requireValue(ok,message){if(!ok)throw new CalibrationInputError(message);}
const probability=n=>Number.isFinite(n)&&n>=0&&n<=1;

export function decisionPolicy(temperature=1,rejectThreshold=null){
  requireValue(Number.isFinite(temperature)&&temperature>0&&
    (rejectThreshold===null||probability(rejectThreshold)),'O25 · T > 0 ve τ ∈ [0,1] veya kapalı olmalı.');
  return freeze({temperature,rejectThreshold});
}

export function calibratedLogits(logits,temperature=1){
  decisionPolicy(temperature);
  requireValue(logits?.length===3&&Array.from(logits).every(Number.isFinite),'O25 · Üç sonlu logit gerekli.');
  const max=Math.max(...logits);
  const n=softmaxLogits(Array.from(logits,z=>(z-max)/temperature));
  return freeze({temperature,logits:freeze(Array.from(logits)),shifted:n.shifted,exponential:n.exponential,
    sum:n.sum,logProb:n.logProb,p:n.probabilities,y_pred:n.prediction,confidence:n.probabilities[n.prediction]});
}

function validationRows(port){
  requireValue(port?.op_id==='O30'&&port?.id==='selection.calibration_rows'&&port.connection==='L053'&&port.state==='Q05'&&
    port.testLock===true&&port.rows?.length>0&&typeof port.splitVersion==='string'&&port.splitVersion.length>0&&
    typeof port.recipeId==='string'&&port.recipeId.length>0&&typeof port.weightsVersion==='string'&&port.weightsVersion.length>0,
  'O25 · Test kilitliyken yayımlanan O30 / L053 val kalibrasyon portu gerekli.');
  const unique=new Set();
  port.rows.forEach(row=>{
    requireValue(row?.purpose==='calibration'&&row.provenance==='eval_no_grad'&&row.split_version===port.splitVersion&&
      row.weights_version===port.weightsVersion&&typeof row.sample_id==='string'&&row.sample_id.length>0&&!unique.has(row.sample_id)&&
      typeof row.group_id==='string'&&row.group_id.length>0&&[0,1,2].includes(row.y_true),
    'O25 · Kalibrasyon satırı seçim/test kaynağına ait, eksik veya uyumsuz.');
    unique.add(row.sample_id);
  });
  return port.rows;
}

function nll(rows,temperature){
  return rows.reduce((sum,row)=>sum-calibratedLogits(row.logits,temperature).logProb[row.y_true],0)/rows.length;
}

export function fitTemperature(port){
  const rows=validationRows(port);
  let low=Math.log(MIN_T),high=Math.log(MAX_T),x1=high-phi*(high-low),x2=low+phi*(high-low);
  let n1=nll(rows,Math.exp(x1)),n2=nll(rows,Math.exp(x2));
  const trace=[];
  while(trace.length<LIMIT&&high-low>STOP){
    trace.push(freeze({low,high,x1,x2,n1,n2}));
    if(n1<=n2){
      high=x2;x2=x1;n2=n1;x1=high-phi*(high-low);n1=nll(rows,Math.exp(x1));
    }else{
      low=x1;x1=x2;n1=n2;x2=low+phi*(high-low);n2=nll(rows,Math.exp(x2));
    }
  }
  const baseline=nll(rows,1);
  const candidates=[{temperature:1,nll:baseline},...[
    MIN_T,MAX_T,Math.exp(x1),Math.exp(x2),Math.exp((low+high)/2),
  ].map(temperature=>({temperature,nll:nll(rows,temperature)}))];
  const best=candidates.reduce((a,b)=>b.nll<a.nll?b:a);
  return freeze({...best,baseline,logInterval:freeze([low,high]),trace:freeze(trace),method:'m25-golden-log-v1'});
}

function validateBins(binEdges){
  requireValue(Array.isArray(binEdges)&&binEdges.length>=2&&binEdges[0]===0&&binEdges.at(-1)===1&&
    binEdges.every((edge,i)=>probability(edge)&&(i===0||edge>binEdges[i-1])),
  'O25 · Kova sınırları sıralı, 0 ile 1 arasında olmalı.');
}

export function calibrationReport(rows,binEdges=DEFAULT_BINS,rejectThreshold=null){
  decisionPolicy(1,rejectThreshold);
  validateBins(binEdges);
  requireValue(Array.isArray(rows)&&rows.length>0,'O25 · Güven ve doğruluk kayıtları gerekli.');
  const N=rows.length;
  const bins=binEdges.slice(0,-1).map((lo,i)=>({lo,hi:binEdges[i+1],rows:[]}));
  let accepted=0,correct=0,acceptedCorrect=0,nllTotal=0,brier=0,scored=0;
  const ids=new Set();
  const observed=rows.map(row=>{
    requireValue(typeof row?.sample_id==='string'&&row.sample_id.length>0&&!ids.has(row.sample_id)&&
      probability(row.confidence)&&typeof row.correct==='boolean','O25 · Güven, doğruluk veya örnek kimliği geçersiz.');
    ids.add(row.sample_id);
    const {confidence}=row;
    const accept=rejectThreshold===null||confidence>=rejectThreshold;
    correct+=Number(row.correct);
    accepted+=Number(accept);
    acceptedCorrect+=Number(accept&&row.correct);
    if(row.p){
      requireValue([0,1,2].includes(row.y_true)&&row.p.length===3&&row.p.every(probability)&&
        Math.abs(row.p.reduce((sum,v)=>sum+v,0)-1)<=1e-9&&confidence===Math.max(...row.p),
      'O25 · Olasılık, güven veya gerçek sınıf uyumsuz.');
      nllTotal-=row.logProb?.[row.y_true]??Math.log(row.p[row.y_true]);
      brier+=row.p.reduce((sum,value,k)=>sum+(value-Number(k===row.y_true))**2,0);
      scored++;
    }
    const index=bins.findIndex(({hi},i)=>confidence<hi||i===bins.length-1);
    const item=freeze({...row,accepted:accept,bin:index});
    bins[index].rows.push(item);
    return item;
  });
  const results=bins.map(({lo,hi,rows:items},index)=>{
    const count=items.length;
    const confidence=count?items.reduce((sum,row)=>sum+row.confidence,0)/count:null;
    const accuracy=count?items.reduce((sum,row)=>sum+Number(row.correct),0)/count:null;
    return freeze({lo,hi,closedHi:index===bins.length-1,count,weight:count/N,confidence,accuracy,
      contribution:count?count/N*Math.abs(accuracy-confidence):0,rows:freeze(items)});
  });
  return freeze({N,correct,accuracy:correct/N,accepted,acceptedCorrect,rejectThreshold,coverage:accepted/N,
    selectiveAccuracy:accepted?acceptedCorrect/accepted:null,nll:scored===N?nllTotal/N:null,brier:scored===N?brier/N:null,
    ece:results.reduce((sum,bucket)=>sum+bucket.contribution,0),bins:freeze(results),rows:freeze(observed)});
}

export function calibratedRows(rows,temperature){
  return rows.map(row=>{
    const score=calibratedLogits(row.logits,temperature);
    return freeze({...row,...score,correct:score.y_pred===row.y_true});
  });
}

export function validationPolicyDraft(port,{fit=true,temperature=1,rejectThreshold=null,binEdges=DEFAULT_BINS}={}){
  const rows=validationRows(port);
  const search=fit?fitTemperature(port):null;
  const policy=decisionPolicy(search?.temperature??temperature,rejectThreshold);
  requireValue(policy.temperature>=MIN_T&&policy.temperature<=MAX_T,'O25 · TEMPERATURE aralığı [.05,20].');
  const before=calibrationReport(calibratedRows(rows,1),binEdges);
  const after=calibrationReport(calibratedRows(rows,policy.temperature),binEdges,policy.rejectThreshold);
  const draft=freeze({id:'eval.policy',connection:'L059',status:'draft',policy,weightsVersion:port.weightsVersion,
    splitVersion:port.splitVersion,recipeId:port.recipeId,calibrationSnapshot:port.snapshot_id,
    provenance:'val_calibration',binEdges:freeze([...binEdges])});
  return freeze({draft,before,after,search,binEdges:draft.binEdges});
}

export function freezeDecisionPolicy(draft,{weightsVersion,splitVersion,recipeId}){
  if(draft==null)return decisionPolicy();
  requireValue(draft.id==='eval.policy'&&draft.connection==='L059'&&draft.status==='draft'&&
    draft.provenance==='val_calibration'&&draft.weightsVersion===weightsVersion&&draft.splitVersion===splitVersion&&
    draft.recipeId===recipeId&&typeof draft.calibrationSnapshot==='string'&&draft.calibrationSnapshot.length>0,
  'O26 · L059 politika taslağı farklı ağırlık, split veya reçeteye ait.');
  const {temperature,rejectThreshold}=draft.policy;
  requireValue(temperature>=MIN_T&&temperature<=MAX_T,'O26 · TEMPERATURE aralığı [.05,20].');
  validateBins(draft.binEdges);
  return freeze({...decisionPolicy(temperature,rejectThreshold),source:draft.calibrationSnapshot,
    binEdges:freeze([...draft.binEdges])});
}
