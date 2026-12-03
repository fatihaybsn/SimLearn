import { flows, stationFlow } from '../state/flow.js';

export function flowMarkup(){
  return '<div class="sl-flow"><div class="sl-flow-actions"><label>Ana akış <select name="journey" class="sl-select">'+
    Object.entries(flows).map(([id,item])=>'<option value="'+id+'">'+item.name+'</option>').join('')+
    '</select></label><button type="button" class="sl-controls-button" name="startFlow">Akışı başlat</button>'+
    '<button type="button" class="sl-controls-button" name="continueFlow" hidden>Sonraki bölüme aktar</button>'+
    '<button type="button" class="sl-controls-button" name="leaveFlow" hidden>Serbest incele</button>'+
    '<details><summary>Giriş / işlem / çıkış</summary><dl class="sl-flow-ports"><dt>Giriş</dt><dd></dd>'+
    '<dt>İşlem</dt><dd></dd><dt>Çıkış</dt><dd></dd></dl></details></div>'+
    '<p class="sl-flow-position" hidden></p></div>';
}

export function attachFlow(panel,session,navigation,signal){
  const select=panel.querySelector('select');
  const start=panel.querySelector('[name=startFlow]');
  const next=panel.querySelector('[name=continueFlow]');
  const leave=panel.querySelector('[name=leaveFlow]');
  leave.addEventListener('click',()=>{session.leaveFlow();navigation.focus();},{signal});
  const status=panel.querySelector('.sl-flow-position');
  const values=[...panel.querySelectorAll('dd')];
  let key;
  start.addEventListener('click',()=>{
    if(session.beginFlow(select.value))navigation.focus();
  },{signal});
  next.addEventListener('click',()=>{
    const edge=session.continueFlow();
    if(edge)navigation.followFlow(edge);
    else navigation.focus();
  },{signal});
  return frame=>{
    const view=frame.journey;
    const nextKey=JSON.stringify([frame.mode,view?.id,view?.index,view?.ready,view?.needsFiles,frame.snapshot.state]);
    if(nextKey===key)return;
    key=nextKey;
    leave.hidden=!view;
    next.hidden=!view?.next;
    next.disabled=!view?.ready||view.needsFiles;
    status.hidden=!view;
    const fields=stationFlow[frame.mode];
    fields.forEach((field,i)=>{values[i].textContent=field;});
    if(!view)return;
    select.value=view.id;
    const {step,input}=view;
    const origin=[input?.sample,input?.revision,input?.weights,
      input?.fingerprint?'SHA '+input.fingerprint.slice(0,12):null].filter(Boolean).join(' · ');
    const suffix=view.needsFiles?'Train kareleri eksik. Veri kökeni bölümünden yerel manifest ve kareleri bağla.':
      view.next?(view.ready?'Sonraki · '+view.next.name:step.gate&&['Q05','Q06'].includes(frame.snapshot.state)?
        'Protokol ve tek kare girdisi panelinden test kilidini yönet.':'Tek adımla veya oynatarak çıkışı hazırla.'):
        view.ready?'Akış tamamlandı.':'Kalan adımları tamamla.';
    status.textContent=(view.index+1)+'/'+view.count+' · '+step.name+' · '+suffix;
    values[0].textContent=step.takes+(origin?' · '+origin:'');
    values[1].textContent=step.makes;
    values[2].textContent=view.next?(view.next.link+' → '+view.next.name):step.output??fields[2];
  };
}
