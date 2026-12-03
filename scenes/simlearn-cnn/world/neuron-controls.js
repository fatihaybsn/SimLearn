import { activationKinds } from '../engine/neuron.js';
import { cellAddress, layers, neuronDefaults } from '../state/neuron-run.js';
import { valueText as val } from './design.js';
import { classNames } from '../engine/curation.js';

export const kinds={relu:'ReLU',leaky_relu:'Leaky ReLU',sigmoid:'Sigmoid',tanh:'Tanh'};
const experiments={neuron:'S03 · Nöron ve eğriler',conv:'S04 · O09 aktivasyon maskesi',
  head:'S07 · Üç sınıflı başlık',init:'S06 · Fan ve başlatma',bn:'L028 · BatchNorm çıkışı'};
const initNames={plan:'S06 katman reçetesi',kaiming:'Kaiming normal',xavier:'Xavier normal',zero:'Sıfır / simetri'};
const values=list=>'['+list.map(val).join(', ')+']';
const shape=dims=>dims.join(' × ');

export function neuronReadout(frame) {
  const {snapshot,config,result,error,selection,historical}=frame;
  const caption=(result?.origin??experiments[config.experiment])+' / '+snapshot.op_id+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta='')=>({caption,text,meta,fault:!!error});
  if (error) return emit(error,'Q01 · Hesap çıkışı bekleniyor.');
  const {type,operand}=snapshot;
  const {dense,map,layer}=result;
  if (type==='ready') return emit(experiments[config.experiment],result.port?.snapshot_id??'İlk işlem için oynat veya tek adım kullan.');
  if (layer) {
    const source=shape(layer.shape)+' · fan-in '+layer.fanIn+' / fan-out '+layer.fanOut;
    const name=initNames[layer.policy];
    if (type==='fans') return emit(source,(layer.shape.length===4?'OIHW · fan-in = (Cᵢₙ/g) × kₕ × k𝑤':'OI · W[çıkış, giriş]'));
    if (type==='draw') {
      const bin=selection?.type==='bin'?layer.binning[selection.i]:null;
      return emit(name+' · Var = '+val(layer.variance)+' · σ = '+val(layer.sigma),
        bin?'Aralık '+values([bin.left,bin.right])+' · '+bin.count+' ağırlık':
          layer.values.length+' ağırlık · gerçekleşen σ '+val(layer.realized)+' · ortalama '+val(layer.mean)+' · seed '+result.weights.seed);
    }
    if (type==='buffers') return emit(layer.bn?'BN γ=1 · β=0 · running μ=0 · running var=1':
      'Dense bias = '+values(layer.bias??[]),'Optimizer adımı 0 · durum boş · '+result.weights.rng+' / '+layer.draws+' uniform çekiliş');
    if (type==='symmetry') return emit('Aynı x → z '+values(result.symmetry.trace.logits)+' → a '+values(result.symmetry.outputs.map(item=>item.a)),
      kinds[config.kind]+' · S03 x vektörü fan-in boyunca tekrarlandı.');
    const bin=selection?.type==='bin'?layer.binning[selection.i]:null;
    return emit(result.weights.version+' · '+name+' · '+source,
      bin?'Seçili aralık '+values([bin.left,bin.right])+' · '+bin.count+' ağırlık':
        'σ '+val(layer.sigma)+' · n='+layer.values.length+' · seed='+result.weights.seed+' · tepkiler '+values(result.symmetry.outputs.map(item=>item.a)));
  }
  if (map && (!dense || ['head-mask','features'].includes(type))) {
    const index=selection?.type==='cell'?selection.i:operand??0;
    const c=map.cells[index];
    const address=cellAddress(map.shape,index);
    if (type==='features') {
      const {channel,values:cells,sum,divisor,mean}=result.reduced[address[1]];
      return emit('h = '+values(dense.features),'Kanal '+channel+' · '+values(cells)+' → '+val(sum)+' / '+divisor+' = '+val(mean));
    }
    if (type==='map-input') return emit('z · NCHW '+shape(map.shape),result.port.snapshot_id+' · '+result.port.weight_version);
    const known=dense||type==='publish'||index<=operand;
    return emit('z'+values(address)+' = '+val(c.z)+(known?' → a = '+val(c.a):' · bekliyor'),
      (known?kinds[c.kind]+' · f′ = '+val(c.slope)+' · gradyan kapısı '+(c.open?'açık':'kapalı'):'Kaynak hücresi hazır')+
      ' · '+result.port.snapshot_id);
  }
  if (dense && (['operands','multiply','accumulate','bias'].includes(type) || config.experiment==='head')) {
    const row=dense.rows[selection?.type==='row'?selection.i:0];
    const title=dense.rows.length>1?classNames[row.index]+' · ':'';
    const meta='W '+dense.rows.length+' × '+dense.features.length+' · x '+values(dense.features)+' · '+dense.weightVersion;
    if (type==='operands') return emit(title+'z = W·x + b',meta+' · W[j] '+values(row.terms.map(term=>term.weight)));
    if (type==='multiply') {
      const t=row.terms[operand];
      return emit(title+val(t.x)+' × '+val(t.weight)+' = '+val(t.product)+' · Σ = '+val(t.running), 'i='+operand+' / j='+row.index+' · '+meta);
    }
    if (type==='accumulate') return emit(title+values(row.terms.map(term=>term.product))+' → Σ '+val(row.subtotal),meta);
    if (type==='bias') return emit(title+val(row.subtotal)+' + ('+val(row.bias)+') = '+val(row.value),meta);
    return emit('logits = '+values(dense.logits),title+val(row.value)+' · '+meta);
  }
  const i=selection?.type==='curve'?selection.i:activationKinds.indexOf(config.kind);
  const c=result.at[i];
  return emit(kinds[c.kind]+' · z='+val(c.z)+' → f(z)='+val(c.a)+(type!=='forward'?' · f′(z)='+val(c.slope):''),
    type==='forward'?(config.sample==='affine'?'L030 · affine nöron çıkışı':'Bağımsız z probu'):
      'g = '+val(c.upstream)+' × '+val(c.slope)+' = '+val(c.gradient)+' · girdi alanı [−6, 6]');
}

