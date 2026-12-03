import { pixelEvidence, rgbDefaults } from '../state/rgb-run.js';
import { valueText } from './design.js';

const vector=values=>'['+(values?.map(valueText).join(', ')??'')+']';
const size=values=>values.join(' × ');

export function rgbReadout(frame) {
  const {snapshot,result,config,error,n,selection,historical}=frame;
  const item=result?.items[n];
  const caption=(config.source==='fixture'?'S02 · Analitik RGB':'G03 · Yerel RGB')+' / '+snapshot.op_id+(historical?' / GEÇMİŞ':'');
  const read=(text,meta='')=>({caption,text,meta,fault:!!error});
  const type=snapshot.type;
  if (error) return read(error,'Q01 · Bu dalın batch çıkışı kapalı.');
  if (type==='loading') return read('O04 üyeliği, yerel dosyalar ve train-fit çözümleniyor.');
  if (type==='ready') return read('Kare → RGB → CHW → NCHW',result.origin+' · '+item.ref.sample_id);
  const e=pixelEvidence(result,item,selection);
  const {trace,normalized,sourceXY,dest,inRGB,augRGB,beforeLight}=e;
  const {input,augment,resize}=item;
  if (type==='source') return read('JPEG/PNG veya analitik kaynak → uint8 RGB · HWC '+size(input.image.shape),
    size(input.rawSize)+' → '+size([input.image.width,input.image.height])+' · EXIF '+input.orientation+
    ' · (x,y) '+(input.orientation!==1?vector(e.rawXY)+' → ':'')+vector(sourceXY)+' RGB '+vector(inRGB)+' · ham prob normalize '+vector(e.normalizedProbe));
  if (type==='crop') return read('Train crop · '+vector(augment.crop),
    'Kadraj nesne sınırlarını içeriyor · '+size([input.image.width,input.image.height])+' → '+size([augment.image.width,augment.image.height]));
  if (type==='flip') return augment.trace?read('X adresi '+vector(sourceXY)+' → '+(dest?vector(dest):'kadraj dışında'),
    (augment.trace.flip?'Yatay flip':'Kimlik')+' · '+vector(inRGB)+(beforeLight?' → '+vector(beforeLight):'')+' · '+augment.trace.parent_id):
    read('RGB kimlik aktarımı · '+result.lane,'Augmentation izi yok · RNG çekilişi 0');
  if (type==='light') return augment.trace?read('clip(round_half_up('+valueText(augment.trace.brightness)+' × '+vector(beforeLight)+'), 0, 255) → '+vector(augRGB),
    (augment.trace.rng??'S02 sabit çekilişi')+' · seed '+augment.trace.seed+' / epoch '+augment.trace.epoch+' · RNG '+augment.rngDraws):
    read('RGB kimlik aktarımı · '+result.lane,'Augmentation izi yok · RNG çekilişi 0');
  if (type==='fit') return read('μ '+vector(result.stats.mean)+'   σ '+vector(result.stats.std),
    result.stats.origin==='train-fit'?result.stats.sample_ids.length+' train üyesi · '+result.stats.count+' piksel/kanal · deterministik population σ':result.stats.origin+' · analitik reçete');
  if (type==='geometry') return read(size([augment.image.width,augment.image.height])+' → '+size(resize.resized)+' → '+size([resize.image.width,resize.image.height]),
    (trace.padding?'Pad RGB '+vector(trace.rgb):'Hedef '+vector(trace.xy)+' · '+trace.terms.length+' kaynak terimi → '+vector(trace.rgb))+
    ' · pad LTRB '+vector(resize.pad)+' · trim '+vector(resize.trim));
  if (type==='scale') return read(vector(trace.rgb)+' / '+result.recipe.divisor+' = '+vector(trace.rgb.map(v=>v/result.recipe.divisor)), 'HWC '+size(resize.image.shape)+' · '+vector(trace.xy));
  if (type==='normalize') return read('(x − μ) / max(σ, '+result.recipe.floor+') = '+vector(normalized),
    'μ '+vector(result.stats.mean)+' · σ '+vector(result.stats.std)+' · '+result.stats.origin);
  if (type==='layout') return read('HWC '+size(resize.image.shape)+' → CHW '+size(item.tensor.shape),
    'CHW ofsetleri '+vector([0,1,2].map(c=>e.layoutIndex+c*item.tensor.shape[1]*item.tensor.shape[2]))+' · '+vector(normalized)+' · renk −3…+3');
  return read('batch.X · NCHW '+size(result.batch.X.shape)+' · '+vector(trace.xy)+' → '+vector(normalized),
    'N='+n+' · '+item.ref.sample_id+' · hedef '+(result.batch.targets?.[n]??'yayımlanmadı')+' · '+result.stats.origin);
}

