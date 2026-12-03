import { metricProbe } from '../state/metric-run.js';
import { classNames } from '../engine/curation.js';
import { testOrigin, valueText as val } from './design.js';

const format=x=>x===null?'tanımsız':val(x);
const counts=r=>'TP '+r.tp+' · FP '+r.fp+' · FN '+r.fn+' · TN '+r.tn;
export function metricReadout(frame){
  const {snapshot,config,result,error,historical}=frame;
  const origin=testOrigin[result?.provenance]??result?.provenance;
  const caption=snapshot.scenario_id+' · '+({matrix:'Temsili test kaydı',ovr:'Bağımsız analitik OvR',
    frozen:origin?'L064 · '+origin:'L064 · Dondurulmuş test'}[config.experiment])+
    ' / O23'+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta='')=>({caption,text,meta,fault:!!error});
  if(error)return emit(error);
  const probe=metricProbe(frame),r=result.report,o=probe.binary;
  if(config.experiment==='ovr'){
    const curve=result.binary.curve;
    if(snapshot.type==='pr')return emit('AP = '+format(curve.ap)+' · Precision '+format(o.precision)+' · Recall '+format(o.recall),
      'score ≥ '+val(probe.threshold)+' · '+counts(o));
    if(snapshot.type==='roc'||snapshot.type==='publish')return emit('ROC-AUC = '+format(curve.auc)+' · TPR '+format(o.tpr)+' · FPR '+format(o.fpr),
      'score ≥ '+val(probe.threshold)+' · '+counts(o));
    return emit('score ≥ '+val(probe.threshold)+' · '+counts(o),'Pul · '+curve.positives+' pozitif / '+curve.negatives+' negatif · Eşit skorlar aynı adım');
  }
  switch(snapshot.type){
    case 'ready': return emit(r.N+' tahmin kaydı · Gerçek satır / Tahmin sütun',
      result.records[0].protocol_id+' · '+result.records[0].weights_version);
    case 'counts':return emit(classNames[probe.truth]+' → '+classNames[probe.predicted]+' = '+probe.ids.length+' kayıt',
      probe.record?probe.record.sample_id+' · '+probe.record.group_id+' · güven '+val(probe.record.confidence):'Bu hücrede kayıt yok.');
    case 'class':{
      const m=probe.stats;
      return emit(classNames[probe.klass]+' · Precision '+format(m.precision)+' · Recall '+format(m.recall)+' · F1 '+format(m.f1),
        counts(m)+' · P '+m.tp+'/'+m.predicted+' · R '+m.tp+'/'+m.support+' · F1 '+(2*m.tp)+'/'+(2*m.tp+m.fp+m.fn));
    }
    case 'scores':return emit('Top-k '+(r.topK?.map(row=>row.k+': '+row.n+'/'+row.N).join(' · ')??'tanımsız'),
      'NLL '+format(r.nll)+' · Brier '+format(r.brier)+' · '+r.scored+' skorlu kayıt');
    case 'summary':
    case 'publish':return emit('Accuracy '+r.correct+'/'+r.N+' = '+val(r.accuracy)+' · Macro F1 '+val(r.macroF1),
      'Balanced '+format(r.balancedAccuracy)+' · Macro P/R '+format(r.macroPrecision)+' / '+format(r.macroRecall)+
      ' · Micro F1 '+format(r.micro.f1)+' · Weighted F1 '+format(r.weightedF1));
  }
}

const classOptions=classNames.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('');
export function metricPanelMarkup(){
  return '<details class="sl-window sl-intake sl-metrics" hidden><summary>Metrik ve eşik incelemesi</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid"><label>Deney<select class="sl-select" name="experiment">'+
    '<option value="matrix">S13 · Confusion matrix</option><option value="ovr">S13 · Bağımsız OvR</option>'+
    '<option value="frozen">L064 · Dondurulmuş test</option></select></label></div>'+
    '<button type="submit" class="sl-controls-button">Deney dalını uygula</button></form>'+
    '<div class="sl-select-grid sl-metric-classes"><label>Gerçek<select class="sl-select" name="truth">'+classOptions+'</select></label>'+
    '<label>Tahmin<select class="sl-select" name="predicted">'+classOptions+'</select></label>'+
    '<label>Özet sınıfı<select class="sl-select" name="klass">'+classOptions+'</select></label>'+
    '<label>Hücre kaydı<select class="sl-select" name="row"></select></label></div>'+
    '<div class="sl-select-grid sl-metric-threshold"><label>Pul skor eşiği<input type="range" name="threshold" min="0" max="1" step=".01"></label>'+
    '<button type="button" class="sl-controls-button" data-threshold=".50">0,50</button><button type="button" class="sl-controls-button" data-threshold=".75">0,75</button></div></div></details>';
}

export function attachMetricPanel(panel,session,signal){
  const form=panel.querySelector('form'),classes=panel.querySelector('.sl-metric-classes'),threshold=panel.querySelector('.sl-metric-threshold');
  const controls=Object.fromEntries([...panel.querySelectorAll('select,input')].map(el=>[el.name,el]));
  let branch;
  form.addEventListener('submit',event=>{
    event.preventDefault();session.configureMetrics({experiment:controls.experiment.value});
  },{signal});
  classes.addEventListener('change',event=>session.select({[event.target.name]:Number(event.target.value)}),{signal});
  controls.threshold.addEventListener('input',()=>session.select({threshold:Number(controls.threshold.value)}),{signal});
  threshold.addEventListener('click',event=>{
    const value=event.target.dataset.threshold;
    if(value)session.select({threshold:Number(value)});
  },{signal});
  return frame=>{
    if(branch!==frame.snapshot.branch_id){branch=frame.snapshot.branch_id;controls.experiment.value=frame.config.experiment;}
    classes.hidden=!!frame.error||frame.config.experiment==='ovr';
    threshold.hidden=!!frame.error||frame.config.experiment!=='ovr';
    if(frame.error)return;
    const probe=metricProbe(frame);
    for(const key of ['truth','predicted','klass','threshold'])controls[key].value=String(probe[key]);
    if(controls.row.dataset.ids!==probe.ids.join()){
      controls.row.dataset.ids=probe.ids.join();
      controls.row.replaceChildren(...probe.ids.map((id,i)=>new Option(id,String(i))));
    }
    controls.row.value=String(probe.row);
    controls.row.disabled=probe.ids.length===0;
  };
}
