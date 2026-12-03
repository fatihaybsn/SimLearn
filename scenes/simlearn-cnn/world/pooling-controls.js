import { poolWindow, selectedRF, poolingDefaults } from '../state/pooling-run.js';
import { valueText as val } from './design.js';

const modes={window:'Pencere ve gradyan',rf:'S06 · Alıcı alan',compare:'S04 · Stride conv kıyası',cost:'S06 · GAP ve flatten maliyeti'};
const kinds={max:'Max',average:'Average',gap:'GAP'};
const pair=xs=>xs.join(' × ');
const coords=xs=>'['+xs.join(', ')+']';
const vector=xs=>coords(xs.map(val));
const bounds=axes=>axes.map(([lo,hi])=>'['+lo+', '+hi+')').join(' × ');

export function poolingReadout(frame) {
  const {snapshot,result,config,error,historical}=frame;
  const {type,i}=snapshot;
  const caption=(result?.origin??'Pooling / Alıcı alan')+' / O10'+(historical?' / GEÇMİŞ':'');
  const show=(text,meta='')=>({caption,text,meta,fault:!!error});
  if (error) return show(error,'Q01 · Hesap çıkışı bekleniyor.');
  if (type==='ready') return show(modes[config.experiment],'İlk işlem için oynat veya tek adım kullan.');
  if (config.experiment==='rf') {
    const trace=selectedRF(frame);
    if (type==='origin') return show('Girdi '+pair(result.plan[0].shape)+' · r = 1 · j = 1','Piksel merkezleri 0,5; 1,5; …');
    if (type==='rf') {
      const current=result.plan[i],prior=result.plan[i-1];
      return show(current.id+' · r′ = '+pair(current.r)+' · j′ = '+pair(current.jump),
        'H/W '+pair(current.shape)+' · r + (kₑ−1)j = '+pair(prior.r)+' + ('+pair(current.effective)+' − 1) × '+pair(prior.jump)+
        ' · j × s = '+pair(prior.jump)+' × '+pair(current.stride));
    }
    const {row,realCount,theoreticalCount}=trace.input;
    const last=result.plan[result.stage];
    return show(last.id+' '+coords(trace.output)+' → '+pair(last.r)+' · girişte j = '+last.jump.join('/'),
      bounds(trace.input.bounds)+' · gerçek '+realCount+'/'+theoreticalCount+' · padding kesintisi '+(theoreticalCount-realCount)+' · giriş '+pair(row.shape));
  }
  if (config.experiment==='compare') {
    const {common,direct,pool}=result;
    if (type==='same-input') return show('Aynı X '+pair(common.engine.inputShape)+' ve K '+pair(common.engine.kernelShape),
      'Çapraz korelasyon iki dalda da '+common.engine.parameters+' parametre kullanır.');
    if (type==='pair') return show('Conv s=1 → ReLU → MaxPool s=2 · '+vector(pool.values),
      'Conv '+pair(common.engine.shape)+' → '+pair(pool.shape)+' · '+common.engine.macsPerSample+' conv MAC');
    return show('Conv s=2 → ReLU · '+vector(direct.activation.values),
      pair(direct.engine.shape)+' · '+direct.engine.macsPerSample+' conv MAC · MaxPool dalı '+vector(pool.values));
  }
  if (config.experiment==='cost') {
    const [gap,flat]=result.costs, grid=result.plan.at(-1).shape;
    if (type==='features') return show('S06 · 64 kanal × '+pair(grid),'GAP her kanalı bir özniteliğe indirger.');
    if (type==='flatten') return show('GAP '+gap.features+' öznitelik · Flatten '+flat.features+' öznitelik','Flatten kanalı ve (h,w) adresini korur.');
    return show('GAP + Dense '+gap.parameters+' ↔ Flatten + Dense '+flat.parameters+' parametre',
      'Bias dahil · dense MAC '+gap.mac+' ↔ '+flat.mac+' / örnek');
  }
  const {index,row,available}=poolWindow(frame);
  const pool=result.pool;
  if (type==='input') return show('A · NCHW '+pair(pool.source.shape)+' → '+kinds[pool.kind]+' '+pair(pool.shape),
    'Pencere '+pair(pool.kernel)+' · stride '+pair(pool.stride)+' · pad '+pair(pool.pad)+' · '+result.source.snapshot_id);
  if (type==='compose') return show('L032 · fwd.pooled → GAP '+vector(result.gap.values),'Pooled '+pair(pool.shape)+' → '+pair(result.gap.dense.shape));
  if (type==='backward') {
    const scatter=result.backward.scatter[index];
    const last=scatter.at(-1);
    return show('dY '+val(last.upstream)+' × '+val(last.share)+' → katkı '+val(last.add),
      'NCHW '+coords(row.coord)+' · '+scatter.length+' hedef · son konum '+coords(last.hw)+' toplam '+val(last.running));
  }
  if (type==='publish') {
    const released=result.gap?.dense?'GAP '+vector(result.gap.values):kinds[pool.kind]+' '+vector(pool.values.slice(0,12))+
      (pool.values.length>12?' · '+pool.values.length+' hücre':'');
    return show(released+' · '+pair(result.gap?.dense.shape??pool.shape),
      pool.kind==='max'?'Seçili kazanan '+coords(row.winner.hw)+' · ilk satır/sütun sırası':
        'Seçili pencere Σ '+val(row.sum)+' / '+row.count+' · '+result.source.snapshot_id);
  }
  if (!available) return show('Pencere '+coords(row.coord)+' · hesap bekliyor','Başlangıç '+coords(row.origin));
  if (pool.kind==='max') return show('max '+vector(row.terms.filter(term=>!term.padded).map(t=>t.value))+' = '+val(row.value),
    'Kazanan '+coords(row.winner.hw)+' · '+row.count+' geçerli hücre');
  return show('Σ '+val(row.sum)+' / '+row.count+' = '+val(row.value),
    (row.terms.length-row.count)+' padding hücresi · '+row.count+' geçerli hücre');
}

