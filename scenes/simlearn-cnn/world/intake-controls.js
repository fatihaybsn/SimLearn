import { casePhaseLabel } from './intake-view.js';
import { classNames,evidenceByClass } from '../engine/curation.js';
import { readLocalManifest } from '../state/local-intake.js';

const reasons={
  multiple_parts:'Birden fazla parça',empty_frame:'Boş kare',occluded:'Hedef seçilemiyor',
  decode_failed:'Görüntü açılamadı',metadata_unavailable:'Kaynakta bu bilgi yok',integrity_mismatch:'SHA-256 uyuşmuyor',
  missing_metadata:'Köken kaydı eksik',permission_denied:'Kullanım izni yok',
  provenance_recorded:'Köken kaydı geçerli',unexpected_channels:'Beklenmeyen kanal sayısı',
  blurred:'Bulanıklık gözlemi',checks_pass:'Kalite kontrolleri geçti',quality_unverified:'Kalite gözlemi eksik',
  two_valid_votes:'İki geçerli oy bekleniyor',label_disagreement:'Etiketçiler anlaşamadı',
  adjudicated:'Hakemle çözüldü',label_agreement:'Etiketçiler uzlaştı',exact_duplicate:'Tam kopya',
  duplicate_label_conflict:'Tam kopyalarda etiket uyuşmazlığı',single_rgb:'Tek parça · RGB',
};
const states={ accepted:'Kabul',rejected:'Ret',review:'İnceleme',passed:'Geçti',unknown:'Belirtilmemiş' };
const formatValue=(value)=>value==null?'—':value===true?'Evet':value===false?'Hayır':String(value);
const label=(id)=>id==null?'—':id+' · '+classNames[id];

export function intakeReadout(frame) {
  const { snapshot,data,selected,visibleGroups }=frame;
  const { type,check,case_id,index,state }=snapshot;
  const specimen=data.cases.find(({ sample_id })=>sample_id===(selected?.kind==='case'?selected.id:case_id));
  const group=selected?.kind==='group'?data.groups.find(({ id })=>id===selected.id):null;
  const local=data.provenance==='local_manifest';
  let text=casePhaseLabel(snapshot);
  if (check) text=case_id+' · '+casePhaseLabel(snapshot)+' · '+(reasons[check.note]??check.note);
  if (type==='route' && check.state==='accepted') text+=' · '+label(specimen?.sample_id===case_id?specimen.decision.truth:data.cases.find((x)=>x.sample_id===case_id)?.decision.truth);
  if (type==='task') text='Tek parça · 0 cıvata / 1 somun / 2 pul';
  if (type==='manifest') text=local?data.cases.length+' kaynak kaydı bağlı':data.groups.length+' fiziksel grup · '+data.product.accepted.length+' kota kaydı';
  if (type==='publish') text=data.product.accepted.length+' kabul kaydı · O04 girdi portu hazır';
  if (group) text=group.id+' · '+group.samples.length+' kayıt · '+label(group.truth);
  if (selected?.kind==='probe') text=data.probe.physical_part_ids.join(' ↔ ')+' · yakın kopya probu';
  return {
    caption:(local?'Yerel manifest':'S01 · Temsili kayıt')+' / '+snapshot.op_id+(frame.historical?' / GEÇMİŞ':''),
    text,meta:data.version+' · '+(index>=2?visibleGroups.length+' görünür fiziksel grup':'Manifest bekleniyor')+' · '+state,
  };
}