export function rgbPanelMarkup() {
  return '<details class="sl-window sl-intake sl-rgb" hidden><summary>RGB reçetesi ve piksel izi</summary><div class="sl-intake-body">'+
    '<form class="sl-rgb-form sl-split-form"><div class="sl-select-grid">'+
    '<label>Kaynak<select class="sl-select" name="source"><option value="fixture">S02 analitik</option><option value="local">G03 yerel dosyalar</option></select></label>'+
    '<label>Bölüm / amaç<select class="sl-select" name="purpose"><option value="train">Train</option><option value="selection">Val · seçim</option><option value="calibration">Val · kalibrasyon</option><option value="test">Test</option></select></label>'+
    '<label>Geometri<select class="sl-select" name="geometry"><option value="fit">Aspect-fit + pad</option><option value="stretch">Esnet</option><option value="center">Merkez kırpma</option></select></label>'+
    '<label>Train artırma<select class="sl-select" name="policy"><option value="fixture">S02 sabit çekiliş</option><option value="seeded">Seed’li çekiliş</option><option value="off">Kapalı</option></select></label>'+
    '<label>Train crop<select class="sl-select" name="crop"><option value="none">Kapalı</option><option value="safe">Nesneyi koru</option><option value="unsafe">Nesneyi kesme probu</option></select></label>'+
    '<label>Flip olasılığı<input type="number" name="probability" required min="0" max="1" step="any"></label>'+
    '<label>Parlaklık alt<input type="number" name="lo" required min="0" step="any"></label>'+
    '<label>Parlaklık üst<input type="number" name="hi" required min="0" step="any"></label>'+
    '<label>Seed<input type="number" name="seed" required min="0" max="4294967295" step="1"></label>'+
    '<label>Epoch<input type="number" name="epoch" required min="1" step="1"></label>'+
    '<label>Batch kaynağı<select class="sl-select" name="batchSource"><option value="manual">Elle seç</option><option value="o15">L016 · Yayımlanan O15</option></select></label>'+
    '<label>Başlangıç örneği<select class="sl-select" name="start"></select></label>'+
    '<label>Batch N<input type="number" name="count" required min="1" step="1"></label>'+
    '<label>Train / val-loss hedefi<select class="sl-select" name="targets"><option value="true">Bağla</option><option value="false">Kapalı</option></select></label>'+
    '</div><p class="sl-rgb-port"></p><button type="submit" class="sl-controls-button">Yeni dalı uygula</button></form>'+
    '<form class="sl-rgb-pick sl-split-form"><div class="sl-select-grid">'+
    '<label>Yüzey<select class="sl-select" name="surface"><option value="source">RGB kaynak</option><option value="output">Resize/pad</option></select></label>'+
    '<label>Örnek N<select class="sl-select" name="n"></select></label>'+
    '<label>x<input name="x" type="number" min="0" step="1" required></label><label>y<input name="y" type="number" min="0" step="1" required></label>'+
    '</div><button type="submit" class="sl-controls-button">Pikseli incele</button></form>'+
    '<details class="sl-rgb-taps"><summary>Filtre operandları</summary><p class="sl-rgb-sum"></p>'+
    '<label>Terim aralığı <select class="sl-select" name="tapPage" aria-label="Filtre terimi aralığı"></select></label><dl class="sl-evidence"></dl></details>'+
    '</div></details>';
}

