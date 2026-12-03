import { seenEpochs,trainingDefaults } from '../state/training-run.js';
import { valueText as val } from './design.js';

const experiments={epoch:'O15 · Epoch ve batch',dropout:'O18 · Dropout ve hedef',curves:'S10 · Train/val eğrisi',transaction:'O29 · S07 ortak commit'};
const vector=vs=>'['+vs.slice(0,8).map(val).join(', ')+(vs.length>8?', …':'')+']';

export function trainingReadout(frame) {
  const {snapshot,result,config,selection,error,historical}=frame;
  const caption=snapshot.scenario_id+' · '+snapshot.provenance+' / '+snapshot.op_id+(historical?' / GEÇMİŞ':'');
  const emit=(text,meta='')=>({caption,text,meta,fault:!!error});
  if(error) return emit(error,'Q01 · Kaynak portu veya çalışma ayarı bekleniyor.');
  if(result.plan){
    const {plan,total,exampleLoss}=result,i=selection??config.batchIndex;
    const batch=plan.batches[i],window=plan.windows[Math.floor(i/plan.accumulation)];
    const order=plan.count+' train · '+plan.batches.length+' batch · '+plan.windows.length+' optimizer adımı';
    switch(snapshot.type){
      case 'ready':
      case 'order':
        return emit(order,'Epoch '+plan.epoch+' · seed '+plan.rng.seed+' · '+plan.rng.algorithm+' · son batch '+plan.batches.at(-1).rows.length+
          (plan.samplerSnapshot?' · L057 '+plan.samplerSnapshot:''));
      case 'batch':
        return emit('Batch '+i+' · N='+batch.rows.length+' · '+batch.rows[0].sample_id,'Son örnek '+batch.rows.at(-1).sample_id+' · '+plan.splitVersion);
      case 'micro':
        return emit('Pencere '+window.index+' · Mikro batch ['+window.micros.join(', ')+']',
          window.micros.map(index=>plan.batches[index].rows.length).join(' + ')+' örnek · BN her mikroda kendi N’sini görür.');
      case 'reduce':
        return emit(exampleLoss.map(row=>row.denominator+' × '+val(row.mean)).join(' + ')+' → '+val(total.numerator)+' / '+total.denominator+' = '+val(total.mean),
          'S09 kaynak reduction probu · Epoch paydaları batch ortalamasını ağırlıklar.');
      case 'publish':
        return emit('L016 · Batch '+config.batchIndex+' · N='+plan.batches[config.batchIndex].rows.length,order+' · '+snapshot.snapshot_id);
    }
  }
  if(result.drop){
    const i=selection??0,C=result.x.shape[1];
    const piece=vs=>vs.slice(i*C,(i+1)*C);
    const {dropout,headInput,targets}=result.drop;
    switch(snapshot.type){
      case 'ready':
        return emit(config.mode+' · GAP '+result.x.shape.join(' × '),'L034 · '+(result.source?.snapshot_id??'S09 kaynak vektörü'));
      case 'mask':
        return emit(vector(piece(result.x.values))+' × '+vector(piece(dropout.mask))+' × '+val(dropout.scale)+' = '+vector(piece(headInput.values)),
          dropout.fixed?'S09 kaynak maskesi':dropout.rng?dropout.rng.algorithm+' · '+dropout.rng.count+' çekiliş':'Eval/kapalı · 0 RNG çekilişi');
      case 'target':
        return emit(targets?.kind==='soft'?'t = '+vector(targets.values[i]):targets?'Hard hedef '+targets.values[i]:'Etiketsiz karar',
          'Smoothing ε='+val(config.smoothing)+' · O14 hedefi');
      case 'drop-backward':
        return emit('dGAP = '+vector(piece(result.dx.values)),'Aynı maske ve ölçek · Birim dHead probu');
      case 'head':
        return emit('O07 · logits '+vector(result.heads[i].logits),result.loss?.total?'O14 · CE '+val(result.loss.rows[i].loss):'O14 · Etiketsiz karar');
      case 'publish':
        return emit('L035 · Head girişi '+vector(piece(headInput.values)),snapshot.snapshot_id+' · '+(targets?.kind??'etiketsiz'));
    }
  }
  if(result.curves){
    const i=selection??seenEpochs(result,snapshot)-1,row=result.curves[i];
    return row?emit('Epoch '+row.epoch+' · Train CE '+val(row.train_ce)+' · Val CE '+val(row.val_ce),
      'Val − train '+val(row.val_ce-row.train_ce)+' · Val macro-F1 '+val(row.val_macro_f1)):
      emit('S10 · Train ve val kayıp izi','Temsili epoch kaydı');
  }
  const {model,committed,draft,window,failure}=result;
  switch(snapshot.type){
    case 'ready':
      return emit('S07 · Pencere açık · global step '+model.globalStep,model.theta.version+' · 1 mikro');
    case 'contribute':
      return emit('Mikro pay '+val(draft.loss.numerator)+' · payda '+draft.loss.denominator,window.micros[0].id+' · Henüz commit yok');
    case 'retry':
      return emit('İlk aday reddedildi · global step '+model.globalStep,failure+' · Aynı mikro kaydıyla tekrar');
    case 'draft':
      return emit('L046 · θ adayı '+draft.candidate.next.version,'Önceki sürüm '+model.theta.version+' · global step '+model.globalStep);
    case 'commit':
    case 'publish':
      return emit('O29 · Global step '+model.globalStep+' → '+committed.globalStep+' · CE '+val(committed.summary.mean),
        'θ '+committed.theta.version+' · Epoch pay/payda yayımlandı · S07 BN katmanı yok');
  }
}

