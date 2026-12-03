import { classificationReport } from './metrics.js';
import { sequence } from './rng.js';

const freeze=Object.freeze;
export const sliceFields=freeze(['all','camera','light','background','group']);
export const bootstrapMetrics=freeze(['accuracy','macroF1','balancedAccuracy','recall2']);
const reasonChecks=freeze(['kadraj','yansıma','örtülme','etiket','çekim tekrarı']);
export class ErrorAnalysisInputError extends Error {}
function requireValue(ok,message){if(!ok)throw new ErrorAnalysisInputError(message);}
const isClass=value=>Number.isInteger(value)&&value>=0&&value<3;

function observations(rows){
  requireValue(Array.isArray(rows)&&rows.length>0,'O24 · Grup belirsizliği için satır düzeyinde tahmin gerekli.');
  const ids=new Set(),byGroup=new Map();
  for(const row of rows){
    const {sample_id,group_id,y_true,y_pred}=row??{};
    requireValue(typeof sample_id==='string'&&sample_id.length>0&&!ids.has(sample_id)&&
      typeof group_id==='string'&&group_id.length>0&&isClass(y_true)&&isClass(y_pred),
    'O24 · Örnek, sınıf veya fiziksel grup kimliği eksik ya da yinelenmiş.');
    ids.add(sample_id);
    if(!byGroup.has(group_id))byGroup.set(group_id,[]);
    byGroup.get(group_id).push(row);
  }
  return byGroup;
}

export function joinErrorCell(testPort,cell){
  requireValue(testPort?.id==='eval.test_rows'&&testPort.state==='Q08'&&testPort.connections?.includes('L065')&&
    testPort.audit?.updates===0&&testPort.audit.before===testPort.audit.after&&typeof testPort.fingerprint==='string',
  'L065 · O22 dondurulmuş test satırları yayımlanmalı.');
  requireValue(cell?.id==='eval.matrix'&&cell.connection==='L067'&&cell.fingerprint===testPort.fingerprint&&
    cell.protocolId===testPort.protocolId&&isClass(cell.truth)&&isClass(cell.predicted),
  'L067 · O23 aynı dondurulmuş testteki hücreyi yayımlamalı.');
  const rows=testPort.rows;
  observations(rows);
  const selected=rows.filter(row=>row.y_true===cell.truth&&row.y_pred===cell.predicted);
  requireValue(cell.sampleIds?.length===selected.length&&selected.every((row,i)=>row.sample_id===cell.sampleIds[i]),
    'L067 · Hücre ve test satırı sırası uyuşmuyor.');
  return freeze({rows,selected:freeze(selected),truth:cell.truth,predicted:cell.predicted,fingerprint:cell.fingerprint,
    protocolId:testPort.protocolId,metrics:testPort.metrics,splitVersion:testPort.splitVersion,provenance:testPort.provenance,
    scenarioId:cell.scenario_id??testPort.scenario_id});
}

export function sliceValue(row,field){
  return field==='all'?'all':field==='group'?row.group_id:row.slices?.[field]??null;
}

export function summarizeSlice(bound,{field='all',value='all',minConfidence=0}={}){
  requireValue(sliceFields.includes(field)&&Number.isFinite(minConfidence)&&minConfidence>=0&&minConfidence<=1,
    'O24 · Dilim alanı veya confidence sınırı geçersiz.');
  const values=freeze([...new Set(bound.rows.map(row=>sliceValue(row,field)))].sort());
  requireValue(values.includes(value),'O24 · Seçilen dilim dondurulmuş kayıtta yok.');
  const rows=freeze(bound.rows.filter(row=>sliceValue(row,field)===value&&row.confidence>=minConfidence));
  const groups=rows.length?observations(rows):new Map();
  const selected=freeze(rows.filter(row=>row.y_true===bound.truth&&row.y_pred===bound.predicted));
  const contributors=freeze(Array.from(groups,([id,group])=>freeze({id,count:group.length,
    errors:group.reduce((sum,row)=>sum+Number(row.y_true!==row.y_pred),0)})));
  const focus=selected.filter(row=>row.y_true!==row.y_pred);
  return freeze({rows,selected,values,support:rows.length,groupCount:groups.size,contributors,
    errorCount:rows.reduce((sum,row)=>sum+Number(row.y_true!==row.y_pred),0),oneFrameEffect:rows.length?1/rows.length:null,
    limitedGroups:groups.size<20,metrics:rows.length?classificationReport(rows):null,
    checks:focus.length?reasonChecks:freeze([]),finding:focus.length?'incelenecek':null});
}

export function linearPercentile(sorted,p){
  requireValue(sorted.length>0&&Number.isFinite(p)&&p>=0&&p<=1,'O24 · Yüzdelik için geçerli dağılım gerekir.');
  const index=(sorted.length-1)*p,lower=Math.floor(index),upper=Math.ceil(index);
  return sorted[lower]+(sorted[upper]-sorted[lower])*(index-lower);
}

export function bootstrapGroups(rows,{metric='accuracy',replicates=1000,seed=17}={}){
  const groupRows=observations(rows);
  requireValue(bootstrapMetrics.includes(metric)&&Number.isSafeInteger(replicates)&&replicates>0&&replicates<=10000&&
    Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff,'O24 · Grup bootstrap ayarları geçersiz.');
  const groupIds=freeze(Array.from(groupRows.keys()).sort());
  const rng=sequence(seed,'S13/O24/group-bootstrap-v1');
  const replicatesTrace=Array.from({length:replicates},(_,iteration)=>{
    const draw=freeze(groupIds.map(()=>groupIds[Math.floor(rng.next()*groupIds.length)]));
    const sampled=draw.flatMap((group,i)=>groupRows.get(group).map(row=>({
      sample_id:i+'/'+row.sample_id,y_true:row.y_true,y_pred:row.y_pred,
    })));
    const report=classificationReport(sampled);
    const value=metric==='recall2'?report.classes[2].recall:report[metric];
    return freeze({iteration,draw,support:sampled.length,value,missing:report.missing});
  });
  const sorted=replicatesTrace.flatMap(row=>row.value===null?[]:[row.value]).sort((a,b)=>a-b);
  const interval=sorted.length?freeze([linearPercentile(sorted,.025),linearPercentile(sorted,.975)]):null;
  return freeze({metric,seed,replicates,unit:'group_id',groupIds,interval,valid:sorted.length,invalid:replicates-sorted.length,
    traces:freeze(replicatesTrace),limitedGroups:groupIds.length<20,
    missingClasses:replicatesTrace.filter(row=>row.missing.length>0).length});
}

export function collectionDraft(bound,summary,config){
  requireValue(summary.finding==='incelenecek','O24 · İncelenecek yanlış tahmin grubu yok.');
  return freeze({id:'task.capture_plan',provenance:'locked_test_observation',testFingerprint:bound.fingerprint,
    filter:freeze({field:config.field,value:config.value,minConfidence:config.minConfidence}),
    cell:freeze({truth:bound.truth,predicted:bound.predicted}),records:freeze(summary.selected.map(row=>row.sample_id)),
    checks:reasonChecks,proposedUnit:'independent_physical_group',nextProtocolRequired:true,status:'draft'});
}
