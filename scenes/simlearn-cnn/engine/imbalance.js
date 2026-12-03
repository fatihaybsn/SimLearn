import { sequence } from './rng.js';

const freeze=Object.freeze;
export class ImbalanceInputError extends Error {}
function ensure(ok,message) {
  if(!ok) throw new ImbalanceInputError(message);
}
const counts=()=>[0,0,0];

export function naturalSupport(rows) {
  ensure(rows?.length>0,'Train desteği boş.');
  const classes=counts(),groups=Array.from({length:3},()=>new Set()),ids=new Set();
  rows.forEach(({sample_id,group_id,truth})=>{
    ensure(sample_id&&[0,1,2].includes(truth)&&!ids.has(sample_id),'Train örnek kimliği geçersiz ya da yinelenmiş.');
    ids.add(sample_id);
    classes[truth]++;
    if(group_id!=null) groups[truth].add(group_id);
  });
  return freeze({counts:freeze(classes),groups:freeze(groups.map(group=>group.size)),total:rows.length});
}

export function inverseFrequency(classes) {
  ensure(classes?.length===3&&classes.every(count=>Number.isSafeInteger(count)&&count>0),'Her train sınıfı pozitif destek gerektirir.');
  const total=classes.reduce((n,count)=>n+count,0);
  return freeze(classes.map(count=>total/(classes.length*count)));
}

export function replacementSample(rows,{draws,seed,epoch=1,mode='train',domain='O21'}={}){
  ensure(mode==='train','Replacement yalnız train sırasını değiştirebilir.');
  ensure(Number.isSafeInteger(draws)&&draws>0&&Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff&&
    Number.isSafeInteger(epoch)&&epoch>0,'Sampler çekiliş sayısı, seed veya epoch geçersiz.');
  const support=naturalSupport(rows);
  inverseFrequency(support.counts);
  const groups=Array.from({length:3},()=>[]);
  [...rows].sort((a,b)=>a.sample_id<b.sample_id?-1:a.sample_id>b.sample_id?1:0).forEach(row=>groups[row.truth].push(row));
  const rng=sequence(seed,domain+'/replacement/'+epoch);
  const histogram=counts(),sampleHits=new Map(),groupHits=new Map();
  const ordered=freeze(Array.from({length:draws},(_,i)=>{
    const klass=Math.floor(rng.next()*groups.length);
    const row=groups[klass][Math.floor(rng.next()*groups[klass].length)];
    histogram[klass]++;
    sampleHits.set(row.sample_id,(sampleHits.get(row.sample_id)??0)+1);
    if(row.group_id!=null) groupHits.set(row.group_id,(groupHits.get(row.group_id)??0)+1);
    return freeze({...row,draw_id:domain+'/'+epoch+'/draw/'+i});
  }));
  const repeats=draws-sampleHits.size;
  return freeze({ordered,histogram:freeze(histogram),expected:freeze(histogram.map(()=>draws/groups.length)),
    repeats,uniqueGroups:groupHits.size||null,maxGroupHits:groupHits.size?Math.max(...groupHits.values()):null,rng:rng.record(),support});
}

export function focalPoint(p,{alpha=1,gamma=2}={}){
  ensure(Number.isFinite(p)&&p>0&&p<=1&&Number.isFinite(alpha)&&alpha>=0&&Number.isFinite(gamma)&&gamma>=0,
    'Focal için 0 < p ≤ 1, α ve γ ≥ 0 gerekli.');
  const ce=-Math.log(p),factor=alpha*(1-p)**gamma;
  return freeze({p,alpha,gamma,ce,factor,focal:p===1?0:factor*ce});
}