const list=items=>Object.entries(items).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('');
export function neuronPanelMarkup() {
  return '<details class="sl-window sl-intake sl-neuron" hidden><summary>Nöron ve başlatma ayarları</summary><div class="sl-intake-body">'+
    '<form class="sl-neuron-form sl-split-form"><div class="sl-select-grid">'+
    '<label>Deney<select class="sl-select" name="experiment">'+list(experiments)+'</select></label>'+
    '<label>Başlık girdisi<select class="sl-select" name="headSource"><option value="fixture">S07 referans hesabı</option><option value="pool">O10 · Yayımlanan S07 GAP probu</option><option value="flow">O10 · Eğitim rotasının S07 GAP çıktısı</option></select></label>'+
    '<label>Aktivasyon<select class="sl-select" name="kind">'+list(kinds)+'</select></label>'+
    '<label>z kaynağı<select class="sl-select" name="sample"><option value="affine">Nöron çıkışı</option><option value="custom">Bağımsız z</option></select></label>'+
    '<label>z<input type="number" name="z" step="any" required></label>'+
    '<label>Leaky α<input type="number" name="alpha" step="any" min="0" max="1" required></label>'+
    '<label>Üst gradyan<input type="number" name="upstream" step="any" required></label>'+
    '<label>Katman<select class="sl-select" name="layer">'+list(Object.fromEntries(layers.map(l=>[l.id,l.id+' · '+shape(l.shape)])))+'</select></label>'+
    '<label>Reçete<select class="sl-select" name="initializer">'+list(initNames)+'</select></label>'+
    '<label>Seed<input type="number" name="seed" min="0" max="4294967295" step="1" required></label>'+
    '<label>Xavier gain<input type="number" name="gain" min="0" step="any" required></label>'+
    '<label>Ağırlık kaynağı<select class="sl-select" name="weightMode"><option value="scratch">Scratch</option><option value="restore">Restore · O26 portu</option><option value="preload">Preload · O20 portu</option></select></label>'+
    '</div><p class="sl-neuron-source"></p><button type="submit" class="sl-controls-button">Deney dalını uygula</button></form>'+
    '<label class="sl-neuron-select">İnceleme<select class="sl-select" name="inspect"></select></label>'+
    '<details class="sl-neuron-probes" hidden><summary>f(z) ve f′(z) karşılaştırması</summary><dl class="sl-evidence"></dl></details></div></details>';
}

