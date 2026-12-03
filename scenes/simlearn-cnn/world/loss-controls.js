import { lossDefaults } from '../state/loss-run.js';
import { classNames } from '../engine/curation.js';
import { valueText as val } from './design.js';

export const reductionNames={mean:'Ortalama',weighted:'Ağırlıklı hard mean',sum:'Toplam',none:'Satır bazında'};
const origins={s07:'S07 · Kaynak O07',head:'L038 · Yayımlanan S07 başlığı',backbone:'L038 · Yayımlanan backbone başlığı',
  s12:'S12 · Unreduced loss',probe:'Bağımsız ham logit probu'};
const vector=xs=>'['+xs.map(val).join(', ')+']';

export function lossReadout(frame) {
  const {snapshot,result,config,selection,error,historical}=frame;
  const caption=(result?.origin??origins[config.source])+' / O14'+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta='')=>({caption,text,meta,fault:!!error});
  if (error) return emit(error,frame.stale?'L039 · Eski gradyan geçersiz.':'Q01 · Girdiyi ve hedef politikasını kontrol edin.');
  const i=selection?.sample??0,k=selection?.klass??result.rows?.[i].hardTarget??0;
  const row=result.rows?.[i],total=result.total;
  const sample=(result.port?.sample_refs?.[i]?.sample_id??('n='+i))+' · '+classNames[k];
  const source=(result.port?.snapshot_id??'S12 · Kaynak satır kayıpları')+
    (result.policy?' · L056 '+result.policy.snapshot_id:'');
  const reduction=total?reductionNames[total.reduction]+' · '+(Array.isArray(total.value)?vector(total.value):
    val(total.numerator)+' / '+val(total.denominator)+' = '+val(total.value)):'';
  switch (snapshot.type) {
    case 'ready':
      return emit(origins[config.source],source+' · '+(row?'N×K '+result.port.shape.join(' × '):result.losses.length+' unreduced satır'));
    case 'logit':
      return emit('z = '+vector(row.logits),sample+' · L038 '+source);
    case 'shift':
      return emit('z − m = '+vector(row.shifted)+' · m = '+val(row.max),
        'Σ exp(z − m) = '+val(row.sum)+' · logsumexp = '+val(row.logsumexp));
    case 'softmax':
      return emit('p = '+vector(row.probabilities)+' · Karar '+row.prediction+' / '+classNames[row.prediction],
        'exp('+val(row.shifted[k])+') / '+val(row.sum)+' = '+val(row.probabilities[k])+' · Eşitlikte küçük sınıf ID');
    case 'target':
      return emit('t = '+vector(row.target)+(config.target==='soft'?' · Smoothing ε='+val(config.epsilon):' · Hard hedef '+row.hardTarget),sample);
    case 'loss':
      if (!row) return emit('Örnek '+i+' · Lᵢ = '+val(result.losses[i]),'Hard hedef '+result.targets[i]+' · '+source);
      return emit('Lᵢ = −Σ tₖ log pₖ = '+val(row.loss),
        sample+' · p='+val(row.probabilities[k])+' · −tₖ log pₖ = '+val(row.terms[k])+
        (row.hardTarget===null?'':' · Doğru sınıf: '+Number(row.prediction===row.hardTarget)));
    case 'reduce':
      return emit(reduction,'wᵢLᵢ = '+vector(total.numerators)+' · gᵢ ölçeği '+vector(total.scales));
    case 'gradient':
      return emit('dlogits = '+vector(result.dlogits.values.slice(i*3,(i+1)*3)),
        sample+' · ('+val(row.probabilities[k])+' − '+val(row.target[k])+') × '+val(total.scales[i])+' · L039 · '+source);
    case 'publish':
      return emit(total?reduction:'Karar '+row.prediction+' / '+classNames[row.prediction]+' · p = '+vector(row.probabilities),
        source+' · '+(result.dlogits?'L039 açık · '+snapshot.snapshot_id:row?'Karar/iz yayını':'S12 · Reduction yayını'));
  }
}

