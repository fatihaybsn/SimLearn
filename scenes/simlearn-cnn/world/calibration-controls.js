import { calibrationDefaults } from '../state/calibration-run.js';
import { testOrigin, valueText as val } from './design.js';
import { binName } from './calibration-view.js';

export function calibrationReadout(frame){
  const {snapshot,config,result,selection,error,historical}=frame;
  const valSource=config.experiment==='val';
  const frozen=config.experiment==='frozen';
  const caption=snapshot.scenario_id+(frozen?' · L066 '+(testOrigin[snapshot.provenance]??'Dondurulmuş test'):valSource?' · Ayrı val kalibrasyon':' · Bağımsız analitik prob')+
    ' / O25'+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta)=>({caption,text,meta,fault:!!error});
  if(error)return emit(error,frozen?'Q01 · O22 sonucunu bekliyor.':'Q01 · Test kilitli.');
  const phase=snapshot.type,k=selection??0;
  if(config.experiment==='temperature'){
    const {before,after}=result;
    const vector=values=>'['+values.map(val).join(', ')+']';
    if(phase==='ready'||phase==='logits')return emit('Ham z = '+vector(before.logits),'T = 1 ve '+val(after.temperature));
    if(phase==='scale')return emit('z/T = '+vector(after.logits.map(z=>z/after.temperature)),
      'exp(z/T − max) toplamı '+val(after.sum));
    return emit('p(T=1) '+vector(before.p)+' → '+vector(after.p),
      'Argmax '+after.y_pred+' · Sınıf '+k+' · exp '+val(after.exponential[k])+' / '+val(after.sum)+' = '+val(after.p[k]));
  }
  const report=valSource?result.after:result.report;
  if(phase==='ready')return emit(frozen?'L066 · '+report.N+' dondurulmuş test satırı':
    valSource?'L053 · '+report.N+' doğal val satırı':'S13 · Güven ve doğruluk çiftleri',
    valSource?'E12 · Test kilitli':'Kova sınırları '+report.bins.map(binName).join(' / '));
  if(phase==='samples')return emit(report.rows.map(row=>val(row.confidence)+'/'+Number(row.correct)).join(' · '),
    'N = '+report.N+' · güven / doğru');
  if(phase==='baseline'||phase==='fit'){
    const search=result.search;
    return emit('NLL '+val(result.before.nll)+' → '+val(result.after.nll)+' · T '+val(result.draft.policy.temperature),
      search?search.trace.length+' golden-section adımı · Brier '+val(result.before.brier)+' → '+val(result.after.brier):'Elle verilen val adayı');
  }
  const bin=report.bins[k];
  if(phase==='bins')return emit(binName(bin)+' · n='+bin.count+' · Güven '+val(bin.confidence)+' · Accuracy '+val(bin.accuracy),
    'n/N '+val(bin.weight)+' · katkı '+val(bin.contribution)+' · ECE '+val(report.ece));
  return emit('ECE '+val(report.ece)+' · Coverage '+report.accepted+'/'+report.N+' · Kabul accuracy '+val(report.selectiveAccuracy),
    'τ '+(report.rejectThreshold??'kapalı')+' · Tam argmax '+report.correct+'/'+report.N+
    (valSource||frozen?' · NLL '+val(report.nll)+' · Brier '+val(report.brier)+(valSource&&phase==='publish'?' · L059 hazır':''):'')+
    (frozen?' · T '+val(result.policy.temperature)+' sabit':''));
}

export function calibrationPanelMarkup(){
  return '<details class="sl-window sl-intake sl-calibration" hidden><summary>Temperature, kova ve eşik ayarları</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid"><label>Deney<select name="experiment" class="sl-select">'+
    '<option value="temperature">S13 · Temperature</option><option value="reliability">S13 · Reliability</option>'+
    '<option value="val">O30 · Ayrı val</option><option value="frozen">O22 · Dondurulmuş test</option></select></label>'+
    '<label>Temperature T<input name="temperature" type="number" required min=".05" max="20" step="any"></label>'+
    '<label>T seçimi<select name="fit" class="sl-select"><option value="true">Val NLL fit</option><option value="false">Elle belirle</option></select></label>'+
    '<label>Reddetme<select name="thresholdEnabled" class="sl-select"><option value="true">Etkin</option><option value="false">Kapalı</option></select></label>'+
    '<label>Eşik τ<input name="threshold" type="number" required min="0" max="1" step="any"></label></div>'+
    '<button type="submit" class="sl-controls-button">Deney dalını aç</button></form>'+
    '<div class="sl-select-grid"><label>İncele<select name="inspect" class="sl-select"></select></label></div>'+
    '<p class="sl-calibration-samples"></p></div></details>';
}

export function attachCalibrationPanel(panel,session,signal){
  const form=panel.querySelector('form'),inspect=panel.querySelector('[name=inspect]'),rows=panel.querySelector('.sl-calibration-samples');
  const field=name=>form.elements.namedItem(name);
  let branch,options;
  function fields(){
    const experiment=field('experiment').value,val=experiment==='val';
    const visible={fit:val,temperature:experiment==='temperature'||val&&field('fit').value==='false',
      thresholdEnabled:['reliability','val'].includes(experiment),
      threshold:['reliability','val'].includes(experiment)&&field('thresholdEnabled').value==='true'};
    for(const [name,show] of Object.entries(visible)){
      field(name).disabled=!show;field(name).closest('label').hidden=!show;
    }
  }
  form.addEventListener('change',fields,{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    session.configureCalibration(Object.fromEntries(Object.entries(calibrationDefaults).map(([name,value])=>
      [name,typeof value==='number'?field(name).valueAsNumber:typeof value==='boolean'?field(name).value==='true':field(name).value])));
  },{signal});
  inspect.addEventListener('change',()=>session.select(Number(inspect.value)),{signal});
  return frame=>{
    if(branch!==frame.snapshot.branch_id){
      branch=frame.snapshot.branch_id;
      for(const [name,value] of Object.entries(frame.config))field(name).value=String(value);
      fields();
    }
    const cls=frame.config.experiment==='temperature',phase=frame.snapshot.type;
    const report=frame.result?.report??frame.result?.after;
    const names=frame.error?[]:cls?(['logits','scale','softmax','publish'].includes(phase)?['Cıvata','Somun','Pul']:[]):
      (['bins','reject','publish'].includes(phase)?report.bins.map(binName):[]);
    const key=names.join();
    if(key!==options){
      options=key;inspect.replaceChildren(...names.map((name,i)=>new Option(name,String(i))));
    }
    inspect.closest('label').hidden=!names.length;
    inspect.value=String(frame.selection??0);
    const bin=names.length&&!cls?report.bins[frame.selection??0]:null;
    rows.textContent=bin?bin.rows.map(row=>row.sample_id+' · '+val(row.confidence)+' · '+
      (row.correct?'doğru':'hata')+' · '+(row.accepted?'kabul':'incele')).join(' / ')||'Kova boş':'';
  };
}
