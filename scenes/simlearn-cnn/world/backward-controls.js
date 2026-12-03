import { backwardDefaults, backwardProbe } from '../state/backward-run.js';
import { valueText as val } from './design.js';

const vector=(xs,max=8)=>'['+xs.slice(0,max).map(val).join(', ')+(xs.length>max?', …':'')+']';
const inputs={s07:'S07 · Kaynak L039',linked:'L039 · Yayımlanan O14'};
const labels={none:'Tümü açık',head:'O07 başlığı',conv1:'Conv 1',conv2:'Conv 2',conv3:'Conv 3',
  'conv3-depthwise':'Conv 3 · Depthwise','conv3-pointwise':'Conv 3 · Pointwise'};

export function backwardReadout(frame) {
  const {snapshot,result,error,historical}=frame;
  const caption=snapshot.scenario_id+' · Ters geçiş / O16'+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta='')=>({caption,text,meta,fault:!!error});
  if (error) return emit(error,frame.stale?'L043 · Önceki gradyan geçersiz.':'Q01 · Eşleşen train cache bekleniyor.');
  const source='L039 '+result.port.snapshot_id+' · '+snapshot.weight_version;
  const {dense}=result;
  switch(snapshot.type) {
    case 'ready':
      return emit('dlogits '+vector(result.port.values)+' → O16',source);
    case 'dense':
      return emit('dh = Wᵀ · dlogits = '+vector(dense.dx.values),'dW = dlogits ⊗ h · '+vector(dense.dw.values)+' · dc '+vector(dense.db.values));
    case 'gap': {
      const spread=result.spread??result.gap;
      return emit('GAP: dh → dA / kanal alanı · '+vector(spread.values),
        spread.shape.join(' × ')+' · Eş ağırlıklı dağıtım, ardından varsa MaxPool scatter');
    }
    case 'mask': {
      const masked=result.dZ??result.blocks[0].dReLU;
      return emit('ReLU: dZ = dA · 1[Z > 0] · '+vector(masked.values),masked.shape.join(' × ')+' · Negatif ve sıfır girişte kapalı');
    }
    case 'bn': {
      const block=result.blocks[frame.selection?.conv??0]??result.blocks.at(-1);
      return emit(block.id+' · dγ '+vector(block.bn.dgamma)+' · dβ '+vector(block.bn.dbeta),'O11 train cache · dX '+vector(block.bn.dx));
    }
    case 'kernel':
    case 'input': {
      const probe=backwardProbe(frame);
      const index=probe.selection.address.join(',');
      const name=probe.kind==='dk'?'dK':'dX';
      const prefix=probe.id+' · '+name+'['+index+']';
      const term=probe.rows[probe.selection.term];
      if (term) return emit(prefix+' · dZ'+vector(term.out)+' '+val(term.grad)+' × '+val(term.operand)+' = '+val(term.product),
        (term.padded?'Padding':'Girdi '+vector(term.input))+' · Pencere toplamı '+val(probe.sum)+' · '+source);
      const sums=probe.rows.slice(0,4).map(row=>val(row.grad)+' × '+val(row.operand));
      return emit(prefix+' = '+(sums.length?sums.join(' + '):'0')+(probe.rows.length>4?' + …':'')+' = '+val(probe.sum),
        probe.rows.length+' pencere · '+(name==='dK'?'Paylaşılan ağırlık katkıları':'Girdi scatter-add')+' · '+source);
    }
    case 'clip': {
      const frozen=result.clip.gradients.filter(row=>row.frozen).map(row=>row.id);
      return emit('‖g‖₂ = '+val(result.clip.norm)+' · Clip ölçeği '+val(result.clip.factor),
        frozen.length?'Dondurulan θ: '+frozen.join(', ')+' · dX zinciri açık':'Güncellemeye aday '+result.clip.gradients.length+' parametre tensörü');
    }
    case 'publish':
      return emit('L043 · '+result.clip.gradients.filter(row=>!row.frozen).length+' gradyan tensörü hazır',
        snapshot.snapshot_id+' · '+source+' · Girdi dX '+result.dx.shape.join(' × '));
  }
}

const options=entries=>Object.entries(entries).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('');
export function backwardPanelMarkup() {
  return '<details class="sl-window sl-intake sl-backward" hidden><summary>Ters geçiş ve gradyan seçimi</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid">'+
    '<label>Girdi<select class="sl-select" name="source">'+options(inputs)+'</select></label>'+
    '<label>Freeze<select class="sl-select" name="freezeLayer">'+options(labels)+'</select></label>'+
    '<label>Global ‖g‖₂ sınırı<input type="number" name="maxNorm" step="any" min="0" required></label>'+
    '</div><p>0: clipping kapalı. Freeze, parametre güncellemesini kapatır.</p><button type="submit" class="sl-controls-button">Deney dalını uygula</button></form>'+
    '<div class="sl-select-grid sl-backward-probe"><label>Katman<select class="sl-select" name="conv"></select></label>'+
    '<label>Gradyan<select class="sl-select" name="kind"><option value="dk">Ağırlık dK</option><option value="dx">Girdi dX</option></select></label>'+
    Array.from({length:4},(_,i)=>'<label><span data-axis="'+i+'"></span><select class="sl-select" name="a'+i+'"></select></label>').join('')+
    '</div></div></details>';
}

export function attachBackwardPanel(panel,session,signal) {
  const form=panel.querySelector('form'),controls=panel.querySelector('.sl-backward-probe');
  const field=name=>form.elements.namedItem(name);
  const select=name=>controls.querySelector('[name='+name+']');
  let branch, latestSelection;
  form.addEventListener('submit',event=>{
    event.preventDefault();
    session.configureBackward(Object.fromEntries(Object.entries(backwardDefaults).map(([name,value])=>
      [name,typeof value==='number'?field(name).valueAsNumber:field(name).value])));
  },{signal});
  controls.addEventListener('change',event=>{
    const {name,value}=event.target;
    if (!latestSelection) return;
    if (name==='conv'||name==='kind') session.select({[name]:name==='conv'?Number(value):value,address:[0,0,0,0]});
    else {
      const address=[...latestSelection.address];
      address[Number(name.slice(1))]=Number(value);
      session.select({address});
    }
  },{signal});
  return frame=>{
    if (branch!==frame.snapshot.branch_id) {
      branch=frame.snapshot.branch_id;
      for (const [name,value] of Object.entries(frame.config)) field(name).value=String(value);
    }
    controls.hidden=!!frame.error||!frame.result;
    if (controls.hidden) return;
    const {selection,tensor}=backwardProbe(frame);
    latestSelection=selection;
    const ids=frame.result.convs.map(({id})=>id);
    const conv=select('conv');
    if (conv.dataset.ids!==ids.join()) {
      conv.dataset.ids=ids.join();
      conv.replaceChildren(...ids.map((id,i)=>new Option(id,String(i))));
    }
    conv.value=String(selection.conv);
    select('kind').value=selection.kind;
    tensor.shape.forEach((count,i)=>{
      const axis=select('a'+i);
      if (axis.options.length!==count) axis.replaceChildren(...Array.from({length:count},(_,j)=>new Option(String(j),String(j))));
      axis.value=String(selection.address[i]);
      controls.querySelector('[data-axis="'+i+'"]').textContent=(selection.kind==='dk'?['Filtre O','Kanal I','Satır U','Sütun V']:['Örnek N','Kanal C','Satır H','Sütun W'])[i];
    });
  };
}