export function attachIntakePanel(root,session,signal) {
  const panel=root.querySelector('.sl-intake');
  const find=(name)=>panel.querySelector('[name="'+name+'"]');
  const { cases,groups,samples,classes,field,value }=Object.fromEntries(
    ['cases','groups','samples','classes','field','value'].map((name)=>[name,find(name)]));
  const evidence=panel.querySelector('.sl-evidence');
  const form=panel.querySelector('form');
  const status=panel.querySelector('.sl-upload-status');
  const preview=panel.querySelector('.sl-source-preview');
  let previewFile;
  let previewURL;
  function showPreview(file) {
    if (file===previewFile) return;
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewFile=file;
    previewURL=file?URL.createObjectURL(file):null;
    preview.hidden=!file;
    if (previewURL) preview.src=previewURL;
    else preview.removeAttribute('src');
  }
  signal.addEventListener('abort',()=>showPreview(null),{ once:true });
  let latest;
  let loading=false;
  let requestedSample='';
  let lastEvidence='';
  function options(node,entries,selected) {
    const key=JSON.stringify(entries);
    if (node.dataset.options!==key) {
      node.replaceChildren(...entries.map(([v,text])=>new Option(text,v)));
      node.dataset.options=key;
    }
    node.value=selected;
  }
  function evidenceText(items) {
    const key=JSON.stringify(items);
    if (key===lastEvidence) return;
    lastEvidence=key;
    evidence.replaceChildren(...items.map(([term,definition])=>{
      const row=document.createElement('div');
      const k=document.createElement('dt');
      const v=document.createElement('dd');
      k.textContent=term;
      v.textContent=definition;
      row.append(k,v);
      return row;
    }));
  }

  cases.addEventListener('change',()=>{
    if (!cases.value) session.follow();
    else session.select(cases.value==='probe'?{kind:'probe'}:{ kind:'case',id:cases.value });
  },{ signal });
  groups.addEventListener('change',()=>{ requestedSample='';session.select({ kind:'group',id:groups.value }); },{ signal });
  samples.addEventListener('change',()=>{ requestedSample=samples.value; render(latest); },{ signal });
  for (const control of [classes,field,value]) control.addEventListener('change',()=>{
    session.filters({ classId:classes.value,field:field.value,value:control===field?'all':value.value });
  },{ signal });
  form.addEventListener('submit',async (event)=>{
    event.preventDefault();
    if (loading) return;
    loading=true;
    const expectedBranch=latest.activeBranch;
    status.textContent='Manifest okunuyor…';
    try {
      const images=Array.from(find('images').files);
      const input=await readLocalManifest(find('manifest').files[0],images);
      if (!signal.aborted && session.loadManifest(input,expectedBranch,images)) {
        render(latest);
        status.textContent='Yeni sürüm bağlandı · '+input.dataset_version;
      } else if (!signal.aborted) status.textContent='Etkin dal değişti. Bağlamak için yeniden uygula.';
    } catch (failure) {
      if (!signal.aborted) status.textContent=failure.message;
    } finally { loading=false; }
  },{ signal });

  function render(frame) {
    if (!frame || frame.mode!=='intake') return;
    latest=frame;
    const { data,selected,visibleGroups,snapshot,filters,publishedCases }=frame;
    const record=data.cases.find(({ sample_id })=>sample_id===(selected?.kind==='case'?selected.id:snapshot.case_id));
    const group=selected?.kind==='group'?data.groups.find(({ id })=>id===selected.id):null;
    const visible=data.provenance==='local_manifest'?snapshot.state==='Q08':snapshot.index>=2;
    options(cases,[['','Akışı izle'],...data.cases.map(({ sample_id })=>[sample_id,sample_id]),...(data.probe?[['probe','P07 ↔ P12 probu']]:[])],
      selected?.kind==='probe'?'probe':record?.sample_id??'');
    options(groups,[['','Grup seç'],...(visible?visibleGroups.map(({ id })=>[id,id]):[])],group?.id??'');
    const sample=group?.samples.find(({ sample_id })=>sample_id===requestedSample)??group?.samples[0];
    options(samples,sample?group.samples.map(({ sample_id })=>[sample_id,sample_id]):[['','Kayıt seç']],sample?.sample_id??'');
    classes.value=filters.classId;
    field.value=filters.field;
    const rows=data.product.accepted;
    const vals=[...new Set(rows.map((row)=>row[filters.field]).filter((v)=>v!=null))].sort();
    options(value,[['all','Tüm kayıtlar'],['unknown','Alanı bilinmeyen'],...vals.map((entry)=>[entry,entry])],filters.value);
    const dim=filters.field==='camera'?'Kamera':filters.field==='lighting'?'Işık':'Arka plan';
    const checklist=evidenceByClass(rows,filters.field,filters.value==='unknown'?null:filters.value==='all'?'*':filters.value);
    const items=[
      ['Kapsam',dim+' · '+(filters.value==='unknown'?'Bilinmeyen':filters.value==='all'?'Tümü':filters.value)],
      ...checklist.map(({total,unknown,matched},i)=>[classNames[i],total+' toplam · '+unknown+' kayıtta alan eksik'+(filters.value!=='all'?' · '+matched+' eşleşme':'')]),
    ];
    const opened=[];
    if (selected?.kind==='probe') {
      opened.push(['Kopya bağı',data.probe.physical_part_ids.join(' ↔ ')],['Köken','S01 ayrı grup probu'],
        ['Sonraki adım','O04’e grup kısıtı girdisi']);
    } else if (sample) {
      opened.push(['Örnek',sample.sample_id],['Fiziksel grup',group.id],['Sınıf',label(sample.truth)],
        ['one-hot',sample.one_hot.join(' · ')],['Kamera / ışık',formatValue(sample.camera)+' / '+formatValue(sample.lighting)]);
      if (sample.source_lane) opened.push(['Kaynak kimliği',sample.source_lane+' · kota reçetesi']);
    } else if (record) {
      const { raw,decision,sample_id }=record;
      const votes=raw.ratings??raw.labels_from_reviewers??(raw.proposed_labels??[]);
      opened.push(['Örnek',sample_id],['Dosya',raw.rgb_source_id??'Görsel sağlanmadı'],
        ['Karede hedef',formatValue(raw.parts_in_frame??raw.checks?.parts)]);
      if (raw.checks) {
        opened.push(['Fiziksel grup',formatValue(raw.physical_part_id)],['Oturum / zaman',formatValue(raw.capture_session)+' / '+formatValue(raw.timestamp)],
          ['Kamera / ışık',formatValue(raw.camera)+' / '+formatValue(raw.lighting)],['Mesafe / açı',formatValue(raw.distance)+' / '+formatValue(raw.angle)],
          ['Fon / malzeme',formatValue(raw.background)+' / '+formatValue(raw.material)],['Kaynak / izin',formatValue(raw.source)+' / '+formatValue(raw.usage_permission)],
          ['SHA-256',formatValue(raw.content_hash)],['Kalite kökeni',raw.checks.inspection==='local_bytes'?'Yerel dosya · decode ve SHA-256':'Bildirilen gözlem'],
          ['Decode / kanal',formatValue(raw.checks.decodable)+' / '+formatValue(raw.checks.channels)],
          ['Yön / bulanıklık',formatValue(raw.checks.orientation??raw.checks.orientation_note)+' / '+formatValue(raw.checks.blur)]);
      }
      if (votes.length) opened.push([raw.proposed_labels?'Aday sınıflar':'Etiketçiler',votes.map(label).join(' / ')]);
      if (publishedCases.includes(sample_id)) {
        opened.push(['Karar',states[decision.status]+' · '+(reasons[decision.reason]??decision.reason)]);
        if (decision.canonical_id) opened.push(['Kanonik kayıt',decision.canonical_id]);
        if (decision.truth!=null) opened.push(['Etiket / one-hot',label(decision.truth)+' / '+classNames.map((_,i)=>Number(i===decision.truth)).join(' · ')]);
      } else if (snapshot.case_id===sample_id && snapshot.check) {
        opened.push([casePhaseLabel(snapshot),states[snapshot.check.state]+' · '+(reasons[snapshot.check.note]??snapshot.check.note)]);
      }
    }
    const sourceId=record?.raw.rgb_source_id ?? data.manifest?.raw.find(({ sample_id })=>sample_id===sample?.sample_id)?.rgb_source_id;
    showPreview(session.imageFile(snapshot.snapshot_id,sourceId));
    evidenceText([...opened,...(visible?items:[])]);
  }
  return render;
}
