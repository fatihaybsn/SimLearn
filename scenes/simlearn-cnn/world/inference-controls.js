import { classNames } from '../engine/curation.js';
import { valueText as val } from './design.js';

export function inferenceReadout(frame){
  const {snapshot,row,scope,envelope,error,single,historical,metrics,audit}=frame;
  const provenance={live:'Yerel eval',analytic:'Analitik tek kare',analytic_local:'Yerel kare / analitik model',protocol_fixture:'Temsili replay'}[snapshot.provenance];
  const caption=snapshot.scenario_id+' · '+provenance+' / '+snapshot.op_id+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta)=>({caption,text,meta,fault:!!error});
  const vec=values=>'['+values.map(val).join(', ')+']';
  if(error)return emit(error,'Q01 · Test kilitli.');
  if(frame.config.source==='single'){
    if(!single)return emit('Etiketsiz tek kare · S02 analitik geometri veya yerel JPEG/PNG','O31 · Sabit analitik model');
    const {input,decision}=single;
    if(snapshot.type==='source')return emit(input.sourceId+' · RGB '+input.rawSize.join('×'),'O31 · Etiket portu yok');
    if(snapshot.type==='prep')return emit('O05 · CHW '+input.inputShape.join('×'),'İlk değerler '+vec(input.firstValues));
    if(snapshot.type==='forward')return emit('O28 eval · z '+vec(decision.logits),'Gradient kapalı · '+single.weightsVersion);
    return emit('Karar '+classNames[decision.y_pred]+' · p '+vec(decision.p),'Güven '+val(decision.confidence)+' · Etiket portu yok');
  }
  if(snapshot.type==='ready'||snapshot.type==='selection')return emit('Checkpoint '+scope.weightsVersion+
    ' · '+scope.protocolId,'Test kilitli · '+(snapshot.type==='selection'?'E07 ile protokolü dondur':'O26 · Seçim girişi'));
  if(snapshot.type==='sealed'||snapshot.type==='test')return emit(snapshot.type==='sealed'?'E07 · Dondurulmuş protokol, test erişimi açık':'E08 · Test kayıtları doğrulandı',
    envelope.fingerprint);
  if(snapshot.type==='record')return emit(row.sample_id+' · '+row.group_id,row.provenance==='protocol_fixture'?
    row.sourceId+' · Temsili adres / kare bağlı değil':row.sourceId);
  if(snapshot.type==='decision')return emit('Karar '+classNames[row.y_pred]+' · z '+vec(row.logits),
    row.sample_id+' · Güven '+val(row.confidence)+' · '+(row.accepted?'Kabul':'İncele'));
  if(snapshot.type==='truth')return emit('Karar '+classNames[row.y_pred]+' → Gerçek '+classNames[row.y_true]+' · p '+vec(row.p),
    row.sample_id+' · Etiket karar sonrasında bağlandı');
  return emit('Accuracy '+metrics.correct+'/'+metrics.N+' = '+val(metrics.accuracy)+' · '+audit.updates+' güncelleme',
    'E09 · Digest sabit · L064 matris / L066 reliability · '+envelope.payload.protocolId);
}

export function inferencePanelMarkup(){
  return '<details class="sl-window sl-intake sl-inference" hidden><summary>Protokol ve tek kare girdisi</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid"><label>Kaynak<select name="source" class="sl-select">'+
    '<option value="s13">S13 · Doğrudan replay</option><option value="s10">S10 · O19 seçimi</option>'+
    '<option value="single">S02 · Etiketsiz tek kare</option><option value="live">Bağlı yerel test</option></select></label></div>'+
    '<button class="sl-controls-button" type="submit">Deney dalını aç</button></form>'+
    '<div class="sl-select-grid"><button type="button" class="sl-controls-button" name="freeze">Dondur · E07</button>'+
    '<button type="button" class="sl-controls-button" name="test">Testi çalıştır · E08</button></div>'+
    '<div class="sl-select-grid"><label>Test kaydı<select name="record" class="sl-select"></select></label></div>'+
    '<form class="sl-intake-form"><label>Etiketsiz JPEG veya PNG<input type="file" name="image" accept="image/jpeg,image/png" required></label>'+
    '<button type="submit" class="sl-controls-button">Tek kareyi bağla</button></form>'+
    '<p role="status"></p></div></details>';
}

export function attachInferencePanel(panel,session,signal){
  const form=panel.querySelector('.sl-split-form'),upload=panel.querySelector('.sl-intake-form');
  const source=form.elements.namedItem('source'),record=panel.querySelector('[name=record]');
  const seal=panel.querySelector('[name=freeze]'),test=panel.querySelector('[name=test]'),status=panel.querySelector('[role=status]');
  let branch,records,request;
  async function act(work,wait){
    const one={},expected=branch;
    request=one;
    status.textContent=wait;
    try{
      const changed=await work(expected);
      if(!signal.aborted&&request===one)status.textContent=changed?'':'Aktif dal veya hesap adımı değişti.';
    }catch(err){
      if(!signal.aborted&&request===one)status.textContent=err.message;
    }
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();session.configureInference({source:source.value});
  },{signal});
  seal.addEventListener('click',()=>act(session.freezeInference,'Fingerprint hesaplanıyor…'),{signal});
  test.addEventListener('click',()=>act(session.startInferenceTest,'Test satırları doğrulanıyor…'),{signal});
  record.addEventListener('change',()=>session.select(Number(record.value)),{signal});
  upload.addEventListener('submit',event=>{
    event.preventDefault();
    const file=upload.elements.namedItem('image').files[0];
    if(file)act(expected=>session.loadInferenceImage(file,expected),'RGB çözümleniyor…');
  },{signal});
  return frame=>{
    if(branch!==frame.activeBranch){branch=frame.activeBranch;source.value=frame.config.source;status.textContent='';}
    const single=frame.config.source==='single';
    upload.hidden=!single;
    seal.hidden=single;test.hidden=single;
    seal.disabled=frame.snapshot.state!=='Q05'||frame.historical||frame.busy;
    test.disabled=frame.snapshot.state!=='Q06'||frame.historical||frame.busy;
    const key=frame.recordIds.join();
    if(key!==records){records=key;record.replaceChildren(...frame.recordIds.map((id,i)=>new Option(id,String(i))));}
    record.closest('label').hidden=!frame.recordIds.length;
    record.value=String(frame.selection??0);
  };
}
