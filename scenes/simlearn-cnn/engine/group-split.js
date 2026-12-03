export const partitions=Object.freeze(['train','val','test']);
export const splitStrategies=Object.freeze({
  fixture_quota:'S01 kaynak kotaları', unsafe_image:'Kare bazında (güvensiz)',
  group_holdout:'Stratified grup holdout', temporal_holdout:'Zamansal holdout',
  camera_holdout:'Kamera / saha holdout', group_cv:'Gruplu çapraz doğrulama',
});
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const text=(v)=>typeof v==='string'&&v.trim()!=='';
const byPart=(factory)=>Object.fromEntries(partitions.map((p)=>[p,factory(p)]));
const counts=()=>[0,0,0];
const toVector=(rows)=>[rows.length,...rows.reduce((sum,row)=>(sum[row.truth]++,sum),counts())];

export class SplitInputError extends Error {
  constructor(message, ids=[]) {
    super(message);
    this.ids=ids;
  }
}

function seededRank(id,seed) {
  let value=(2166136261 ^ seed)>>>0;
  for (let i=0;i<id.length;i++) value=Math.imul(value^id.charCodeAt(i),16777619)>>>0;
  value=Math.imul(value^(value>>>16),0x7feb352d)>>>0;
  return (value^(value>>>15))>>>0;
}

function stableOrder(a,b,seed) {
  return seededRank(a,seed)-seededRank(b,seed) || cmp(a,b);
}

export function collectComponents(port,isolation='physical') {
  if (port?.op_id!=='O03' || !text(port.dataset_version) || !Array.isArray(port.accepted) || !Array.isArray(port.near_edges)) {
    throw new SplitInputError('Tamamlanmış O03 manifesti bekleniyor.');
  }
  if (port.accepted.length===0) throw new SplitInputError('Bölünecek kabul kaydı yok.');
  if (!['physical','capture_session','site'].includes(isolation)) throw new SplitInputError('Geçersiz izolasyon birimi.');
  const rows=port.accepted.slice().sort((a,b)=>cmp(a?.sample_id,b?.sample_id));
  const parents=new Map();
  const rank=new Map();
  const ids=new Map();
  const extra=new Map();
  function find(id) {
    const root=parents.get(id);
    if (root===id) return id;
    const found=find(root);
    parents.set(id,found);
    return found;
  }
  function join(a,b) {
    const left=find(a),right=find(b);
    if (left===right) return;
    const r=rank.get(left),s=rank.get(right);
    if (r<s) parents.set(left,right);
    else {
      parents.set(right,left);
      if (r===s) rank.set(left,r+1);
    }
  }
  for (const row of rows) {
    if (!text(row?.sample_id) || !text(row.physical_part_id) || row.quality!=='accepted' ||
      ![0,1,2].includes(row.truth) || ids.has(row.sample_id)) {
      throw new SplitInputError('Kabul portunda geçersiz veya yinelenen örnek kimliği.',[row?.sample_id]);
    }
    ids.set(row.sample_id,row);
    if (!parents.has(row.physical_part_id)) {
      parents.set(row.physical_part_id,row.physical_part_id);
      rank.set(row.physical_part_id,0);
    }
    if (isolation!=='physical') {
      if (!text(row[isolation])) throw new SplitInputError('Ek izolasyon için '+isolation+' alanı eksik.',[row.sample_id]);
      if (extra.has(row[isolation])) join(extra.get(row[isolation]),row.physical_part_id);
      else extra.set(row[isolation],row.physical_part_id);
    }
  }
  for (const {from,to} of port.near_edges) {
    if (from===to || !ids.has(from) || !ids.has(to)) {
      throw new SplitInputError('Yakın kopya bağı iki kabul kaydına bağlanmalı.',[from,to]);
    }
    join(ids.get(from).physical_part_id,ids.get(to).physical_part_id);
  }
  const sets=new Map();
  for (const row of rows) {
    const key=find(row.physical_part_id);
    if (!sets.has(key)) sets.set(key,[]);
    sets.get(key).push(row);
  }
  return [...sets.values()].map((members)=>{
    const groups=[...new Set(members.map((row)=>row.physical_part_id))].sort(cmp);
    return Object.freeze({
      id:groups[0],physicalGroups:Object.freeze(groups),members:Object.freeze(members),
      vector:Object.freeze(toVector(members)),
    });
  }).sort((a,b)=>cmp(a.id,b.id));
}

