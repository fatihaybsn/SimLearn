import { valueText as val } from './design.js';

export function liveReadout(frame){
  const {snapshot,config,busy,prepared,error,report,progress,selection,historical}=frame;
  const data=snapshot.data,trace=data?.trace;
  const caption='S09 · '+(config.source==='analytic'?'Analitik QA':'Yerel veri')+' / '+snapshot.op_id+
    (historical?' / GEÇMİŞ':'');
  const emit=(text,meta)=>({caption,text,meta,fault:!!error});
  if(error)return emit(error,'Canlı adım yayımlanmadı.');
  if(report)return emit('Accuracy '+report.metrics.correct+'/'+report.metrics.N+' · '+report.audit.updates+' güncelleme',
    'E09 · Digest sabit · '+report.fingerprint);
  if(!data)return emit(progress?'O31 · '+progress.loaded+'/'+progress.total+' kare':'PyTorch CPU · Gerçek CNN adımı',
    busy?'Yerel köprü ve RGB girdileri doğrulanıyor...':'Analitik QA veya bağlı yerel holdout seçin.');
  if(data.fingerprint)return emit(snapshot.type==='evaluated'?'E08 · Test geçişi doğrulandı':
    'E07 · Epoch '+data.best.epoch+' test erişimine açıldı',data.fingerprint);
  if(prepared)return emit('O29 · Aday hesaplandı · Commit için bir adım daha','Yayımlanan step '+data.globalStep+' · θ ve BN aynı sürümde');
  if(trace?.op_id==='O30')return emit('Epoch '+trace.epoch+' · Val CE '+val(trace.valCE)+' · Macro F1 '+val(trace.macroF1),
    'O19 · En iyi epoch '+trace.bestEpoch+' · Sayaç '+trace.badEpochs+' · Test kilitli');
  if(trace){
    const layer=trace.layers[selection??0];
    return emit('Step '+trace.globalStep+' · '+layer.layer_id+' · z '+val(layer.z)+' · CE '+val(trace.loss),
      trace.frame.sample_id+' · ∂L/∂W '+val(trace.gradient)+' · θ '+trace.weight.map(val).join(' → '));
  }
  const {device,dtype,torch}=data.contract.environment;
  return emit('O05 · Train fit · '+data.statistics.countPerChannel+' piksel/kanal',
    device+' · '+dtype+' · PyTorch '+torch+' · Batch '+data.batchSize+' · Test kilitli');
}

export function livePanelMarkup(){
  return '<details class="sl-window sl-intake sl-live" hidden><summary>PyTorch oturumu ve checkpoint</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid"><label>Girdi<select name="source" class="sl-select">'+
    '<option value="analytic">S02 geometrisi · analitik QA</option><option value="local">O04 · Yerel holdout</option></select></label></div>'+
    '<button type="submit" class="sl-controls-button">CPU dalını başlat</button></form>'+
    '<div class="sl-select-grid"><button name="seal" type="button" class="sl-controls-button">Dondur · E07</button>'+
    '<button name="test" type="button" class="sl-controls-button">Testi çalıştır · E08</button>'+
    '<button name="save" type="button" class="sl-controls-button">Checkpoint indir</button>'+
    '<label>Katman<select name="layer" class="sl-select"><option value="0">Conv 1</option><option value="1">Conv 2</option><option value="2">Conv 3</option></select></label></div>'+
    '<form class="sl-intake-form"><label>Resume JSON<input name="resume" type="file" accept=".json,application/json" required></label>'+
    '<button type="submit" class="sl-controls-button">Geri yükle · E14</button></form>'+
    '<p class="sl-live-operands"></p><p role="status"></p></div></details>';
}

export function attachLivePanel(panel,session,signal){
  const form=panel.querySelector('.sl-split-form'),restoreForm=panel.querySelector('.sl-intake-form');
  const source=form.elements.namedItem('source'),layer=panel.querySelector('[name=layer]');
  const seal=panel.querySelector('[name=seal]'),test=panel.querySelector('[name=test]'),save=panel.querySelector('[name=save]');
  const note=panel.querySelector('[role=status]'),operands=panel.querySelector('.sl-live-operands');
  let branch,url;
  function release(){if(url){URL.revokeObjectURL(url);url=null;}}
  signal.addEventListener('abort',release,{once:true});
  form.addEventListener('submit',event=>{event.preventDefault();void session.startLive({source:source.value});},{signal});
  layer.addEventListener('change',()=>session.select(Number(layer.value)),{signal});
  seal.addEventListener('click',()=>void session.sealLive(),{signal});
  test.addEventListener('click',()=>void session.testLive(),{signal});
  save.addEventListener('click',async()=>{
    const selected=branch,file=await session.saveLive();
    if(!file||selected!==branch||signal.aborted)return;
    release();
    url=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='simlearn-cpu-resume-v1.json';link.click();
  },{signal});
  restoreForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const selected=branch,file=restoreForm.elements.namedItem('resume').files[0];
    try{
      const envelope=JSON.parse(await file.text());
      if(selected===branch&&!signal.aborted)await session.restoreLive(envelope);
    }catch(error){if(!signal.aborted&&selected===branch)note.textContent=error.message;}
  },{signal});
  return frame=>{
    if(branch!==frame.activeBranch){branch=frame.activeBranch;source.value=frame.config.source;release();}
    const data=frame.snapshot.data,first=data?.trace?.layers?.[0],waiting=frame.busy||frame.historical||frame.prepared;
    const boundary=data&&['boundary','selected'].includes(data.phase);
    seal.disabled=waiting||!boundary||!!data?.fingerprint;
    test.disabled=waiting||!data?.fingerprint||!!frame.report;
    save.disabled=waiting||!boundary;
    restoreForm.hidden=!data||!!data.fingerprint;
    for(const field of restoreForm.elements)field.disabled=waiting;
    layer.disabled=!first;
    layer.value=String(frame.selection??0);
    note.textContent=frame.error??(frame.busy?'Yerel CPU yanıtı bekleniyor.':'');
    operands.textContent=first?'O09 [0,0,0,0] · X ['+first.inputs.map(val).join(', ')+'] · W ['+
      first.filter.map(val).join(', ')+'] · z '+val(first.z):'';
  };
}
