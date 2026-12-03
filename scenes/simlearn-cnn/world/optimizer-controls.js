import { optimizerDefaults } from '../state/optimizer-run.js';
import { valueText as val } from './design.js';

export const meth={sgd:'SGD',momentum:'Momentum',adam:'Adam',adamw:'AdamW'};
const experiments={moments:'S08 · Optimizer anları',quadratic:'S08 · Kuadratik LR',schedule:'LR zaman planı',micro:'S07 · Güncelle ve yeniden çalıştır'};
const scheduleNames={constant:'Sabit',linear_cosine:'Warm-up → cosine',plateau:'Val plateau'};
const vector=xs=>'['+xs.map(val).join(', ')+']';

export function optimizerSelection(frame) {
  const {result,snapshot,selection}=frame;
  if(result.moments) {
    const method=selection?.method??'sgd';
    return {method,row:result.moments[method][snapshot.operand??(snapshot.type==='publish'?1:0)]};
  }
  if(result.quadratic) {
    const i=selection?.index??0, curve=result.quadratic[i];
    return {index:i,curve,row:curve.steps[snapshot.operand??(snapshot.type==='publish'?2:0)]};
  }
  if(result.schedule) return {row:result.schedule[snapshot.operand??(snapshot.type==='publish'?result.schedule.length-1:0)]};
  const param=selection?.param??'K',index=selection?.index??0;
  const trace=result.candidate.traces.find(row=>row.id===param);
  return {param,index,trace,row:trace.records?.[index]};
}

export function optimizerReadout(frame) {
  const {snapshot,config,result,error,historical}=frame;
  const caption=snapshot.scenario_id+' · '+(snapshot.scenario_id==='S10'?'Temsili kayıt':'Analitik örnek')+' / O17'+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta='')=>({caption,text,meta,fault:!!error});
  if(error) return emit(error,frame.stale?'L045 · Önceki ağırlık yayını geçersiz.':'Q01 · Girdi ve reçeteyi denetleyin.');
  const info=optimizerSelection(frame),row=info.row;
  if(snapshot.type==='ready') return emit(experiments[config.experiment],
    result.next?'L043 '+result.gradient.snapshot_id+' · θ '+result.initial.version:'Kaynak reçetesi · O17');
  if(result.schedule) return emit(scheduleNames[config.scheduler]+' · '+row.unit+' '+(row.epoch??row.index)+' · η = '+val(row.lr??row.value),
    row.kind==='plateau'?(result.valSnapshot?'L055 '+result.valSnapshot+' · ':'S10 ')+'val CE '+val(row.value)+' · En iyi '+val(row.best)+
      ' · Sayaç '+row.bad+' · '+row.version:row.phase+' · taban η '+val(row.base));
  if(result.quadratic) return emit('η='+val(info.curve.lr)+' · θ '+val(row.weight)+' → '+val(row.next),
    'L=θ²/2 · g=θ='+val(row.raw)+' · Lᵧₑₙᵢ='+val(row.next**2/2)+' · adım '+row.t);
  if(['forward','loss','publish'].includes(snapshot.type)&&result.next) {
    return emit(snapshot.type==='forward'?'L045 · h '+vector(result.h)+' · logits '+vector(result.updated.logits):
      'CE '+val(result.original.loss)+' → '+val(result.loss.rows[0].loss)+' · Sınıf '+result.original.prediction+' → '+result.loss.rows[0].prediction,
      result.initial.version+' → '+result.next.version+' · Aynı S07 girdisi');
  }
  if(!row) return emit(info.param+'['+info.index+'] · Freeze açık',result.initial.version);
  const title=result.moments?meth[info.method]:info.param+'['+info.index+']';
  if(snapshot.type==='gradient') return emit(title+' · g = '+val(row.raw),
    'θ='+val(row.weight)+' · η='+val(row.lr)+(result.next?' · L043 '+result.gradient.snapshot_id:' · S08 sabit g'));
  if(snapshot.type==='moments') return emit(title+' · m '+val(row.oldM)+' → '+val(row.m)+' · v '+val(row.oldV)+' → '+val(row.v),
    'm̂ '+val(row.mHat)+' · v̂ '+val(row.vHat)+' · t='+row.t);
  return emit(title+' · θ '+val(row.weight)+' + ('+val(row.delta)+') = '+val(row.next),
    'η='+val(row.lr)+' · g='+val(row.gradient)+' · m̂='+val(row.mHat)+' · v̂='+val(row.vHat)+
    ' · λθ='+val(row.coupled)+' · ayrık ηλθ='+val(row.decoupled)+(snapshot.type==='commit'?' · L045 '+result.next.version:''));
}

