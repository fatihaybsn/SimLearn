import { forwardBackbone } from './backbone.js';
import { crossEntropy, softmaxLogits } from './cross-entropy.js';
import { classificationReport } from './metrics.js';

const freeze=Object.freeze;
export class ValidationInputError extends Error {}
function ensure(ok,message){if(!ok)throw new ValidationInputError(message);}

export function deepSnapshot(value){
  if(value===null||typeof value!=='object')return value;
  if(Array.isArray(value))return freeze(value.map(deepSnapshot));
  return freeze(Object.fromEntries(Object.entries(value).map(([key,item])=>[key,deepSnapshot(item)])));
}

export function evaluateValidation({plan,batch,weights,splitPort,epoch,purpose='selection',recipeId,sourceId,
  epsilon=1e-5,momentum=.1}){
  const split=splitPort?.split;
  ensure(split?.disjoint_verified&&split.test_locked&&['selection','calibration'].includes(purpose)&&
    Number.isSafeInteger(epoch)&&epoch>0&&typeof recipeId==='string'&&recipeId,'O30 · Kilitli test, doğrulanmış val bölümü ve reçete gerekli.');
  const authorized=split.val_purposes[purpose];
  const deny=new Set(split.members.test.map(row=>row.sample_id));
  ensure(authorized?.length&&batch?.sample_refs?.length===authorized.length&&batch.targets?.length===authorized.length,
    'O30 · Yetkili val satırlarının tamamı bekleniyor.');
  const indexed=new Map(authorized.map(row=>[row.sample_id,row]));
  const seen=new Set(),groupSet=new Set(authorized.map(row=>row.group_id));
  const alternate=split.val_purposes[purpose==='selection'?'calibration':'selection'];
  ensure(!alternate?.some(row=>groupSet.has(row.group_id)),'Selection ve calibration fiziksel grupları ayrık olmalı.');
  batch.sample_refs.forEach((ref,i)=>{
    const match=indexed.get(ref.sample_id);
    ensure(match&&!deny.has(ref.sample_id)&&!seen.has(ref.sample_id)&&ref.group_id===match.group_id&&batch.targets[i]===match.truth,
      'O30 · Yetkisiz, yinelenen veya hizasız val satırı.');
    seen.add(ref.sample_id);
  });
  const frozen=deepSnapshot(weights),before=JSON.stringify(weights);
  const forward=forwardBackbone(plan,batch,frozen,{mode:'eval',epsilon,momentum,revision:sourceId+'/O30'});
  const rows=freeze(forward.heads.map(({logits},i)=>{
    const score=softmaxLogits(logits),ref=batch.sample_refs[i];
    return freeze({sample_id:ref.sample_id,group_id:ref.group_id,y_true:batch.targets[i],y_pred:score.prediction,
      logits,p:score.probabilities,confidence:score.probabilities[score.prediction],accepted:true,
      purpose,split_version:split.split_version,weights_version:frozen.version,provenance:'eval_no_grad'});
  }));
  ensure(before===JSON.stringify(weights)&&before===JSON.stringify(frozen)&&!forward.pending,
    'O30 · Eval ağırlık, BN veya optimizer durumunu değiştirdi.');
  const counts=[0,0,0];
  split.members.train.forEach(row=>{if([0,1,2].includes(row.truth))counts[row.truth]++;});
  ensure(counts.some(n=>n>0),'O19 · Çoğunluk baseline için train sınıf desteği gerekli.');
  const majority=counts.indexOf(Math.max(...counts));
  const baseline=classificationReport(rows.map(row=>({sample_id:row.sample_id,y_true:row.y_true,y_pred:majority})));
  const metrics=classificationReport(rows);
  const loss=crossEntropy({id:'fwd.logits',shape:[rows.length,3],values:rows.flatMap(row=>row.logits)},
    {targets:{kind:'hard',values:batch.targets},train:false});
  const snapshot=freeze({version:frozen.version,weights:frozen,plan:deepSnapshot(plan),epoch,splitVersion:split.split_version,recipeId});
  return freeze({epoch,purpose,rows,metrics,baseline:freeze({klass:majority,accuracy:baseline.accuracy,macroF1:baseline.macroF1}),
    val_ce:loss.total.value,val_macro_f1:metrics.macroF1,snapshot,readOnly:true,testLock:true,sourceId});
}

export function selectEpoch(previous,report,{minDelta=.005,patience=2}={}){
  ensure(Number.isFinite(minDelta)&&minDelta>=0&&Number.isSafeInteger(patience)&&patience>=0,'O19 min_delta veya patience geçersiz.');
  ensure(!previous?.stop&&report?.purpose==='selection'&&report.readOnly&&Number.isSafeInteger(report.epoch)&&
    (previous?report.epoch===previous.epoch+1:report.epoch>0)&&Number.isFinite(report.val_macro_f1)&&report.val_macro_f1>=0&&report.val_macro_f1<=1&&
    Number.isFinite(report.val_ce)&&report.val_ce>=0&&report.snapshot?.version,'O19 · Tam ve yeni selection epoch’u bekleniyor.');
  const improved=!previous||report.val_macro_f1>previous.best.score+minDelta;
  const best=improved?freeze({epoch:report.epoch,score:report.val_macro_f1,snapshot:deepSnapshot(report.snapshot)}):previous.best;
  const badEpochs=improved?0:previous.badEpochs+1;
  const stop=!improved&&badEpochs>=patience;
  const logs=freeze([...(previous?.logs??[]),freeze({
    epoch:report.epoch,train_ce:report.train_ce??null,val_ce:report.val_ce,val_macro_f1:report.val_macro_f1,
    best_epoch:best.epoch,improved,badEpochs,stop,weights_version:report.snapshot.version,
  })]);
  return freeze({epoch:report.epoch,best,badEpochs,stop,logs,testLock:true,minDelta,patience});
}

export function compareValCandidates(left,right){
  ensure(left?.purpose==='selection'&&right?.purpose==='selection'&&left.snapshot.splitVersion===right.snapshot.splitVersion&&
    left.rows.length===right.rows.length&&left.rows.every((row,i)=>row.sample_id===right.rows[i].sample_id)&&
    left.config&&right.config,'Adaylar aynı selection örnekleri ve konfigürasyon kaydı ister.');
  const keys=[...new Set([...Object.keys(left.config),...Object.keys(right.config)])];
  const changed=keys.filter(key=>JSON.stringify(left.config[key])!==JSON.stringify(right.config[key]));
  ensure(changed.length===1,'Tek değişkenli val kıyası için yalnız bir ayar değişmeli.');
  return freeze({field:changed[0],deltaCE:right.val_ce-left.val_ce,deltaMacroF1:right.val_macro_f1-left.val_macro_f1});
}