const pick=entries=>Object.entries(entries).map(([id,title])=>'<option value="'+id+'">'+title+'</option>').join('');
export function poolingPanelMarkup() {
  return '<details class="sl-window sl-intake sl-pooling" hidden><summary>Pooling ve alan ayarları</summary><div class="sl-intake-body">'+
    '<form class="sl-pool-form sl-split-form"><div class="sl-select-grid">'+
    '<label>Deney<select class="sl-select" name="experiment">'+pick(modes)+'</select></label>'+
    '<label>Aktivasyon kaynağı<select class="sl-select" name="source">'+pick({s04:'S04 referans ReLU',s07:'S07 mikro GAP',linked:'G05 · Yayımlanan O08'})+'</select></label>'+
    '<label>Yöntem<select class="sl-select" name="kind">'+pick(kinds)+'</select></label>'+
    '<label>Pencere<input name="kernel" type="number" min="1" max="5" step="1" required></label>'+
    '<label>Stride<input name="stride" type="number" min="1" max="4" step="1" required></label>'+
    '<label>Padding<input name="pad" type="number" min="0" max="3" step="1" required></label>'+
    '<label>Çıkış yolu<select class="sl-select" name="chain">'+pick({single:'Tek işlem',thenGap:'Pooling → GAP'})+'</select></label>'+
    '<label>Üst gradyan<input name="gradient" type="number" step="any" required></label>'+
    '<label>Son conv dilation<input name="dilation" type="number" min="1" max="4" step="1" required></label>'+
    '<label>Katman<select class="sl-select" name="rfLayer">'+pick({1:'Conv 1',2:'Max 1',3:'Conv 2',4:'Max 2',5:'Conv 3',6:'Max 3'})+'</select></label>'+
    '</div><p class="sl-pool-note"></p><button type="submit" class="sl-controls-button">Pooling dalını uygula</button></form>'+
    '<label class="sl-pool-select">Çıkış hücresi<select class="sl-select" name="inspect"></select></label>'+
    '<details class="sl-pool-terms" hidden><summary>Pencere ve gradyan katkıları</summary><dl class="sl-evidence"></dl></details></div></details>';
}

