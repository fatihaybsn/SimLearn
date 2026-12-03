import { backboneDefaults, backboneLayerProbe, backboneProbe } from '../state/backbone-run.js';
import { valueText as val } from './design.js';

const vector=xs=>'['+xs.map(val).join(', ')+']';
const shape=xs=>xs.join(' × ');
const integer=new Intl.NumberFormat('tr-TR');

export function backboneReadout(frame) {
  const {snapshot,result,error,historical}=frame;
  const caption=(result?.rgb?.provenance??'S06 · Analitik örnek')+' / '+snapshot.op_id+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta='')=>({caption,text,meta,fault:!!error});
  if (error) return emit(error,frame.stale?'Yayımlanan GAP ve cache geçersiz.':'Q01 · Gerekli giriş veya topoloji bekleniyor.');
  const {plan,residual,comparison,forward,rgb,init}=result;
  const probe=backboneProbe(frame);
  const count=integer.format.bind(integer);
  const costs=count(plan.parameters)+' parametre · '+count(plan.macs)+' conv/dense MAC / örnek';
  const source=forward?'L017 '+rgb.snapshot_id+' · '+(init?'L025 '+init.snapshot_id:forward.weightVersion):'L020 · S06 kaynak planı';
  switch (snapshot.type) {
    case 'ready':
      return emit('CHW '+shape(plan.input)+' → üç blok → GAP → 3 logit',costs);
    case 'topology':
      return emit(plan.blocks.map(b=>shape(b.output)).join(' → '),costs+' · '+count(plan.activationElements)+' aktivasyon elemanı / örnek');
    case 'comparison':
      return emit(comparison.cin+'→'+comparison.cout+' · '+count(comparison.standard)+' standart / '+count(comparison.separable)+' ayrılabilir',
        'Depthwise '+comparison.depthwise+' + pointwise '+count(comparison.pointwise)+' · Aynı uzamsal çözünürlük');
    case 'residual':
      return emit((residual.projection?'P(x)':'x')+' '+vector(residual.shortcut.values)+' + F(x) '+vector(residual.branch.values)+' = '+vector(residual.values),
        residual.projection?'1×1 projeksiyon · K=[1], stride [1, 2] · '+shape(residual.skip.shape)+' → '+shape(residual.shape):
          'Özdeş kestirme · Aynı NCHW şekli · Aktivasyon öncesi');
    case 'input':
      return emit('L017 · NCHW '+shape(rgb.batch.X.shape),source+' · '+rgb.batch.sample_refs.map(x=>x.sample_id).join(', '));
    case 'layer': {
      const layer=backboneLayerProbe(frame);
      const tap=layer.window?.channels[0]?.terms[0];
      const detail=tap?'X '+val(tap.x)+' × K '+val(tap.k)+' · toplam '+val(layer.value):
        layer.pool?'Pencere kazananı ['+layer.pool.winner.hw.join(', ')+']':
        layer.cell?'x '+val(layer.cell.x??layer.cell.z)+' → '+val(layer.value):'Aynı örnek ve ağırlık sürümü';
      return emit('Blok '+(layer.block+1)+' · '+layer.name+' · '+shape(layer.input.shape)+' → '+shape(layer.output.shape),
        layer.sample.sample_id+' · ['+layer.coord.join(', ')+'] = '+val(layer.value)+' · '+detail);
    }
    case 'block': {
      const {coord,cache,value,rf}=probe;
      const stats=rf.input.realCount+'/'+rf.input.theoreticalCount+' giriş konumu';
      if (!cache) return emit(probe.plan.id+' · CHW '+shape(probe.plan.output),'Forward bekliyor · RF '+stats);
      let origin=probe.index;
      for (const pool of [...cache.pools].reverse()) origin=pool.records[origin].winner.index;
      const norm=cache.norm.cells[origin], activation=cache.activation.cells[origin];
      return emit(probe.plan.id+' · NCHW '+vector(coord)+' = '+val(value)+' · RF '+stats,
        'Conv '+val(norm.x)+' → BN '+val(norm.y)+' → ReLU '+val(activation.a)+
        (cache.pools.length?' → Max '+val(value):'')+' · '+cache.revision);
    }
    case 'gap': {
      const record=forward.gap.records[probe.address.n*plan.dense.input+probe.address.c];
      if (!record) return emit('L034 · GAP NC '+shape(forward.gap.dense.shape),source);
      return emit('L034 · GAP '+vector(record.coord.slice(0,2))+' = '+val(record.sum)+' / '+record.count+' = '+val(record.value),source);
    }
    case 'head':
      return emit('O07 · logits = '+vector(forward.heads[probe.address.n].logits),
        forward.samples[probe.address.n].sample_id+' · '+forward.weightVersion+' · W 3 × '+plan.dense.input);
    case 'publish':
      return emit(forward?'L034 · GAP '+shape(forward.gap.dense.shape)+' · O07 '+vector(forward.heads[probe.address.n].logits):
        'O12 · '+costs,forward?forward.revision+' · '+source+(forward.pending?' · BN adayları hazır':' · Eval BN sabit'):
        'L020 · '+snapshot.snapshot_id+' · RF '+probe.rf.input.realCount+'/'+probe.rf.input.theoreticalCount);
  }
}

