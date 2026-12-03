import { validationDefaults } from '../state/validation-run.js';
import { valueText as val } from './design.js';

export function validationReadout(frame){
  const {snapshot,config,result,error,selection,historical}=frame;
  const caption=snapshot.scenario_id+' · '+(config.source==='s10'?'Temsili epoch kaydı':'Dondurulmuş val')+
    ' / '+snapshot.op_id+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta)=>({caption,text,meta,fault:!!error});
  if(error)return emit(error,'Q01 · O30 yetkili val girdisini bekliyor. Test kilitli.');
  const row=result.epochs[selection??snapshot.operand??0];
  const {report,selection:decision,lr}=row;
  const locked='Test kilitli · '+report.snapshot.version;
  if(snapshot.type==='ready')return emit(config.source==='s10'?'S10 · Epoch replay':'O30 · Eval / no-grad doğrulama',
    'min_delta '+val(config.minDelta)+' · patience '+config.patience+' · Test kilitli');
  if(snapshot.type==='calibration'||snapshot.type==='publish'&&!decision)return emit('L053 · '+report.rows.length+' bağımsız kalibrasyon satırı',locked);
  if(snapshot.type==='val')return emit('Epoch '+report.epoch+' · Val CE '+val(report.val_ce)+' · Macro F1 '+val(report.val_macro_f1),
    report.baseline?'Çoğunluk baseline F1 '+val(report.baseline.macroF1)+' · '+locked:
      'Temsili train CE '+val(report.train_ce)+' · '+locked);
  const visible=snapshot.type==='publish'?result.selection:decision;
  return emit((visible.stop?'Dur · Epoch '+visible.epoch:'Epoch '+visible.epoch)+' · En iyi epoch '+visible.best.epoch+
    ' · Sayaç '+visible.badEpochs+'/'+config.patience,
    visible.best.snapshot.version+' · Macro F1 '+val(visible.best.score)+' · Plateau η '+
    val((snapshot.type==='publish'?result.epochs.at(-1).lr:lr).lr)+' · Test kilitli');
}

export function validationPanelMarkup(){
  return '<details class="sl-window sl-intake sl-validation" hidden><summary>Val yürütümü ve seçim ayarları</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid">'+
    '<label>Kaynak<select class="sl-select" name="source"><option value="s10">S10 epoch replay</option><option value="linked">O27/O28 yayımlanan val</option></select></label>'+
    '<label>Val amacı<select class="sl-select" name="purpose"><option value="selection">Seçim</option><option value="calibration">Bağımsız kalibrasyon</option></select></label>'+
    '<label>Epoch<input name="epoch" type="number" min="1" step="1" required></label>'+
    '<label>Epoch zinciri<select class="sl-select" name="continuation"><option value="false">Yeni seçim</option><option value="true">Önceki seçimi sürdür</option></select></label>'+
    '<label>Min delta<input name="minDelta" type="number" min="0" step="any" required></label>'+
    '<label>Patience<input name="patience" type="number" min="0" step="1" required></label>'+
    '</div><button type="submit" class="sl-controls-button">Deney dalını uygula</button></form>'+
    '<div class="sl-select-grid"><label>Epoch incele<select class="sl-select" name="inspect"></select></label></div></div></details>';
}

export function attachValidationPanel(panel,session,signal){
  const form=panel.querySelector('form'),inspect=panel.querySelector('[name=inspect]');
  const field=name=>form.elements.namedItem(name);
  let branch;
  function fields(){
    const linked=field('source').value==='linked';
    if(!linked)field('purpose').value='selection';
    for(const name of ['purpose','epoch','continuation']){field(name).disabled=!linked;field(name).closest('label').hidden=!linked;}
  }
  form.addEventListener('change',fields,{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    session.configureValidation(Object.fromEntries(Object.entries(validationDefaults).map(([name,value])=>
      [name,typeof value==='number'?field(name).valueAsNumber:typeof value==='boolean'?field(name).value==='true':field(name).value])));
  },{signal});
  inspect.addEventListener('change',()=>session.select(Number(inspect.value)),{signal});
  return frame=>{
    if(branch!==frame.snapshot.branch_id){
      branch=frame.snapshot.branch_id;
      for(const [name,value] of Object.entries(frame.config))field(name).value=String(value);
      fields();
    }
    const seen=frame.error?0:(frame.snapshot.operand??-1)+1;
    const key=frame.snapshot.branch_id+'/'+seen;
    if(inspect.dataset.key!==key){
      inspect.dataset.key=key;
      inspect.replaceChildren(...Array.from({length:seen},(_,i)=>new Option('Epoch '+frame.result.epochs[i].report.epoch,String(i))));
    }
    inspect.closest('label').hidden=seen===0;
    inspect.value=String(frame.selection??seen-1);
  };
}
