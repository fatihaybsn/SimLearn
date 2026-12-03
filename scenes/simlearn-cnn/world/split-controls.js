import { partitions,sampleAccess,splitStrategies } from '../engine/group-split.js';
import { splitPhaseLabel } from './split-view.js';

const choices={...splitStrategies,probe_unsafe:'P07 ↔ P12 · güvensiz teklif',probe_safe:'P07 ↔ P12 · aynı bileşen'};
const label={train:'Train',val:'Val',test:'Test'};
const guardText=(snapshot,result,probe)=>{
  if (snapshot.index<3) return 'Denetim bekleniyor';
  if (probe) return probe.disjoint?'P07 ve P12 aynı koridorda':'P07 / P12 ayrıldı · sızıntı';
  const n=result.audit.component_overlaps.length;
  return n?n+' bileşen çakışması':'Bileşen kesişimi 0';
};

export function splitReadout(frame) {
  const {snapshot,config,result,probe,error,selected}=frame;
  const {type,index}=snapshot;
  let text=splitPhaseLabel[type];
  if (error) text=error.message+(error.ids.length?' · '+error.ids.join(', '):'');
  else if (type==='components') text=probe?'P07 + P12 → 1 bağlı bileşen':result.units.length+' bağlı bileşen · '+frame.inputCount+' kayıt';
  else if (type==='assign') text=probe?'P07 → '+probe.lanes[0]+' / P12 → '+probe.lanes[1]:
    partitions.map((lane)=>label[lane]+' '+result.members[lane].length).join(' · ');
  else if (type==='audit') text=guardText(snapshot,result,probe);
  else if (type==='publish') {
    text=probe?(probe.disjoint?'Birleşik grup · gösterim tamamlandı':'Sızıntı yakalandı · çıkış kapalı'):
      result.output?result.output.split.train_fit.length+' train-fit üyesi · O04 çıkışı hazır':'Bölme çıkışı engellendi';
  }
  if (selected && !error) {
    const unit=result?.units.find(({id})=>id===selected);
    if (unit) text=selected+' · '+unit.physicalGroups.length+' fiziksel grup · '+unit.members.length+' kayıt';
    else if (probe) text=selected+' · '+probe.component_id+' bileşeni'+(index>=2?' · '+probe.lanes[probe.groups.indexOf(selected)]:'');
  }
  return {
    caption:'O04 · '+choices[config.strategy]+(frame.historical?' / GEÇMİŞ':''),
    text,meta:(snapshot.dataset_version??'O03 bekleniyor')+' · '+snapshot.state+
      (index>=3 && !error?' · '+guardText(snapshot,result,probe):''),
    fault:!!error || index>=3&&(probe?!probe.disjoint:result&&!result.audit.disjoint_verified),
  };
}

export function splitPanelMarkup() {
  const opts=Object.entries(choices).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('');
  return [
    '<details class="sl-window sl-intake sl-split" hidden><summary>Bölme ve erişim denetimi</summary><div class="sl-intake-body">',
    '<form class="sl-split-form"><div class="sl-select-grid">',
    '<label>Veri kaynağı<select name="source" aria-label="Veri kaynağı" class="sl-select"><option value="fixture">S01 kaynak reçetesi</option><option value="intake">Tamamlanmış O03 manifesti</option></select></label>',
    '<label>Strateji<select name="strategy" aria-label="Strateji" class="sl-select">'+opts+'</select></label>',
    '<label data-field="seed">Seed<input name="seed" aria-label="Seed" type="number" min="0" max="4294967295" step="1" value="17"></label>',
    '<label data-field="isolation">İzolasyon<select name="isolation" aria-label="İzolasyon" class="sl-select"><option value="physical">Fiziksel grup ve kopyalar</option><option value="capture_session">+ Çekim oturumu</option><option value="site">+ Saha</option></select></label>',
    '<label data-field="weights">Train / val / test ağırlıkları<input name="weights" aria-label="Train / val / test ağırlıkları" type="text" placeholder="Pozitif ağırlıklar"></label>',
    '<label data-field="cutoff">Zaman sınırı<input name="cutoff" aria-label="Zaman sınırı" type="text" placeholder="2026-08-04T00:00:00Z"></label>',
    '<label data-field="holdout">Holdout alanı<select name="holdoutField" aria-label="Holdout alanı" class="sl-select"><option value="camera">Kamera</option><option value="site">Saha</option></select></label>',
    '<label data-field="holdout">Holdout değeri<input name="holdoutValue" aria-label="Holdout değeri" type="text"></label>',
    '<label data-field="cv">Kat sayısı<input name="k" aria-label="Kat sayısı" type="number" min="2" max="10" step="1" value="5"></label>',
    '<label data-field="cv">Seçilen kat<input name="fold" aria-label="Seçilen kat" type="number" min="1" max="10" step="1" value="1"></label>',
    '<label data-field="calibration">Val kalibrasyon (%)<input name="calibration" aria-label="Val kalibrasyon (%)" type="number" min="0" max="99" step="1" value="0"></label>',
    '</div><p class="sl-split-help"></p><button class="sl-controls-button" type="submit">Yeni bölme dalı</button></form>',
    '<div class="sl-select-grid">',
    '<label>Bileşen<select name="unit" aria-label="Bileşen" class="sl-select"></select></label>',
    '<label>Örnek erişimi<select name="sample" aria-label="Örnek erişimi" class="sl-select"></select></label>',
    '<label>İşlem<select name="purpose" aria-label="İşlem" class="sl-select"><option value="fit">Fit</option><option value="augment">Augment</option><option value="selection">Model seçimi</option><option value="calibration">Kalibrasyon</option><option value="test">Test</option></select></label>',
    '<label>Çekim dilimi<select name="slice" aria-label="Çekim dilimi" class="sl-select"><option value="camera">Kamera</option><option value="lighting">Işık</option><option value="background">Fon</option></select></label>',
    '</div><dl class="sl-evidence"></dl></div></details>',
  ].join('');
}