export function backbonePanelMarkup() {
  return '<details class="sl-window sl-intake sl-backbone" hidden><summary>Topoloji ve tensor seçimi</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid">'+
    '<label>Deney<select class="sl-select" name="experiment"><option value="plan">S06 · Plan</option><option value="forward">O28 · İleri geçiş</option></select></label>'+
    '<label>Girdi kenarı<input type="number" name="resolution" min="8" max="256" step="1" required></label>'+
    '<label>Son konvolüsyon<select class="sl-select" name="variant"><option value="standard">Standart</option><option value="separable">Depthwise + pointwise</option></select></label>'+
    '<label>İlk pooling<select class="sl-select" name="downsample"><option value="early">1. blokta</option><option value="later">2. bloğa ertele</option></select></label>'+
    '<label>Residual probu<select class="sl-select" name="shortcut"><option value="identity">Özdeş</option><option value="projection">1×1 projeksiyon</option></select></label>'+
    '<label>Ağırlık kaynağı<select class="sl-select" name="weights"><option value="linked">L025 · Yayımlanan O13</option><option value="scratch">O13 · Yeni reçete</option></select></label>'+
    '<label>Model modu<select class="sl-select" name="mode"><option value="eval">Eval</option><option value="train">Train · Aday buffer</option></select></label>'+
    '<label>Seed<input type="number" name="seed" min="0" max="4294967295" step="1" required></label>'+
    '</div><p class="sl-backbone-source"></p><button type="submit" class="sl-controls-button">Deney dalını uygula</button></form>'+
    '<div class="sl-select-grid sl-backbone-probe"><label>Blok<select class="sl-select" name="block"><option value="0">Blok 1</option><option value="1">Blok 2</option><option value="2">Blok 3</option></select></label>'+
    '<label>Örnek N<select class="sl-select" name="n"></select></label>'+
    '<label>Kanal C<select class="sl-select" name="c"></select></label>'+
    '<label>Satır H<select class="sl-select" name="h"></select></label>'+
    '<label>Sütun W<select class="sl-select" name="w"></select></label></div></div></details>';
}

export function attachBackbonePanel(panel,session,signal) {
  const form=panel.querySelector('form'),controls=panel.querySelector('.sl-backbone-probe');
  const note=panel.querySelector('.sl-backbone-source');
  const field=name=>form.elements.namedItem(name);
  let branch;
  function fields() {
    const forward=field('experiment').value==='forward';
    for (const [name,show] of [['weights',forward],['mode',forward],['seed',forward&&field('weights').value==='scratch']]) {
      field(name).disabled=!show;
      field(name).closest('label').hidden=!show;
    }
    note.textContent=forward?'O27 NCHW ve O13 θ etkin planla eşleşmeli.':'Blok çıkışında seçilen konumu girişteki RF desteğine izle.';
  }
  form.addEventListener('change',fields,{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    session.configureBackbone(Object.fromEntries(Object.entries(backboneDefaults).map(([name,value])=>
      [name,typeof value==='number'?field(name).valueAsNumber:field(name).value])));
  },{signal});
  controls.addEventListener('change',event=>{
    const {name,value}=event.target;
    session.select(name==='block'?{block:Number(value),c:0,h:0,w:0}:{[name]:Number(value)});
  },{signal});
  const selections=Object.fromEntries([...controls.querySelectorAll('select')].map(el=>[el.name,el]));
  return frame=>{
    if (branch!==frame.snapshot.branch_id) {
      branch=frame.snapshot.branch_id;
      for (const [name,value] of Object.entries(frame.config)) field(name).value=String(value);
      fields();
    }
    controls.hidden=!!frame.error;
    if (frame.error) return;
    const {address,plan}=backboneProbe(frame);
    const [C,H,W]=plan.output;
    for (const [name,count] of [['n',frame.result.forward?.samples.length??1],['c',C],['h',H],['w',W]]) {
      const input=selections[name];
      if (input.options.length!==count) input.replaceChildren(...Array.from({length:count},(_,i)=>new Option(String(i),String(i))));
      input.value=String(address[name]);
    }
    selections.block.value=String(address.block);
  };
}