export function attachPoolingPanel(panel,session,signal) {
  const form=panel.querySelector('form');
  const inspector=panel.querySelector('[name=inspect]');
  const table=panel.querySelector('.sl-pool-terms');
  const rows=table.querySelector('dl');
  const note=panel.querySelector('.sl-pool-note');
  const field=name=>form.elements.namedItem(name);
  let branch,signature;
  function fields() {
    const operation=field('experiment').value;
    const shape=operation==='window';
    if (shape&&field('source').value==='s07') field('kind').value='gap';
    const local=shape&&field('kind').value!=='gap';
    const show=(keys,enabled)=>keys.forEach(key=>{
      field(key).disabled=!enabled;
      field(key).closest('label').hidden=!enabled;
    });
    show(['source','kind','gradient'],shape);
    show(['kernel','stride','pad','chain'],local);
    show(['rfLayer','dilation'],operation==='rf');
    note.textContent=shape?(field('source').value==='linked'?'L031, yayımlanan NCHW aktivasyonunu okur.':
      field('source').value==='s07'?'Q08 sonrasında O07 başlığı L033 üzerinden bağlanabilir.':'Üst gradyan, her çıkış hücresine uygulanan analitik girdidir.'):
      operation==='rf'?'Son conv padding, seçilen dilation ile boyutu korur.':'S04/S06 kaynak reçetesi.';
  }
  form.addEventListener('change',fields,{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    session.configurePooling(Object.fromEntries(Object.entries(poolingDefaults).map(([key,value])=>
      [key,typeof value==='number'?Number(field(key).value):field(key).value])));
  },{signal});
  inspector.addEventListener('change',()=>{
    if (!inspector.value) {session.follow();return;}
    const [type,i]=inspector.value.split('/');
    session.select({type,i:Number(i)});
  },{signal});
  return frame=>{
    const {snapshot,result,error,config,selection}=frame;
    if (branch!==snapshot.branch_id) {
      branch=snapshot.branch_id;
      for (const [key,value] of Object.entries(config)) field(key).value=String(value);
      fields();
    }
    const visible=result&&!error&&snapshot.index>0;
    const options=[];
    if (visible&&config.experiment==='window') {
      result.pool.records.forEach(({coord},i)=>options.push(['window/'+i,'NCHW '+coords(coord)]));
    }
    if (visible&&config.experiment==='rf') {
      const [h,w]=result.plan[result.stage].shape;
      for (let y=0;y<h;y++) for (let x=0;x<w;x++) options.push(['rf/'+(y*w+x),'H/W '+coords([y,x])]);
    }
    inspector.parentElement.hidden=options.length===0;
    const next=JSON.stringify(options);
    if (signature!==next) {
      signature=next;
      inspector.replaceChildren(new Option('Etkin hücre',''),...options.map(([id,title])=>new Option(title,id)));
    }
    inspector.value=selection?selection.type+'/'+selection.i:'';
    table.hidden=!(options.length&&config.experiment==='window');
    if (table.hidden) return;
    const {row,index,available}=poolWindow(frame);
    const showBackward=['backward','publish'].includes(snapshot.type);
    const gradients=new Map(result.backward.scatter[index].map(t=>[t.index,t]));
    rows.replaceChildren(...row.terms.map(term=>{
      const div=document.createElement('div'), title=document.createElement('dt'), data=document.createElement('dd');
      title.textContent=coords(term.hw);
      const gradient=gradients.get(term.index);
      data.textContent=term.padded?'Padding · payda dışında':val(term.value)+
        (available?(term.winner?' · kazanan':result.pool.kind==='max'&&term.value===row.value?' · eşit değer':'')+' · pay '+val(term.share):'')+
        (showBackward&&gradient?' · +'+val(gradient.add)+' → '+val(gradient.running):'');
      div.append(title,data);
      return div;
    }));
  };
}