const options=items=>Object.entries(items).map(([id,text])=>'<option value="'+id+'">'+text+'</option>').join('');
export function optimizerPanelMarkup() {
  return '<details class="sl-window sl-intake sl-optimizer" hidden><summary>Optimizer ve LR ayarları</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid">'+
    '<label>Deney<select class="sl-select" name="experiment">'+options(experiments)+'</select></label>'+
    '<label>Girdi<select class="sl-select" name="source"><option value="reference">S07 · Kaynak L043</option><option value="linked">L043 · Yayımlanan O16</option></select></label>'+
    '<label>Yöntem<select class="sl-select" name="method">'+options(meth)+'</select></label>'+
    '<label>η<input type="number" name="lr" min="0" step="any" required></label>'+
    '<label>Weight decay λ<input type="number" name="weightDecay" min="0" step="any" required></label>'+
    '<label>Plan<select class="sl-select" name="scheduler">'+options(scheduleNames)+'</select></label>'+
    '<label>Val kaydı<select class="sl-select" name="valSource"><option value="s10">S10 · Kaynak replay</option><option value="o19">L055 · Yayımlanan O19</option></select></label>'+
    '<label>Zaman birimi<select class="sl-select" name="unit"><option value="step">Optimizer adımı</option><option value="epoch">Epoch</option></select></label>'+
    '</div><button type="submit" class="sl-controls-button">Deney dalını uygula</button></form>'+
    '<div class="sl-select-grid"><label>İnceleme<select class="sl-select" name="probe"></select></label>'+
    '<label>Eleman<select class="sl-select" name="index"></select></label></div></div></details>';
}
export function attachOptimizerPanel(panel,session,signal) {
  const form=panel.querySelector('form'),probe=panel.querySelector('[name=probe]'),index=panel.querySelector('[name=index]');
  const field=name=>form.elements.namedItem(name);
  let branch,frame;
  function fields(){
    const e=field('experiment').value;
    for(const [name,on] of Object.entries({source:e==='micro',method:e==='micro',weightDecay:e==='micro',
      lr:e==='micro'||e==='schedule',scheduler:e==='schedule',unit:e==='schedule'&&field('scheduler').value!=='plateau',
      valSource:e==='schedule'&&field('scheduler').value==='plateau'})){
      field(name).disabled=!on;field(name).closest('label').hidden=!on;
    }
  }
  form.addEventListener('change',fields,{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    session.configureOptimizer(Object.fromEntries(Object.entries(optimizerDefaults).map(([name,value])=>
      [name,typeof value==='number'?field(name).valueAsNumber:field(name).value])));
  },{signal});
  probe.addEventListener('change',()=>{
    if(frame.result.moments) session.select({method:probe.value});
    else if(frame.result.quadratic) session.select({index:Number(probe.value)});
    else session.select({param:probe.value,index:0});
  },{signal});
  index.addEventListener('change',()=>session.select({param:probe.value,index:Number(index.value)}),{signal});
  return next=>{
    frame=next;
    if(branch!==frame.snapshot.branch_id){
      branch=frame.snapshot.branch_id;
      for(const[name,value] of Object.entries(frame.config)) field(name).value=String(value);
      fields();
    }
    const result=frame.error?null:frame.result;
    const choices=result?.moments?Object.entries(meth):result?.quadratic?result.quadratic.map(({lr},i)=>[String(i),'η='+val(lr)]):
      result?.next?result.candidate.traces.map(({id,layer})=>[id,layer+' · '+id]):[];
    const key=JSON.stringify(choices);
    if(probe.dataset.key!==key){probe.dataset.key=key;probe.replaceChildren(...choices.map(([id,title])=>new Option(title,id)));}
    probe.closest('label').hidden=!choices.length;
    index.closest('label').hidden=!result?.next;
    if(!choices.length) return;
    const picked=optimizerSelection(frame);
    probe.value=picked.method??picked.param??String(picked.index);
    if(result?.next){
      const count=result.params[picked.param].values.length;
      if(index.options.length!==count) index.replaceChildren(...Array.from({length:count},(_,i)=>new Option(String(i),String(i))));
      index.value=String(picked.index);
    }
  };
}