function validWeights(values,length) {
  if (!Array.isArray(values) || values.length!==length || values.some((i)=>!Number.isFinite(i)||i<=0)) {
    throw new SplitInputError('Her bölüm için pozitif hedef ağırlığı gerekli.');
  }
  const total=values.reduce((a,b)=>a+b,0);
  if (!Number.isFinite(total)) throw new SplitInputError('Hedef ağırlığı toplamı sonlu olmalı.');
  return values.map((v)=>v/total);
}

function greedy(units,labels,weights,seed) {
  if (units.length<labels.length) throw new SplitInputError('Her bölüm için en az bir ayrık bileşen gerekli.');
  const totals=[units.length,0,0,0,0];
  for (const unit of units) unit.vector.forEach((value,i)=>{totals[i+1]+=value;});
  const bins=labels.map((label,i)=>({ label,n:0,actual:[0,0,0,0,0],target:totals.map((x)=>x*weights[i]) }));
  const ranked=units.slice().sort((a,b)=>b.vector[0]-a.vector[0] ||
    Math.max(...b.vector.slice(1))-Math.max(...a.vector.slice(1)) || stableOrder(a.id,b.id,seed));
  const assignments=new Map();
  for (const [index,unit] of ranked.entries()) {
    const empty=bins.filter((bin)=>bin.n===0);
    const candidates=empty.length===ranked.length-index?empty:bins;
    const vector=[1,...unit.vector];
    const score=(bin)=>vector.reduce((cost,value,i)=>{
      const offset=bin.actual[i]-bin.target[i];
      const scale=Math.max(1,bin.target[i]);
      return cost+(2*offset*value+value*value)/(scale*scale);
    },0);
    const selected=candidates.reduce((best,bin)=>{
      const diff=best?score(bin)-score(best):-1;
      return diff < -1e-10 || Math.abs(diff)<=1e-10 && stableOrder(bin.label,best.label,seed)<0?bin:best;
    },null);
    selected.n++;
    vector.forEach((v,i)=>{selected.actual[i]+=v;});
    assignments.set(unit.id,selected.label);
  }
  return assignments;
}

function assignmentByUnit(units,assignments) {
  const lanes=byPart(()=>[]);
  for (const unit of units) lanes[assignments.get(unit.id)].push(...unit.members);
  return lanes;
}

function stratifyRows(rows,weights,seed) {
  const lanes=byPart(()=>[]);
  for (const truth of [0,1,2]) {
    const candidates=rows.filter((row)=>row.truth===truth).sort((a,b)=>stableOrder(a.sample_id,b.sample_id,seed));
    const quota=weights.map((ratio)=>ratio*candidates.length);
    const sizes=quota.map(Math.floor);
    const priority=[0,1,2].sort((a,b)=>(quota[b]-sizes[b])-(quota[a]-sizes[a]) || a-b);
    const remainder=candidates.length-sizes.reduce((a,b)=>a+b,0);
    for (let i=0;i<remainder;i++) sizes[priority[i]]++;
    let offset=0;
    partitions.forEach((lane,i)=>{
      lanes[lane].push(...candidates.slice(offset,offset+sizes[i]));
      offset+=sizes[i];
    });
  }
  return lanes;
}

function validateHoldout(units,config) {
  const temporal=config.strategy==='temporal_holdout';
  const field=temporal?'timestamp':config.holdoutField;
  if (temporal) {
    if (!text(config.cutoff) || !Number.isFinite(Date.parse(config.cutoff)) || !/(Z|[+-]\d\d:\d\d)$/.test(config.cutoff)) {
      throw new SplitInputError('Zaman sınırı zaman dilimli ISO-8601 olmalı.');
    }
  } else if (!['camera','site'].includes(field) || !text(config.holdoutValue)) {
    throw new SplitInputError('Holdout için kamera veya saha değeri gerekli.');
  }
  const pending=[];
  const reserved=[];
  const boundary=temporal?Date.parse(config.cutoff):null;
  for (const unit of units) {
    const memberValues=unit.members.map((row)=>row[field]);
    if (memberValues.some((value)=>!text(value) || temporal&&!Number.isFinite(Date.parse(value)))) {
      throw new SplitInputError('Holdout için '+field+' alanı eksik veya geçersiz.',[unit.id]);
    }
    const held=memberValues.map((value)=>temporal?Date.parse(value)>=boundary:value===config.holdoutValue);
    if (held.some(Boolean) && !held.every(Boolean)) {
      throw new SplitInputError('Bileşen holdout sınırının iki tarafına düşüyor.',[unit.id]);
    }
    (held[0]?reserved:pending).push(unit);
  }
  if (!reserved.length) throw new SplitInputError('Test için holdout grubuna rastlanmadı.');
  return { reserved,pending };
}

