const freeze=Object.freeze;
export class LossInputError extends Error {}
function requireValue(ok,message) {
  if (!ok) throw new LossInputError(message);
}

function numericVector(values,size) {
  return (Array.isArray(values)||ArrayBuffer.isView(values))&&values.length===size&&Array.from(values).every(Number.isFinite);
}

export function softmaxLogits(logits) {
  requireValue(Number.isSafeInteger(logits?.length)&&logits.length>=2&&numericVector(logits,logits.length),
    'Ham logit vektörü sonlu olmalı.');
  const max=logits.reduce((best,value)=>Math.max(best,value),-Infinity);
  const shifted=freeze(Array.from(logits,value=>value-max));
  requireValue(shifted.every(Number.isFinite),'Logit farkı Float64 sınırını aştı.');
  const exponential=freeze(shifted.map(Math.exp));
  const sum=exponential.reduce((total,value)=>total+value,0);
  const logSum=Math.log(sum);
  const logProb=freeze(shifted.map(value=>value-logSum));
  const probabilities=freeze(exponential.map(value=>value/sum));
  const prediction=logits.indexOf(max);
  return freeze({logits:freeze(Array.from(logits)),max,shifted,exponential,sum,logSum,
    logsumexp:max+logSum,logProb,probabilities,prediction});
}

export function smoothedTarget(id,K,epsilon) {
  requireValue(Number.isInteger(K)&&K>=2&&Number.isInteger(id)&&id>=0&&id<K&&Number.isFinite(epsilon)&&epsilon>=0&&epsilon<=1,
    'Sınıf kimliği veya smoothing ε geçersiz.');
  return freeze(Array.from({length:K},(_,k)=>epsilon/K+(id===k?1-epsilon:0)));
}

export function reduceLosses(losses,{reduction='mean',hardTargets=null,weights=null}={}) {
  const N=losses?.length;
  requireValue(N>0&&numericVector(losses,N)&&Array.from(losses).every(v=>v>=0),'Unreduced loss değerleri sonlu ve negatif olmayan sayılar olmalı.');
  requireValue(['mean','weighted','sum','none'].includes(reduction),'Reduction geçersiz.');
  const weighted=reduction==='weighted';
  requireValue(weighted===(weights!=null),'Sınıf ağırlığı yalnız weighted hard mean ile kullanılabilir.');
  if (weighted) {
    requireValue(weights.length>=2&&numericVector(weights,weights.length)&&Array.from(weights).every(v=>v>=0)&&
      hardTargets?.length===N&&Array.from(hardTargets).every(k=>Number.isInteger(k)&&k>=0&&k<weights.length),
      'Ağırlıklı mean, geçerli hard hedef ve negatif olmayan sınıf ağırlıkları ister.');
  }
  const sampleWeights=freeze(Array.from(losses,(_,i)=>weighted?weights[hardTargets[i]]:1));
  const numerators=freeze(Array.from(losses,(value,i)=>value*sampleWeights[i]));
  const numerator=numerators.reduce((total,value)=>total+value,0);
  const denominator=weighted?sampleWeights.reduce((total,value)=>total+value,0):reduction==='mean'?N:1;
  requireValue(denominator>0&&Number.isFinite(numerator)&&Number.isFinite(denominator),'Reduction toplamı veya paydası geçersiz.');
  const scales=freeze(sampleWeights.map(weight=>weight/denominator));
  const value=reduction==='none'?freeze(Array.from(losses)):numerator/denominator;
  return freeze({reduction,numerator,denominator,sampleWeights,numerators,scales,value});
}

export function crossEntropy(input,{targets=null,weights=null,reduction=weights?'weighted':'mean',train=true}={}) {
  requireValue(input?.id==='fwd.logits','O14 ham fwd.logits bekler. Softmax çıktısı yeniden logit olarak kullanılamaz.');
  const [N,K]=input.shape??[];
  requireValue(Array.isArray(input.shape)&&input.shape.length===2&&Number.isSafeInteger(N)&&N>0&&Number.isSafeInteger(K)&&K>=2&&numericVector(input.values,N*K),
    'Logit şekli [N,K] ve değer sayısı uyuşmuyor.');
  const scores=Array.from({length:N},(_,i)=>softmaxLogits(input.values.slice(i*K,(i+1)*K)));
  if (targets==null) {
    requireValue(weights==null,'Etiketsiz karar sınıf ağırlığı kullanmaz.');
    return freeze({rows:freeze(scores),predictions:freeze(scores.map(row=>row.prediction)),total:null,dlogits:null});
  }
  const hard=targets.kind==='hard';
  requireValue((hard||targets.kind==='soft')&&targets.values?.length===N,'Hedef satır sayısı N ile eşleşmeli.');
  requireValue(hard||weights==null&&reduction!=='weighted','Sınıf ağırlıkları soft hedef veya smoothing ile birleştirilemez.');
  requireValue(weights==null||weights.length===K,'Sınıf ağırlığı K ile eşleşmeli.');
  const rows=freeze(scores.map((row,i)=>{
    const supplied=targets.values[i];
    if (!hard) {
      requireValue(numericVector(supplied,K)&&Array.from(supplied).every(value=>value>=0)&&
        Math.abs(supplied.reduce((sum,value)=>sum+value,0)-1)<=1e-12,'Soft hedef sonlu, negatif olmayan ve toplamı 1 olan K değer içermeli.');
    }
    const target=hard?smoothedTarget(supplied,K,0):freeze(Array.from(supplied));
    const terms=freeze(target.map((value,k)=>value===0?0:-value*row.logProb[k]));
    const loss=terms.reduce((sum,value)=>sum+value,0);
    return freeze({...row,target,hardTarget:hard?supplied:null,terms,loss});
  }));
  const total=reduceLosses(rows.map(row=>row.loss),{reduction,weights,hardTargets:hard?targets.values:null});
  const dlogits=train?freeze({shape:freeze([N,K]),values:freeze(rows.flatMap(({probabilities,target},i)=>
    probabilities.map((value,k)=>(value-target[k])*total.scales[i])))}):null;
  return freeze({rows,total,dlogits,predictions:freeze(rows.map(row=>row.prediction))});
}