export function attachRGBPanel(panel,session,signal) {
  const op=panel.querySelector('.sl-rgb-form');
  const pick=panel.querySelector('.sl-rgb-pick');
  const tapBox=panel.querySelector('.sl-rgb-taps');
  const tapPage=tapBox.querySelector('select');
  const sum=tapBox.querySelector('.sl-rgb-sum');
  const terms=tapBox.querySelector('dl');
  const note=panel.querySelector('.sl-rgb-port');
  const field=name=>op.elements.namedItem(name);
  const marker=name=>pick.elements.namedItem(name);
  const localNames=['start','count','targets'];
  const augmentationNames=['crop','probability','lo','hi','seed','epoch'];
  let lastBranch,lastFrame;
  let lastTap;
  function options(element,entries,value) {
    const key=JSON.stringify(entries);
    if (element.dataset.options!==key) {
      element.replaceChildren(...entries.map(([v,label])=>new Option(label,v)));
      element.dataset.options=key;
    }
    element.value=entries.some(([v])=>String(v)===String(value))?String(value):String(entries[0]?.[0]??'');
  }
  function sourceChoice() {
    const local=field('source').value==='local';
    const train=field('purpose').value==='train';
    const batchSource=field('batchSource');
    batchSource.closest('label').hidden=!local||!train;
    batchSource.disabled=!local||!train;
    if (!local||!train) batchSource.value='manual';
    const planned=local&&train&&batchSource.value==='o15';
    const policy=field('policy');
    policy.options[0].disabled=local;
    if (policy.value==='fixture' && local) policy.value='seeded';
    const rows=local?session.rgbEligible(field('purpose').value):[];
    const start=field('start');
    options(start,[['','İlk izinli örnek'],...rows.map(({sample_id})=>[sample_id,sample_id])],start.value);
    const idx=rows.findIndex(({sample_id})=>sample_id===start.value);
    field('count').max=String(Math.max(1,rows.length-Math.max(0,idx)));
    for (const name of localNames) {
      const show=local&&(!planned||name==='targets');
      field(name).closest('label').hidden=!show;
      field(name).disabled=!show;
    }
    for (const name of augmentationNames) {
      field(name).disabled=!train || policy.value==='off' || name!=='crop'&&policy.value==='fixture';
    }
    for (const name of ['seed','epoch']) if(planned) field(name).disabled=true;
    policy.disabled=!train;
    note.textContent=local?(planned?'L016 · O15 planından örnek sırası, seed ve epoch.':field('purpose').value==='test'?'O04 · Test protokolü kilitli.':
      rows.length+' izinli örnek · G03 O04 çıktısı ve dosya SHA-256 doğrulanır.'):'S02 · Prosedürel kare ve kaynak istatistikleri.';
  }
  function markers(surfaceChange=false) {
    const {result,n,selection,snapshot}=lastFrame;
    const item=result?.items[n];
    const output=['geometry','scale','normalize','layout','publish'].includes(snapshot.type);
    const available=item && snapshot.index>0;
    pick.hidden=!available;
    if (!available) return;
    const surface=marker('surface');
    surface.options[1].disabled=!output;
    if (!surfaceChange) surface.value=selection?.surface??(output?'output':'source');
    if (!output) surface.value='source';
    options(marker('n'),result.items.map(({ref},i)=>[i,i+' · '+ref.sample_id]),n);
    marker('n').disabled=snapshot.type!=='publish';
    const e=pixelEvidence(result,item,selection);
    const isOutput=surface.value==='output';
    const values=isOutput?e.trace.xy:e.sourceXY;
    const image=isOutput?item.resize.image:item.input.image;
    for (const [name,i,limit] of [['x',0,image.width],['y',1,image.height]]) {
      marker(name).max=limit-1;
      marker(name).value=values[i];
    }
  }
  function operands(reset) {
    const {result,n,selection,snapshot,stale}=lastFrame;
    if (!result || stale || !['geometry','scale','normalize','layout','publish'].includes(snapshot.type)) {
      tapBox.hidden=true;
      return;
    }
    tapBox.hidden=false;
    const e=pixelEvidence(result,result.items[n],selection);
    const next=result.items[n].resize;
    const key=next===lastTap?.resize && e.trace.xy.join()===lastTap?.address;
    if (!key) lastTap={resize:next,address:e.trace.xy.join()};
    const list=e.trace.terms;
    const pages=Math.ceil(list.length/12);
    options(tapPage,Array.from({length:pages},(_,i)=>[i,(i*12+1)+'–'+Math.min((i+1)*12,list.length)]),!key||reset?0:tapPage.value);
    tapPage.parentElement.hidden=pages<2;
    sum.textContent=e.trace.padding?'Pad RGB '+vector(e.trace.rgb)+' · ağırlık yok.':
      next.kernel+' · '+vector(e.trace.xy)+' · Σ(w·u) '+vector(e.trace.sum)+' → '+vector(e.trace.rgb);
    const first=Number(tapPage.value)*12;
    terms.replaceChildren(...list.slice(first,first+12).map(({xy,wx,wy,weight,rgb})=>{
      const row=document.createElement('div');
      const where=document.createElement('dt');
      const equation=document.createElement('dd');
      where.textContent='RGB '+vector(e.tapOrigin(xy));
      equation.textContent='a'+vector(xy)+' · '+valueText(wx)+' × '+valueText(wy)+' = '+valueText(weight)+' · '+vector(rgb);
      row.append(where,equation);
      return row;
    }));
  }
  op.addEventListener('change',sourceChoice,{signal});
  op.addEventListener('submit',event=>{
    event.preventDefault();
    const config=Object.fromEntries(Object.entries(rgbDefaults).map(([name,value])=>[
      name,typeof value==='number'?field(name).valueAsNumber:typeof value==='boolean'?field(name).value==='true':field(name).value,
    ]));
    session.configureRGB(config);
  },{signal});
  marker('surface').addEventListener('change',()=>markers(true),{signal});
  marker('n').addEventListener('change',()=>session.select({surface:'batch',n:Number(marker('n').value)}),{signal});
  pick.addEventListener('submit',event=>{
    event.preventDefault();
    session.select({surface:marker('surface').value,x:marker('x').valueAsNumber,y:marker('y').valueAsNumber});
  },{signal});
  tapPage.addEventListener('change',()=>operands(false),{signal});
  return frame=>{
    lastFrame=frame;
    if (lastBranch!==frame.snapshot.branch_id) {
      const {config}=frame;
      for (const [name,value] of Object.entries(config)) if (name!=='start') field(name).value=String(value);
      sourceChoice();
      field('start').value=config.start;
      lastBranch=frame.snapshot.branch_id;
    }
    markers();
    operands(false);
  };
}