function mapMembers(units,lanes) {
  const refs=new Map();
  const groups=Object.fromEntries(units.map((unit)=>{
    const members=unit.members.map((row)=>{
      const ref=Object.freeze({...row,group_id:unit.id});
      refs.set(row.sample_id,ref);
      return ref;
    });
    return [unit.id,Object.freeze(members)];
  }));
  return { groups:Object.freeze(groups), members:Object.freeze(byPartList(lanes,(items)=>
    Object.freeze(items.map(({sample_id})=>refs.get(sample_id)).sort((a,b)=>cmp(a.sample_id,b.sample_id))))) };
}

function byPartList(lanes,compute) {
  return Object.fromEntries(partitions.map((lane)=>[lane,compute(lanes[lane],lane)]));
}

function cohortAudit(members,targets) {
  const byUnits=new Map();
  const bySamples=new Map();
  const distribution={};
  for (const lane of partitions) {
    const physical=new Set(),components=new Set();
    const sliceCounts={ camera:new Map(),lighting:new Map(),background:new Map() };
    for (const row of members[lane]) {
      physical.add(row.physical_part_id);
      components.add(row.group_id);
      for (const [map,key] of [[byUnits,row.group_id],[bySamples,row.sample_id]]) {
        if (!map.has(key)) map.set(key,new Set());
        map.get(key).add(lane);
      }
      for (const [field,byValue] of Object.entries(sliceCounts)) {
        const value=row[field]??null;
        if (!byValue.has(value)) byValue.set(value,counts());
        byValue.get(value)[row.truth]++;
      }
    }
    const [samples,...classes]=toVector(members[lane]);
    distribution[lane]=Object.freeze({
      samples, groups:physical.size, components:components.size, counts:Object.freeze(classes),
      deviation:targets?Object.freeze(classes.map((value,i)=>value-targets[lane][i])):null,
      slices:Object.freeze(Object.fromEntries(Object.entries(sliceCounts).map(([key,map])=>[key,Object.freeze(
        [...map].map(([value,classCounts])=>Object.freeze({value,counts:Object.freeze(classCounts)}))
      )]))),
    });
  }
  const overlaps=(map)=>Object.freeze([...map].filter(([,lanes])=>lanes.size>1)
    .map(([id,lanes])=>Object.freeze({id,lanes:Object.freeze([...lanes])})));
  const component_overlaps=overlaps(byUnits);
  const sample_overlaps=overlaps(bySamples);
  return Object.freeze({disjoint_verified:component_overlaps.length===0&&sample_overlaps.length===0,
    component_overlaps,sample_overlaps,distribution:Object.freeze(distribution)});
}

function validationPurposes(members,units,calibration,seed) {
  if (calibration===0) return Object.freeze({ selection:members.val,calibration:Object.freeze([]) });
  if (!Number.isFinite(calibration) || calibration<=0 || calibration>=1) throw new SplitInputError('Kalibrasyon oranı 0 ile 1 arasında olmalı.');
  const valIds=new Set(members.val.map((row)=>row.group_id));
  const division=greedy(units.filter((unit)=>valIds.has(unit.id)),['selection','calibration'],[1-calibration,calibration],seed);
  return Object.freeze({
    selection:Object.freeze(members.val.filter((r)=>division.get(r.group_id)==='selection')),
    calibration:Object.freeze(members.val.filter((r)=>division.get(r.group_id)==='calibration')),
  });
}