const options=entries=>Object.entries(entries).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('');
export function lossPanelMarkup() {
  return '<details class="sl-window sl-intake sl-loss" hidden><summary>Kayıp ve hedef ayarları</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid">'+
    '<label>Girdi<select class="sl-select" name="source">'+options(origins)+'</select></label>'+
    '<label>Hedef<select class="sl-select" name="target"><option value="hard">Hard sınıf</option><option value="soft">Soft · Smoothing</option><option value="none">Etiketsiz karar</option></select></label>'+
    '<label>Smoothing ε<input name="epsilon" type="number" min="0" max="1" step="any" required></label>'+
    '<label>Reduction<select class="sl-select" name="reduction">'+options(reductionNames)+'</select></label>'+
    '<label>Ağırlık kaynağı<select class="sl-select" name="weightSource"><option value="s12">S12 · Kaynak ağırlığı</option><option value="o21">L056 · Yayımlanan O21</option></select></label>'+
    '<label>Model modu<select class="sl-select" name="mode"><option value="train">Train · dlogit</option><option value="eval">Eval</option></select></label>'+
    classNames.map((name,i)=>'<label>'+name+' z<input name="z'+i+'" type="number" required step="any"></label>').join('')+
    '<label>Hard sınıf<select class="sl-select" name="truth">'+classNames.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')+'</select></label>'+
    '</div><p class="sl-loss-note"></p><button type="submit" class="sl-controls-button">Deney dalını uygula</button></form>'+
    '<div class="sl-select-grid"><label>Örnek<select class="sl-select" name="sample"></select></label>'+
    '<label>Sınıf<select class="sl-select" name="klass">'+classNames.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')+'</select></label></div></div></details>';
}

export function attachLossPanel(panel,session,signal) {
  const form=panel.querySelector('form'), note=panel.querySelector('.sl-loss-note');
  const sample=panel.querySelector('[name=sample]'),klass=panel.querySelector('[name=klass]');
  const field=name=>form.elements.namedItem(name);
  let branch;
  function fields() {
    const source=field('source').value,target=field('target').value;
    const probe=source==='probe', labeled=target!=='none', rows=source!=='s12';
    for (const [name,show] of Object.entries({target:rows,epsilon:rows&&target==='soft',reduction:!rows||labeled,
      weightSource:field('reduction').value==='weighted'&&(!rows||labeled),mode:rows&&labeled,
      z0:probe,z1:probe,z2:probe,truth:probe&&labeled})) {
      field(name).disabled=!show;
      field(name).closest('label').hidden=!show;
    }
    note.textContent=source==='s12'?'S12 · Önceden hesaplanmış iki satır kaybı.':
      field('reduction').value==='weighted'&&labeled?'S12 ters frekans ağırlıkları · Hard hedef gerekli.':'Ham logit girilir. Karar eşitlikte en küçük sınıf ID’sini alır.';
  }
  form.addEventListener('change',fields,{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    session.configureLoss(Object.fromEntries(Object.entries(lossDefaults).map(([name,value])=>
      [name,typeof value==='number'?Number(field(name).value):field(name).value])));
  },{signal});
  sample.addEventListener('change',()=>session.select({sample:Number(sample.value)}),{signal});
  klass.addEventListener('change',()=>session.select({klass:Number(klass.value)}),{signal});
  return frame=>{
    if (branch!==frame.snapshot.branch_id) {
      branch=frame.snapshot.branch_id;
      for (const [name,value] of Object.entries(frame.config)) field(name).value=String(value);
      fields();
    }
    const size=frame.result?.rows?.length??frame.result?.losses?.length??0;
    if (sample.options.length!==size) sample.replaceChildren(...Array.from({length:size},(_,i)=>new Option(String(i),String(i))));
    const index=frame.selection?.sample??0;
    sample.value=String(index);
    klass.value=String(frame.selection?.klass??frame.result?.rows?.[index]?.hardTarget??0);
    sample.closest('label').hidden=size===0;
    klass.closest('label').hidden=!frame.result?.rows;
  };
}
