import { serializeBundle } from '../engine/checkpoint.js';
import { checkpointField, checkpointValue } from './checkpoint-view.js';

export function checkpointReadout(frame){
  const {snapshot,config,result,error,selection,historical,best}=frame;
  const caption='S14 · Analitik / '+snapshot.op_id+
    (historical?' / GEÇMİŞ':'');
  const emit=(text,meta)=>({caption,text,meta,fault:!!error});
  if(error)return emit(error,'Q01 · O26 girdi bekliyor');
  if(config.experiment==='inference'){
    const tag=result.bundle.payload.reference;
    const linked=best?' · L058 seçimi '+best.snapshot.version:'';
    return emit(snapshot.type==='ready'?'Çıkarım paketi · '+tag:
      'θ + BN + sabit karar politikası · '+tag,
      snapshot.index>=2?result.bundle.fingerprint+' · Test kilitli':'O26 · Test kilitli'+linked);
  }
  if(snapshot.type==='ready'||snapshot.type==='capture')return emit('Epoch 3 · Global step 66',
    'θ, BN, AdamW, scheduler, seçim, sampler ve ayrı RNG durumları');
  if(snapshot.type==='serialize'||snapshot.type==='restore')return emit(snapshot.type==='restore'?'E14 · Sözleşme doğrulandı':'Resume JSON hazır',
    result.resume.fingerprint);
  if(snapshot.type==='sampler')return emit('L060 · '+result.continued.observed_batch_ids.join(' / '),'O15 · Sonraki epoch 4 · Başlangıç konumu 0');
  const {name,equal}=result.fields[selection??0];
  return emit(checkpointField(name)+' · '+checkpointValue(name,result.uninterrupted[name])+
    (equal?' = ':' ≠ ')+checkpointValue(name,result.continued[name]),
    'Epoch 4 · Step 67'+(snapshot.index>=6?' · '+result.fields.filter(row=>row.equal).length+'/'+result.fields.length+' alan eşleşti':''));
}

export function checkpointPanelMarkup(){
  return '<details class="sl-window sl-intake sl-checkpoint" hidden><summary>Checkpoint dosyası ve alanlar</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid"><label>Deney<select class="sl-select" name="experiment">'+
    '<option value="resume">S14 · Sürdürme</option><option value="inference">Çıkarım paketi</option></select></label></div>'+
    '<button type="submit" class="sl-controls-button">Deney dalını aç</button></form>'+
    '<div class="sl-select-grid"><label>Karşılaştırılan alan<select class="sl-select" name="inspect"></select></label></div>'+
    '<button type="button" class="sl-controls-button" name="download">JSON indir</button>'+
    '<form class="sl-intake-form"><label>Resume JSON<input name="checkpoint" type="file" accept=".json,application/json" required></label>'+
    '<button type="submit" class="sl-controls-button">Geri yükle · E14</button></form>'+
    '<p role="status" class="sl-checkpoint-status"></p></div></details>';
}

export function attachCheckpointPanel(panel,session,signal){
  const config=panel.querySelector('.sl-split-form'),upload=panel.querySelector('.sl-intake-form');
  const experiment=config.elements.namedItem('experiment'),inspect=panel.querySelector('[name=inspect]');
  const download=panel.querySelector('[name=download]'),status=panel.querySelector('[role=status]');
  let branch,url,fileKey,pending=null;
  function release(){if(url){ URL.revokeObjectURL(url);url=null; }}
  signal.addEventListener('abort',release,{once:true});
  config.addEventListener('submit',event=>{event.preventDefault();session.configureCheckpoint({experiment:experiment.value});},{signal});
  inspect.addEventListener('change',()=>session.select(Number(inspect.value)),{signal});
  download.addEventListener('click',()=>{
    const file=session.checkpointFile();
    if(!file)return;
    release();
    url=URL.createObjectURL(new Blob([serializeBundle(file)],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;link.download=file.format.split('.')[1].replace('/','-')+'.json';link.click();
  },{signal});
  upload.addEventListener('submit',async event=>{
    event.preventDefault();
    const file=upload.elements.namedItem('checkpoint').files[0];
    if(!file)return;
    const request={}, expected=branch;
    pending=request;status.textContent='SHA-256 doğrulanıyor…';
    try{
      const ok=await session.loadCheckpoint(await file.text(),expected);
      if(!signal.aborted&&pending===request)status.textContent=ok?'E14 · Checkpoint doğrulandı.':'Aktif dal değişti.';
    }catch(error){
      if(!signal.aborted&&pending===request)status.textContent=error.message;
    }
  },{signal});
  return frame=>{
    if(branch!==frame.activeBranch){branch=frame.activeBranch;experiment.value=frame.config.experiment;status.textContent='';}
    const enabled=frame.config.experiment==='resume'&&frame.snapshot.index>=5&&!frame.error;
    inspect.closest('label').hidden=!enabled;
    if(enabled&&!inspect.options.length){
      inspect.replaceChildren(...frame.result.fields.map(({name},i)=>new Option(checkpointField(name),String(i))));
    }
    inspect.value=String(frame.selection??0);
    const file=session.checkpointFile();
    if(fileKey!==file?.fingerprint){release();fileKey=file?.fingerprint;}
    download.disabled=!file;
  };
}