export function runSplit(port,config,splitVersion) {
  if (!Number.isSafeInteger(config.seed) || config.seed<0 || config.seed>4294967295) throw new SplitInputError('Seed 0–4294967295 aralığında olmalı.');
  const { strategy,seed }=config;
  const units=collectComponents(port,config.isolation);
  const rows=units.flatMap((unit)=>unit.members);
  let targets=null;
  let folds=null;
  let lanes;
  if (strategy==='fixture_quota') {
    if (port.group_probe?.provenance!=='S01:leakage_probe' || rows.some((row)=>!partitions.includes(row.source_lane))) {
      throw new SplitInputError('Kaynak kota stratejisi yalnız S01 reçetesine uygulanır.');
    }
    lanes=byPart((lane)=>rows.filter((row)=>row.source_lane===lane));
    targets=byPart((lane)=>toVector(lanes[lane]).slice(1));
  } else if (strategy==='group_cv') {
    const {k,fold}=config;
    if (!Number.isInteger(k) || k<2 || k>10 || !Number.isInteger(fold) || fold<1 || fold>k) {
      throw new SplitInputError('CV kat sayısı 2–10 ve seçilen kat geçerli olmalı.');
    }
    const labels=Array.from({length:k},(_,i)=>String(i+1));
    const assignments=greedy(units,labels,labels.map(()=>1/k),seed);
    const chosen=(unit)=>assignments.get(unit.id)===String(fold);
    lanes={train:units.filter((u)=>!chosen(u)).flatMap((u)=>u.members),
      val:units.filter(chosen).flatMap((u)=>u.members),test:[]};
    folds=Object.freeze(labels.map((label)=>{
      const validation=units.filter((unit)=>assignments.get(unit.id)===label);
      const [samples,...classes]=toVector(validation.flatMap((unit)=>unit.members));
      return Object.freeze({ fold:Number(label),samples,counts:Object.freeze(classes),
        ids:Object.freeze(validation.map((unit)=>unit.id)) });
    }));
  } else if (strategy==='camera_holdout' || strategy==='temporal_holdout') {
    const weights=validWeights(config.weights,2);
    const {reserved,pending}=validateHoldout(units,config);
    const assignments=greedy(pending,['train','val'],weights,seed);
    for (const unit of reserved) assignments.set(unit.id,'test');
    lanes=assignmentByUnit(units,assignments);
    const remaining=toVector(pending.flatMap((unit)=>unit.members)).slice(1);
    targets={train:remaining.map((v)=>v*weights[0]),val:remaining.map((v)=>v*weights[1]),test:toVector(lanes.test).slice(1)};
  } else if (strategy==='group_holdout' || strategy==='unsafe_image') {
    const weights=validWeights(config.weights,3);
    const total=toVector(rows).slice(1);
    targets=byPart((lane)=>total.map((value)=>value*weights[partitions.indexOf(lane)]));
    lanes=strategy==='group_holdout'?assignmentByUnit(units,greedy(units,partitions,weights,seed)):stratifyRows(rows,weights,seed);
    if (partitions.some((lane)=>lanes[lane].length===0)) throw new SplitInputError('En az bir bölüm boş kaldı.');
  } else throw new SplitInputError('Bölme stratejisi bilinmiyor.');
  const {members,groups}=mapMembers(units,lanes);
  const audit=cohortAudit(members,targets);
  const publish=audit.disjoint_verified && strategy!=='unsafe_image';
  const valPurposes=publish?validationPurposes(members,units,config.calibration??0,seed):null;
  const split=publish?Object.freeze({
    dataset_version:port.dataset_version,split_version:splitVersion,source_snapshot_id:port.snapshot_id,
    members,group_members:groups,seed,strategy,scope:folds?'internal_cv':'holdout',
    disjoint_verified:true,test_locked:true,val_purposes:valPurposes,
    train_fit:Object.freeze(members.train.map((row)=>row.sample_id)),
  }):null;
  return Object.freeze({units:Object.freeze(units),members,folds,audit,
    output:split?Object.freeze({op_id:'O04',split,audit,train_profile:audit.distribution.train.counts}):null});
}

export function sampleAccess(output,sampleId,purpose) {
  const split=output?.split;
  if (!split?.disjoint_verified) return {allowed:false,reason:'Geçerli O04 çıktısı yok.'};
  const rule={
    fit:split.members.train,augment:split.members.train,train:split.members.train,
    selection:split.val_purposes.selection,calibration:split.val_purposes.calibration,
  };
  if (purpose==='test') return {allowed:false,reason:'Test protokolü kilitli.'};
  if (!Object.hasOwn(rule,purpose)) return {allowed:false,reason:'Erişim amacı geçersiz.'};
  const allowed=rule[purpose].some((row)=>row.sample_id===sampleId);
  return {allowed,reason:allowed?'Yetkili bölüm.':'Örnek, bu işlemin yetkili bölümünde değil.'};
}

