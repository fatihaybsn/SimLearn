import { bootstrapMetrics,sliceFields } from '../engine/error-analysis.js';
import { classNames } from '../engine/curation.js';
import { metricLabels,sliceLabels } from './error-view.js';
import { testOrigin, valueText as val } from './design.js';

export function errorReadout(frame){
  const {bound,result,error,snapshot,selection,historical,config}=frame;
  const caption=snapshot.scenario_id+' · '+(testOrigin[snapshot.provenance]??'Dondurulmuş test')+' / '+snapshot.op_id+
    (historical?' / GEÇMİŞ':'');
  const emit=(text,meta)=>({caption,text,meta,fault:!!error});
  if(error)return emit(error,'Q01 · Önce O22 testini, sonra O23 dondurulmuş matrisini yayımla.');
  const {summary,bootstrap,capture}=result;
  const phase=snapshot.type;
  const cell=classNames[bound.truth]+' → '+classNames[bound.predicted];
  if(capture)return emit('Toplama taslağı · '+sliceLabels[capture.filter.field]+' · '+capture.records.length+' kayıt',
    'Yeni fiziksel gruplar · '+capture.checks.join(', ')+' · Yeni değerlendirme protokolü');
  const rows=summary.selected;
  if(phase==='ready'||phase==='cell'){
    const row=rows[selection?.row??0];
    return emit('L067 · '+cell+' · '+rows.length+' kayıt',
      row?row.sample_id+' / '+row.group_id+' · '+(summary.finding??'doğru'):'Bu hücrede örnek yok.');
  }
  if(phase==='slice'||!bootstrap)return emit(sliceLabels[config.field]+' · '+summary.support+' kare / '+summary.groupCount+' grup · '+summary.errorCount+' hata',
    'Accuracy '+val(summary.metrics?.accuracy??null)+' · Macro F1 '+val(summary.metrics?.macroF1??null)+
    ' · Bir kare '+(summary.oneFrameEffect===null?'tanımsız':val(summary.oneFrameEffect*100)+' yüzde puanı'));
  const trace=bootstrap.traces[selection?.replicate??0];
  if(phase==='groups')return emit('Tekrar '+(trace.iteration+1)+' · '+trace.draw.length+' grup çekilişi · '+trace.support+' kare',
    trace.draw.join(' / '));
  return emit(metricLabels[bootstrap.metric]+' · %95 ['+(bootstrap.interval?.map(val).join(', ')??'tanımsız')+']',
    bootstrap.valid+'/'+bootstrap.replicates+' geçerli · '+bootstrap.invalid+' tanımsız · '+bootstrap.groupIds.length+
    ' fiziksel grup · '+bootstrap.missingClasses+' eksik sınıflı tekrar');
}

export function errorPanelMarkup(){
  const options=(items,names)=>items.map(id=>'<option value="'+id+'">'+names[id]+'</option>').join('');
  return '<details class="sl-window sl-intake sl-errors" hidden><summary>Hücre, dilim ve grup belirsizliği</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid"><label>Dilim<select name="field" class="sl-select">'+options(sliceFields,sliceLabels)+'</select></label>'+
    '<label>Değer<select name="value" class="sl-select"></select></label>'+
    '<label>En düşük güven<input name="confidence" type="number" min="0" max="1" step="any" required></label>'+
    '<label>Bootstrap<select name="bootstrap" class="sl-select"><option value="true">1.000 grup tekrarı</option><option value="false">Kapalı</option></select></label>'+
    '<label>Metrik<select name="metric" class="sl-select">'+options(bootstrapMetrics,metricLabels)+'</select></label></div>'+
    '<button type="submit" class="sl-controls-button">Hücreyi ve dilimi bağla</button></form>'+
    '<div class="sl-select-grid"><label>Hata kaydı<select name="record" class="sl-select"></select></label>'+
    '<label>Grup tekrarı<input name="replicate" type="number" min="1" max="1000" step="1"></label></div>'+
    '<img class="sl-source-preview" alt="Seçili test karesi" hidden><p class="sl-error-record"></p>'+
    '<button class="sl-controls-button" type="button" name="capture">Yeni çekim taslağı</button></div></details>';
}

export function attachErrorPanel(panel,session,signal){
  const form=panel.querySelector('form'),fields=Object.fromEntries([...form.elements].filter(el=>el.name).map(el=>[el.name,el]));
  const record=panel.querySelector('[name=record]'),replicate=panel.querySelector('[name=replicate]'),photo=panel.querySelector('img');
  const evidence=panel.querySelector('.sl-error-record'),capture=panel.querySelector('[name=capture]');
  let branch,available,choices=[],ids,previewFile,url;
  function setValues(value){
    choices=available?.[fields.field.value]??[];
    if(fields.field.value==='all'&&!choices.length)choices=['all'];
    fields.value.replaceChildren(...choices.map((name,i)=>new Option(name??'Bilinmiyor',String(i))));
    const index=choices.indexOf(value);
    fields.value.value=String(Math.max(0,index));
  }
  function release(){if(url){URL.revokeObjectURL(url);url=null;}photo.removeAttribute('src');photo.hidden=true;}
  signal.addEventListener('abort',release,{once:true});
  fields.field.addEventListener('change',()=>setValues(),{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    session.configureErrors({field:fields.field.value,value:choices[Number(fields.value.value)]??null,
      minConfidence:fields.confidence.valueAsNumber,bootstrap:fields.bootstrap.value==='true',metric:fields.metric.value});
  },{signal});
  record.addEventListener('change',()=>session.select({row:Number(record.value)}),{signal});
  replicate.addEventListener('change',()=>session.select({replicate:replicate.valueAsNumber-1}),{signal});
  capture.addEventListener('click',session.captureErrorDraft,{signal});
  return frame=>{
    if(branch!==frame.snapshot.branch_id){
      branch=frame.snapshot.branch_id;available=frame.fields;
      fields.field.value=frame.config.field;fields.confidence.value=String(frame.config.minConfidence);
      fields.bootstrap.value=String(frame.config.bootstrap);fields.metric.value=frame.config.metric;setValues(frame.config.value);
    }
    const {summary,bootstrap}=frame.result??{};
    const show=frame.snapshot.index>0&&!!summary;
    const all=show?summary.selected:[];
    const key=all.map(row=>row.sample_id).join();
    if(key!==ids){ids=key;record.replaceChildren(...all.map((row,i)=>new Option(row.sample_id,String(i))));}
    record.closest('label').hidden=!all.length;record.value=String(frame.selection?.row??0);
    replicate.closest('label').hidden=!bootstrap||!['groups','interval','publish'].includes(frame.snapshot.type);
    replicate.value=String((frame.selection?.replicate??0)+1);
    capture.disabled=frame.snapshot.state!=='Q08'||frame.historical||!summary?.finding||!!frame.result?.capture;
    const row=all[frame.selection?.row??0];
    const file=row?session.errorImageFile(row,frame.bound.splitVersion):null;
    if(file!==previewFile){
      previewFile=file;release();
      if(file){url=URL.createObjectURL(file);photo.src=url;photo.hidden=false;}
    }
    evidence.textContent=row?row.group_id+' · '+(row.slices.camera??'Kamera yok')+' / '+(row.slices.light??'Işık yok')+
      ' · Güven '+val(row.confidence)+' · '+(file?'Kare bağlı':'Kare bağlı değil')+
      (summary.finding?' · '+summary.checks.join(', '):''):'';
  };
}