export function attachSplitPanel(root,session,signal) {
  const panel=root.querySelector('.sl-split');
  const form=panel.querySelector('form');
  const evidence=panel.querySelector('.sl-evidence');
  const name=(key)=>panel.querySelector('[name="'+key+'"]');
  const controls=Object.fromEntries([
    'source','strategy','seed','isolation','weights','cutoff','holdoutField','holdoutValue','k','fold','calibration',
    'unit','sample','purpose','slice',
  ].map((key)=>[key,name(key)]));
  let activeId;
  let view;
  let preferredSample='';
  let lastEvidence='';
  const selectOptions=(node,entries,value)=>{
    const encoded=JSON.stringify(entries);
    if (node.dataset.options!==encoded) {
      node.replaceChildren(...entries.map(([id,text])=>new Option(text,id)));
      node.dataset.options=encoded;
    }
    node.value=value;
  };
  function previewOptions() {
    const strategy=controls.strategy.value;
    const probe=strategy.startsWith('probe_');
    const fixed=strategy==='fixture_quota';
    const temporal=strategy==='temporal_holdout';
    const camera=strategy==='camera_holdout';
    const cv=strategy==='group_cv';
    const enabled={
      seed:!probe&&!fixed,isolation:!probe&&!fixed,weights:!probe&&!fixed&&!cv,cutoff:temporal,
      holdout:camera,cv,calibration:!probe&&strategy!=='unsafe_image',
    };
    for (const field of form.querySelectorAll('[data-field]')) {
      field.hidden=!enabled[field.dataset.field];
      field.querySelector('input,select').disabled=field.hidden;
    }
    const variableHoldout=camera||temporal;
    const weightLabel=variableHoldout?'Train / val ağırlıkları':'Train / val / test ağırlıkları';
    form.querySelector('[data-field="weights"]').firstChild.textContent=weightLabel;
    controls.weights.setAttribute('aria-label',weightLabel);
    const help=panel.querySelector('.sl-split-help');
    help.textContent=probe?'Ayrı S01 probu. P07 ve P12 için görüntü kaydı yok.':
      fixed?'Arşivdeki 70 / 20 / 10 kota etiketleri denetlenir.':
      cv?'Katlar bileşen bazında ayrılır. Bu iç doğrulama dalı bağımsız test içermez.':
      variableHoldout?'Holdout önce ayrılır. Bir bileşen sınırın iki tarafına düşerse çıkış kapanır.':
      'Pozitif ağırlıkları boşlukla ayır. Motor oranları normalize eder.';
  }
  function load(config) {
    for (const key of ['source','strategy','seed','isolation','cutoff','holdoutField','holdoutValue','k','fold']) {
      controls[key].value=config[key];
    }
    controls.weights.value=config.weights.join(' ');
    controls.calibration.value=String(config.calibration*100);
    previewOptions();
  }
  controls.source.addEventListener('change',()=>{
    if (controls.source.value==='intake' && (controls.strategy.value==='fixture_quota'||controls.strategy.value.startsWith('probe_'))) {
      controls.strategy.value='group_holdout';
    }
    controls.weights.value='';
    previewOptions();
  },{signal});
  controls.strategy.addEventListener('change',()=>{
    const strategy=controls.strategy.value;
    if (strategy==='fixture_quota' || strategy.startsWith('probe_')) {
      controls.source.value='fixture';
      controls.isolation.value='physical';
    }
    controls.weights.value='';
    previewOptions();
  },{signal});
  form.addEventListener('submit',(event)=>{
    event.preventDefault();
    const config=Object.fromEntries(['source','strategy','isolation','cutoff','holdoutField','holdoutValue'].map((key)=>[key,controls[key].value]));
    for (const key of ['seed','k','fold']) config[key]=controls[key].valueAsNumber;
    config.calibration=controls.calibration.disabled?0:controls.calibration.valueAsNumber/100;
    config.weights=controls.weights.disabled || !controls.weights.value.trim()?[]:controls.weights.value.trim().split(/\s+/).map(Number);
    preferredSample='';
    session.configureSplit(config);
  },{signal});
  controls.unit.addEventListener('change',()=>{
    preferredSample='';
    if (controls.unit.value) session.select(controls.unit.value);
    else session.follow();
  },{signal});
  controls.sample.addEventListener('change',()=>{preferredSample=controls.sample.value;render(view);},{signal});
  for (const key of ['purpose','slice']) controls[key].addEventListener('change',()=>render(view),{signal});

  function render(frame) {
    if (!frame || frame.mode!=='split') return;
    view=frame;
    const {snapshot,config,result,probe,selected,error}=frame;
    if (activeId!==frame.activeBranch && snapshot.branch_id===frame.activeBranch) {
      activeId=frame.activeBranch;
      load(config);
    }
    const entries=snapshot.index>=1?probe?.groups??result?.units.map(({id})=>id)??[]:[];
    selectOptions(controls.unit,[['','Akışı izle'],...entries.map((id)=>[id,id])],selected??'');
    const unit=result?.units.find(({id})=>id===selected);
    const refs=unit?.members??[];
    const sampleId=refs.some(({sample_id})=>sample_id===preferredSample)?preferredSample:refs[0]?.sample_id??'';
    selectOptions(controls.sample,[['','Örnek seç'],...refs.map(({sample_id})=>[sample_id,sample_id])],sampleId);
    controls.sample.disabled=refs.length===0;
    const info=[];
    if (error) info.push(['Girdi',error.message],...(error.ids.length?[['Etkilenen',error.ids.join(' · ')]]:[]));
    if (snapshot.index>=1 && probe) {
      info.push(['Bileşen',probe.groups.join(' ↔ ')],['Kayıt türü','S01 ayrı grup probu']);
      if (snapshot.index>=2) info.push(...probe.groups.map((id,i)=>[id,label[probe.lanes[i]]]));
      if (snapshot.index>=3) info.push(['Geçiş',probe.disjoint?'Kesişim 0 · yalnız gösterim':'Sızıntı · çıkış kapalı']);
    }
    if (snapshot.index>=2 && result) {
      for (const lane of partitions) {
        const row=result.audit.distribution[lane];
        info.push([label[lane],row.groups+' fiziksel grup / '+row.components+' bileşen · '+row.counts.join(' / ')]);
        if (row.deviation) info.push(['Hedef farkı',row.deviation.map((x)=>Number(x.toFixed(2))).join(' / ')]);
        const values=row.slices[controls.slice.value].map(({value,counts})=>(value??'Bilinmiyor')+' '+counts.join('/'));
        if (values.length) info.push(['Çekim dilimi',values.join(' · ')]);
      }
      if (result.folds) info.push(['CV katları',result.folds.map((fold)=>fold.fold+': '+fold.samples).join(' · ')]);
      if (snapshot.index>=3) {
        info.push(['Kesişim',guardText(snapshot,result,null)]);
        if (result.audit.component_overlaps.length) {
          info.push(['Çakışan',result.audit.component_overlaps.slice(0,4).map(({id,lanes})=>id+' '+lanes.join('/')).join(' · ')]);
        }
      }
      if (unit) info.push(['Fiziksel grup',unit.physicalGroups.join(' ↔ ')]);
      if (sampleId) {
        const lanes=partitions.filter((lane)=>result.members[lane].some((row)=>row.sample_id===sampleId));
        const {allowed,reason}=sampleAccess(snapshot.type==='publish'?result.output:null,sampleId,controls.purpose.value);
        info.push(['Örnek',sampleId+' · '+lanes.join('/')],['Erişim',(allowed?'İzinli · ':'Kapalı · ')+reason]);
      }
      if (snapshot.type==='publish' && result.output) {
        const split=result.output.split;
        info.push(['Fit / artırma',split.train_fit.length+' train kaydı · dış üye 0'],
          ['Val amaçları',split.val_purposes.selection.length+' seçim / '+split.val_purposes.calibration.length+' kalibrasyon'],
          ['Test','Kilitli']);
      }
    }
    const key=JSON.stringify(info);
    if (key===lastEvidence) return;
    lastEvidence=key;
    evidence.replaceChildren(...info.map(([term,definition])=>{
      const row=document.createElement('div'), dt=document.createElement('dt'), dd=document.createElement('dd');
      dt.textContent=term;
      dd.textContent=definition;
      row.append(dt,dd);
      return row;
    }));
  }
  return render;
}
