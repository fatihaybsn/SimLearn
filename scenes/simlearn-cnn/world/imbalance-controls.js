import { imbalanceDefaults } from '../state/imbalance-run.js';
import { classNames } from '../engine/curation.js';
import { valueText as val } from './design.js';

export const policyNames={unweighted:'Ağırlıksız CE',weighted_ce:'Ağırlıklı CE',weighted_sampler:'Replacement sampler',focal_compare:'Focal kıyası'};
const vector=xs=>'['+xs.map(val).join(', ')+']';

export function imbalanceReadout(frame){
  const {snapshot,result,config,selection,error,historical}=frame;
  const caption=snapshot.provenance+' / O21'+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta='')=>({caption,text,meta,fault:!!error});
  if(error)return emit(error,'Q01 · Train desteğini veya politikayı denetleyin.');
  const {support,weights,diagnostic,sampled,focal}=result;
  const k=selection??0,name=classNames[k];
  const supportText=vector(support.counts)+' · N='+support.total;
  switch(snapshot.type){
    case 'ready':
    case 'support':
      return emit('Doğal train '+supportText,name+' · '+support.counts[k]+' örnek · '+(support.groups[k]?support.groups[k]+' fiziksel grup':'Grup kimliği yok'));
    case 'weights':
      return emit('w = N/(K nₖ) = '+vector(weights),name+' · '+support.total+' / (3 × '+support.counts[k]+') = '+val(weights[k]));
    case 'contribution':
      return emit(policyNames[config.policy]+' · '+val(diagnostic.numerator)+' / '+val(diagnostic.denominator)+' = '+val(diagnostic.value),
        'S12 wᵢLᵢ '+vector(diagnostic.numerators)+' · Gradyan ölçeği '+vector(diagnostic.scales));
    case 'expectation':
      return emit(config.draws+' çekim için beklenen '+vector(sampled.expected),name+' · P(örnek)=1/(3 × '+support.counts[k]+')');
    case 'draws':
      return emit('Gerçekleşen '+vector(sampled.histogram)+' · Tekrar '+sampled.repeats,
        'Seed '+sampled.rng.seed+' · '+sampled.rng.algorithm+' · '+(sampled.uniqueGroups?
          sampled.uniqueGroups+' grup · Bir gruptan en çok '+sampled.maxGroupHits+' çekim':'Analitik örnek adresleri'));
    case 'focal':
      return emit('pᵧ='+val(focal.p)+' · CE '+val(focal.ce)+' → Focal '+val(focal.focal),
        'α '+val(focal.alpha)+' · γ '+val(focal.gamma)+' · α(1−pᵧ)^γ = '+val(focal.factor)+' · Analitik tanı eğrisi');
    case 'publish':
      return emit(weights?'L056 · '+vector(weights):sampled?'L057 · '+vector(sampled.histogram):policyNames[config.policy],
        snapshot.snapshot_id+' · '+(result.splitVersion??'S12 analitik köken'));
  }
}

const choices=entries=>Object.entries(entries).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('');
export function imbalancePanelMarkup(){
  return '<details class="sl-window sl-intake sl-imbalance" hidden><summary>Dengesizlik ve örnekleme ayarları</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid">'+
    '<label>Train desteği<select class="sl-select" name="source"><option value="s12">S12 kaynak sınıf sayıları</option><option value="linked">Yayımlanan O04</option></select></label>'+
    '<label>Politika<select class="sl-select" name="policy">'+choices(policyNames)+'</select></label>'+
    '<label>Seed<input name="seed" type="number" min="0" max="4294967295" step="1" required></label>'+
    '<label>Çekiliş sayısı<input name="draws" type="number" min="1" step="1" required></label>'+
    '<label>pᵧ<input name="p" type="number" min="0.000001" max="1" step="any" required></label>'+
    '<label>Focal γ<input name="gamma" type="number" min="0" step="any" required></label>'+
    '<label>Focal α<input name="alpha" type="number" min="0" step="any" required></label>'+
    '</div><button type="submit" class="sl-controls-button">Deney dalını uygula</button></form>'+
    '<div class="sl-select-grid"><label>Sınıf<select class="sl-select" name="inspect">'+
    classNames.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')+'</select></label></div></div></details>';
}

export function attachImbalancePanel(panel,session,signal){
  const form=panel.querySelector('form'),inspect=panel.querySelector('[name=inspect]');
  const field=name=>form.elements.namedItem(name);
  let key;
  function fields(){
    const p=field('policy').value;
    for(const [name,on] of Object.entries({seed:p==='weighted_sampler',draws:p==='weighted_sampler',p:p==='focal_compare',
      gamma:p==='focal_compare',alpha:p==='focal_compare'})){
      field(name).disabled=!on;field(name).closest('label').hidden=!on;
    }
  }
  form.addEventListener('change',fields,{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    session.configureImbalance(Object.fromEntries(Object.entries(imbalanceDefaults).map(([name,value])=>
      [name,typeof value==='number'?field(name).valueAsNumber:field(name).value])));
  },{signal});
  inspect.addEventListener('change',()=>session.select(Number(inspect.value)),{signal});
  return frame=>{
    if(key!==frame.snapshot.branch_id){
      key=frame.snapshot.branch_id;
      for(const [name,value] of Object.entries(frame.config))field(name).value=String(value);
      fields();
    }
    inspect.value=String(frame.selection??0);
    inspect.closest('label').hidden=!!frame.error;
  };
}