export function attachNeuronPanel(panel,session,signal) {
  const form=panel.querySelector('form');
  const inspector=panel.querySelector('[name=inspect]');
  const probes=panel.querySelector('.sl-neuron-probes');
  const probeRows=probes.querySelector('dl');
  const note=panel.querySelector('.sl-neuron-source');
  const field=name=>form.elements.namedItem(name);
  let branch,lastProbe;
  function fields() {
    const e=field('experiment').value;
    const init=e==='init';
    const lock=field('weightMode').value!=='scratch';
    const show=(keys,on)=>keys.forEach(key=>{
      field(key).disabled=!on;
      field(key).closest('label').hidden=!on;
    });
    show(['headSource'],e==='head');
    show(['sample','upstream'],e==='neuron');
    show(['z'],e==='neuron'&&field('sample').value==='custom');
    show(['kind','alpha'],e!=='head');
    show(['layer','initializer','seed'],init&&!lock);
    show(['gain'],init&&!lock&&field('initializer').value==='xavier');
    show(['weightMode'],init);
    note.textContent={neuron:'S03 · Elle verilen W ve b · L030',
      conv:'L029 · Etkin konvolüsyonun yayımlanan tensörü',head:'S07 · L029 ve L033 · Kaynak başlangıç ağırlıkları',
      init:lock?'O20/O26 ağırlık portu gereklidir.':'S06 · OIHW/OI · seçili katman',bn:'L028 · Ana bloklarda BatchNorm sonrası'}[e];
  }
  form.addEventListener('change',fields,{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const values=Object.fromEntries(Object.entries(neuronDefaults).map(([name,value])=>
      [name,typeof value==='number'?field(name).valueAsNumber:field(name).value]));
    session.configureNeuron(values);
  },{signal});
  inspector.addEventListener('change',()=>{
    if (!inspector.value) {session.follow();return;}
    const [type,i]=inspector.value.split('/');
    session.select({type,i:Number(i)});
  },{signal});
  function compared(group) {
    const cell=document.createElement('div');
    const key=document.createElement('dt');
    const output=document.createElement('dd');
    key.textContent='z = '+val(group[0].z);
    output.textContent=group.map(({kind,a,slope})=>kinds[kind]+' '+val(a)+' / '+val(slope)).join(' · ');
    cell.append(key,output);
    return cell;
  }
  return frame=>{
    const {snapshot,config,result,selection,error}=frame;
    if (branch!==snapshot.branch_id) {
      branch=snapshot.branch_id;
      for (const [key,value] of Object.entries(config)) field(key).value=String(value);
      fields();
    }
    const options=[];
    if (result&&!error && snapshot.index>0) {
      if (result.dense&&['operands','multiply','accumulate','bias','publish'].includes(snapshot.type)&&config.experiment==='head') {
        result.dense.rows.forEach(({index})=>options.push(['row/'+index,'j='+index+' · '+classNames[index]]));
      }
      if (result.map&&(!result.dense||['head-mask','features'].includes(snapshot.type))) {
        result.map.cells.forEach((_,i)=>options.push(['cell/'+i,'NCHW '+values(cellAddress(result.map.shape,i))]));
      }
      if (result.layer&&['draw','publish'].includes(snapshot.type)) {
        result.layer.binning.forEach((bin,i)=>options.push(['bin/'+i,values([bin.left,bin.right])+' · '+bin.count]));
      }
      if (result.at&&['forward','slope','publish'].includes(snapshot.type)) activationKinds.forEach((kind,i)=>options.push(['curve/'+i,kinds[kind]]));
    }
    inspector.parentElement.hidden=!options.length;
    const signature=JSON.stringify(options);
    if (signature!==inspector.dataset.options) {
      inspector.dataset.options=signature;
      inspector.replaceChildren(new Option('Etkin adım',''),...options.map(([key,label])=>new Option(label,key)));
    }
    inspector.value=selection?selection.type+'/'+selection.i:'';
    probes.hidden=!(result?.probes&&['slope','publish'].includes(snapshot.type));
    if (!probes.hidden&&result!==lastProbe) {
      lastProbe=result;
      probeRows.replaceChildren(...[...result.probes,result.at].map(compared));
    }
  };
}
