const freeze=Object.freeze;
export class MetricInputError extends Error {}
function requireValue(ok,message){ if(!ok) throw new MetricInputError(message); }
const ratio=(n,d)=>d>0?n/d:null;
const sum=values=>values.reduce((n,v)=>n+v,0);
const average=values=>ratio(sum(values),values.length);
const defined=values=>values.filter(value=>value!==null);
const zeros=n=>Array(n).fill(0);

function perClass(tp,fp,fn,tn) {
  return freeze({tp,fp,fn,tn,support:tp+fn,predicted:tp+fp,precision:ratio(tp,tp+fp),
    recall:ratio(tp,tp+fn),f1:ratio(2*tp,2*tp+fp+fn)});
}

function validateProbability(row,K) {
  const p=row.p;
  return p?.length===K&&Array.from(p).every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&Math.abs(sum(p)-1)<=1e-9;
}

export function classificationReport(rows,{K=3,topK=K}={}) {
  requireValue(Number.isInteger(K)&&K>=2&&Number.isInteger(topK)&&topK>0&&topK<=K&&rows?.length>0,
    'Sınıf sayısı, top-k veya tahmin kayıtları geçersiz.');
  const ids=new Set(),matrix=Array.from({length:K},()=>zeros(K));
  const cells=Array.from({length:K},()=>Array.from({length:K},()=>[]));
  const kRows=zeros(topK);
  let nll=0,brier=0,scored=0;
  const N=rows.length;
  for(const row of rows) {
    const {sample_id,y_true,y_pred}=row;
    requireValue(typeof sample_id==='string'&&sample_id&&!ids.has(sample_id)&&
      [y_true,y_pred].every(id=>Number.isInteger(id)&&id>=0&&id<K),'Tahmin kimliği yinelenmiş veya gerçek/tahmin sınıfı geçersiz.');
    ids.add(sample_id);
    matrix[y_true][y_pred]++;
    cells[y_true][y_pred].push(sample_id);
    if(row.p==null)continue;
    requireValue(validateProbability(row,K),'O23 olasılık vektörü sabit sınıf düzeninde ve toplamı 1 olmalı.');
    const { logProb }=row;
    if(logProb!=null){
      requireValue(logProb.length===K&&Array.from(logProb).every((value,k)=>
        Number.isFinite(value)&&value<=0&&Math.abs(Math.exp(value)-row.p[k])<=1e-9),
        'O23 log-olasılık vektörü olasılıklarla eşleşmeli.');
    }
    const scores=logProb??row.p;
    scored++;
    nll-=logProb?.[y_true]??Math.log(row.p[y_true]);
    brier+=sum(Array.from(row.p,(p,k)=>(p-Number(k===y_true))**2));
    const ranking=Array.from(scores,(_,k)=>k).sort((a,b)=>scores[b]-scores[a]||a-b);
    const index=ranking.indexOf(y_true);
    for(let i=index;i<topK;i++) kRows[i]++;
  }
  const classes=freeze(matrix.map((row,k)=>{
    const tp=row[k],support=sum(row),predicted=sum(matrix.map(row=>row[k]));
    return perClass(tp,predicted-tp,support-tp,N-support-predicted+tp);
  }));
  const correct=sum(classes.map(row=>row.tp)),errors=N-correct;
  const supported=classes.filter(row=>row.support>0);
  return freeze({N,correct,matrix:freeze(matrix.map(freeze)),cells:freeze(cells.map(row=>freeze(row.map(freeze)))),
    classes,accuracy:correct/N,balancedAccuracy:average(supported.map(row=>row.recall)),
    missing:freeze(classes.flatMap((row,k)=>row.support===0?[k]:[])),
    macroPrecision:average(defined(classes.map(row=>row.precision))),
    macroRecall:average(supported.map(row=>row.recall)),
    macroF1:average(classes.map(row=>row.f1??0)),weightedF1:sum(classes.map(row=>(row.f1??0)*row.support))/N,
    micro:perClass(correct,errors,errors,N*(K-1)-errors),
    topK:scored===N?freeze(kRows.map((n,i)=>freeze({k:i+1,n,N,accuracy:n/N}))):null,
    nll:scored===N?nll/N:null,brier:scored===N?brier/N:null,scored});
}

function validateBinary(labels,scores) {
  requireValue(labels?.length>0&&scores?.length===labels.length&&Array.from(labels).every(y=>y===0||y===1)&&
    Array.from(scores).every(Number.isFinite),'OvR etiket ve skor satırları geçersiz.');
}

function binaryStats(tp,fp,positives,negatives) {
  const row=perClass(tp,fp,positives-tp,negatives-fp);
  return freeze({...row,tpr:row.recall,fpr:ratio(fp,negatives)});
}

export function oneVsRestAt(labels,scores,threshold) {
  validateBinary(labels,scores);
  requireValue(Number.isFinite(threshold),'Eşik sonlu olmalı.');
  let positive=0,tp=0,fp=0;
  for(let i=0;i<labels.length;i++){
    const y=labels[i];
    positive+=y;
    if(scores[i]>=threshold){tp+=y;fp+=1-y;}
  }
  return freeze({threshold,...binaryStats(tp,fp,positive,labels.length-positive)});
}

export function oneVsRestCurve(labels,scores) {
  validateBinary(labels,scores);
  const positives=sum(labels),negatives=labels.length-positives;
  const rows=Array.from(scores,(score,i)=>({score,y:labels[i]})).sort((a,b)=>b.score-a.score);
  const points=[freeze({threshold:null,...binaryStats(0,0,positives,negatives)})];
  let tp=0,fp=0,ap=0,auc=0,lo=0;
  while(lo<rows.length){
    let high=lo;
    const threshold=rows[lo].score;
    while(high<rows.length&&rows[high].score===threshold){
      tp+=rows[high].y;fp+=1-rows[high].y;high++;
    }
    const previous=points.at(-1);
    const next=freeze({threshold,...binaryStats(tp,fp,positives,negatives)});
    if(positives>0)ap+=(next.recall-previous.recall)*next.precision;
    if(positives>0&&negatives>0)auc+=(next.fpr-previous.fpr)*(next.tpr+previous.tpr)/2;
    points.push(next);lo=high;
  }
  return freeze({points:freeze(points),positives,negatives,ap:positives>0?ap:null,auc:positives>0&&negatives>0?auc:null});
}