const choices=entries=>Object.entries(entries).map(([id,title])=>'<option value="'+id+'">'+title+'</option>').join('');
export function trainingPanelMarkup(){
  return '<details class="sl-window sl-intake sl-training" hidden><summary>Batch ve eğitim ayarları</summary><div class="sl-intake-body">'+
    '<form class="sl-split-form"><div class="sl-select-grid">'+
    '<label>Deney<select class="sl-select" name="experiment">'+choices(experiments)+'</select></label>'+
    '<label>Kaynak<select class="sl-select" name="source"><option value="fixture">Kaynak örneği</option><option value="linked">Yayımlanan port</option></select></label>'+
    '<label>Seed<input type="number" name="seed" min="0" max="4294967295" step="1" required></label>'+
    '<label>Epoch<input type="number" name="epoch" min="1" step="1" required></label>'+
    '<label>Batch N<input type="number" name="batchSize" min="1" step="1" required></label>'+
    '<label>Biriktirme<input type="number" name="accumulation" min="1" step="1" required></label>'+
    '<label>Sıra<select class="sl-select" name="sampler"><option value="natural">Doğal · Karıştır</option><option value="o21">L057 · Replacement</option></select></label>'+
    '<label>O19 sinyali<select class="sl-select" name="honorStop"><option value="false">Bağımsız epoch</option><option value="true">L054 · Seçimi izle</option></select></label>'+
    '<label>Drop-last<select class="sl-select" name="dropLast"><option value="false">Kapalı</option><option value="true">Açık</option></select></label>'+
    '<label>Yayımlanacak batch<input type="number" name="batchIndex" min="0" step="1" required></label>'+
    '<label>Model modu<select class="sl-select" name="mode"><option value="train">Train</option><option value="eval">Eval</option></select></label>'+
    '<label>Dropout p<input type="number" name="probability" min="0" max="0.999999" step="any" required></label>'+
    '<label>Smoothing ε<input type="number" name="smoothing" min="0" max="1" step="any" required></label>'+
    '<label>İlk aday<select class="sl-select" name="failFirst"><option value="false">Geçerli</option><option value="true">Hata ve retry probu</option></select></label>'+
    '</div><button type="submit" class="sl-controls-button">Deney dalını uygula</button></form>'+
    '<div class="sl-select-grid"><label>İnceleme<select class="sl-select" name="inspect"></select></label></div></div></details>';
}

export function attachTrainingPanel(panel,session,signal){
  const form=panel.querySelector('form'),inspect=panel.querySelector('[name=inspect]');
  const field=name=>form.elements.namedItem(name);
  let branch;
  function fields(){
    const e=field('experiment').value,epoch=e==='epoch',drop=e==='dropout';
    for(const [key,on] of Object.entries({source:epoch||drop,seed:epoch||drop,epoch,batchSize:epoch,accumulation:epoch,sampler:epoch,honorStop:epoch,
      dropLast:epoch,batchIndex:epoch,mode:drop,probability:drop,smoothing:drop,failFirst:e==='transaction'})){
      field(key).disabled=!on;field(key).closest('label').hidden=!on;
    }
  }
  form.addEventListener('change',fields,{signal});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    session.configureTraining(Object.fromEntries(Object.entries(trainingDefaults).map(([k,v])=>
      [k,typeof v==='number'?field(k).valueAsNumber:typeof v==='boolean'?field(k).value==='true':field(k).value])));
  },{signal});
  inspect.addEventListener('change',()=>session.select(Number(inspect.value)),{signal});
  return frame=>{
    if(branch!==frame.snapshot.branch_id){
      branch=frame.snapshot.branch_id;
      for(const [name,value] of Object.entries(frame.config)) field(name).value=String(value);
      fields();
    }
    const {result}=frame,amount=frame.error?0:result?.plan?.batches.length??result?.x?.shape[0]??
      (result?.curves?seenEpochs(result,frame.snapshot):0);
    const unit=result?.plan?'Batch':result?.curves?'Epoch':'Örnek';
    const key=unit+amount;
    if(inspect.dataset.key!==key){
      inspect.dataset.key=key;
      inspect.replaceChildren(...Array.from({length:amount},(_,i)=>new Option(unit+' '+(result?.curves?i+1:i),String(i))));
    }
    inspect.closest('label').hidden=amount===0;
    inspect.value=String(frame.selection??(result?.plan?frame.config.batchIndex:result?.curves?amount-1:0));
  };
}
