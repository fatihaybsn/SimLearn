import { valueText as val } from './design.js';

export function transferReadout(frame){
  const {snapshot,result,error,selection,historical}=frame;
  const caption='S11 · ResNet18 planı / '+snapshot.op_id+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta)=>({caption,text,meta,fault:!!error});
  if(error)return emit(error,'Q01');
  const {groups,normalization,phase}=result;
  const items=groups.map(({id,lr,count})=>id+' η '+val(lr)+' · '+count.toLocaleString('tr-TR')).join(' / ');
  if(snapshot.type==='prep')return emit('Kısa kenar '+normalization.short_edge+' → Center crop '+normalization.center_crop+' → CHW',
    'IMAGENET1K_V1 · μ ['+normalization.mean.join(', ')+'] · σ ['+normalization.std.join(', ')+']');
  const layer=result.layers[selection??snapshot.index-2];
  if(layer&&snapshot.index>=2&&snapshot.index<=8)return emit(layer.id+' · '+layer.input.join('×')+' → '+layer.output.join('×'),
    layer.path+' · '+(layer.trainable?'Eğitilebilir ağırlıklar':'Frozen'));
  return emit('Faz '+phase+' · 512×3 + 3 = '+result.head,items+' · BN affine ve running sabit');
}

export function transferPanelMarkup(){
  return '<details class="sl-window sl-intake sl-transfer" hidden><summary>Transfer fazı ve resmi ağırlıklar</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid"><label>Faz<select name="phase" class="sl-select">'+
    '<option value="1">1 · Head-only</option><option value="2">2 · Layer4 non-BN</option></select></label></div>'+
    '<button type="submit" class="sl-controls-button">Plan dalını aç</button></form>'+
    '<div class="sl-select-grid"><label>Katman<select name="layer" class="sl-select"></select></label></div>'+
    '<button type="button" class="sl-controls-button" name="weights">Ağırlığı doğrula</button>'+
    '<div class="sl-select-grid"><label>CPU girdi<select name="source" class="sl-select"><option value="analytic">S02 · Analitik QA</option>'+
    '<option value="local">O04 · Yerel holdout</option></select></label></div>'+
    '<button type="button" class="sl-controls-button" name="run">ResNet18 CPU dalını başlat</button>'+
    '<p role="status"></p></div></details>';
}

export function attachTransferPanel(panel,session,navigation,signal){
  const form=panel.querySelector('form'),phase=form.elements.namedItem('phase');
  const layer=panel.querySelector('[name=layer]'),status=panel.querySelector('[role=status]');
  const verify=panel.querySelector('[name=weights]'),run=panel.querySelector('[name=run]');
  let branch,key;
  form.addEventListener('submit',event=>{event.preventDefault();session.configureTransfer({phase:Number(phase.value)});},{signal});
  layer.addEventListener('change',()=>session.select(Number(layer.value)),{signal});
  verify.addEventListener('click',async()=>{
    status.textContent='O20 · Resmi SHA-256 doğrulanıyor…';
    try{
      const file=await session.checkTransferWeights();
      if(!signal.aborted)status.textContent=file.available?file.id+' · '+file.sha256:file.error;
    }catch(err){if(!signal.aborted)status.textContent=err.message;}
  },{signal});
  run.addEventListener('click',()=>{
    const source=panel.querySelector('[name=source]').value;
    void session.startTransfer(source);navigation.focus();
  },{signal});
  return frame=>{
    if(branch!==frame.snapshot.branch_id){branch=frame.snapshot.branch_id;phase.value=String(frame.config.phase);}
    const visible=Math.max(0,Math.min(frame.snapshot.index-1,frame.result?.layers.length??0));
    if(key!==visible){
      key=visible;
      layer.replaceChildren(...Array.from({length:visible},(_,i)=>new Option(frame.result.layers[i].id,String(i))));
    }
    layer.closest('label').hidden=visible===0;
    layer.value=String(frame.selection??Math.max(0,visible-1));
  };
}
