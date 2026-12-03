import * as THREE from 'three';
import { color,valueText as val } from './design.js';
import { classNames } from '../engine/curation.js';

export const ERROR_TARGET=[61.65,.6,5.4];
export const ERROR_EYE=[61.65,23,22.4];
const plum=0x685085,olive=0x617143,amber=0xa47739;
export const sliceLabels={all:'Tüm test',camera:'Kamera',light:'Işık',background:'Arka plan',group:'Fiziksel grup'};
export const metricLabels={accuracy:'Accuracy',macroF1:'Macro F1',balancedAccuracy:'Balanced accuracy',recall2:'Pul recall'};

export function buildErrorView(scene,d){
  const root=new THREE.Group(),overview=new THREE.Group(),detail=new THREE.Group();
  root.name='O24 · Hata ve grup belirsizliği';
  root.position.set(ERROR_TARGET[0],0,ERROR_TARGET[2]);
  root.add(overview,detail);scene.add(root);
  const labels=[],edges=[];
  const box=(g,x,y,z,w,h,l,hex)=>d.box(g,[x,y,z],[w,h,l],hex);
  function label(g,x,z,w,h,text='',y=-.33){
    const item=d.inscription(g,[x,y,z],w,h,{text,font:'740 74px Arial',ink:'#382c23'});
    labels.push(item);return item;
  }
  function line(points,hex,dashed=false){
    const item=d.segmented(root,points,hex,dashed);edges.push(item);return item;
  }
  box(root,0,-.62,0,21.35,.22,10.40,color.graphite);
  box(root,0,-.48,0,21.12,.09,10.16,color.stone);
  box(root,0,-.40,0,20.99,.067,10.04,color.paper);
  label(root,-5.27,-4.42,9.92,.86,'CNN / Hata dilimleri');
  const source=label(root,5.26,-4.4,9.58,.65);
  const footer=label(root,0,4.52,20.34,.56);
  const connected=line([[1.1,-.23,-5.17],[1.1,-.23,-11.18]],plum,true);
  box(overview,-5.64,.17,-.62,7.71,.94,5.21,color.weightPale);
  box(overview,5.3,.17,-.62,8.55,.94,5.21,color.resultPale);

  const cell=box(detail,-8.0,.37,-1.4,3.54,1.23,2.85,plum);
  const cellName=label(detail,-8,-1.4,3.34,.62,'',.996);
  const counts=label(detail,-7.98,.32,3.74,.6);
  const shelf=label(detail,-1.85,-3.31,7.83,.53);
  const selected=label(detail,-4.42,2.05,11.18,.62);
  const evidence=label(detail,-4.42,2.97,11.18,.59);
  const groupNames=label(detail,5.14,-3.32,8.40,.55);
  const axis=label(detail,5.12,.87,8.67,.51);
  const draw=label(detail,5.09,2.07,8.71,.62);
  const interval=label(detail,5.17,2.98,8.64,.59);
  const marks=Array.from({length:6},(_,i)=>{
    const x=-4.98+i%3*1.92,z=-2.03+Math.floor(i/3)*1.63;
    const block=box(detail,x,.08,z,1.78,.62,1.39,olive);
    return {block,name:label(detail,x,z,1.68,.52,'',.4)};
  });
  const histogram=Array.from({length:10},(_,i)=>{
    const x=1.02+i*.89;
    const block=box(detail,x,.10,-1.02,.75,.8,2.22,olive);
    return {block,text:label(detail,x,-1.02,.73,.53,'',.51)};
  });
  let near=false,targets=[];
  function paint(frame){
    const {snapshot,bound,result,error,config,selection}=frame;
    const {summary,bootstrap,capture}=result??{};
    const phase=snapshot.type,index=snapshot.index;
    const ready=!!summary&&!error;
    const countsVisible=ready&&index>0,bootVisible=!!bootstrap&&['groups','interval','publish'].includes(phase);
    const shownRep=bootstrap?.traces[selection?.replicate??0];
    source.setText(ready?bound.provenance==='live'?'L065 · Yerel test':'L065 · S13 dondurulmuş kayıt':'L065 / L067');
    footer.setText(error?'Q01 · Test satırı ve aynı protokoldeki matris hücresi gerekli':capture?
      'Yeni veri toplama dalı · Yeni ölçüm protokolü gerekir':
      countsVisible?sliceLabels[config.field]+' · '+summary.support+' kare / '+summary.groupCount+' fiziksel grup'+
      (summary.limitedGroups?' · Grup desteği sınırlı':''):'O24 · Aynı test parmak izi');
    connected.visible=ready;
    cell.visible=ready;cellName.setText(ready?classNames[bound.truth]+' → '+classNames[bound.predicted]:'','#fff9f1');
    counts.setText(countsVisible?summary.selected.length+' kayıt':'');
    shelf.setText(countsVisible?'L067 · Hücre kayıtları':'');
    const chosen=summary?.selected[selection?.row??0];
    selected.setText(countsVisible&&chosen?chosen.sample_id+' · '+chosen.group_id:'');
    evidence.setText(countsVisible&&chosen?'Kamera '+(chosen.slices.camera??'yok')+' · Işık '+(chosen.slices.light??'yok')+
      ' · '+(chosen.y_true===chosen.y_pred?'Doğru':summary.finding):'');
    groupNames.setText(bootVisible?'Grup bootstrap · '+metricLabels[bootstrap.metric]:'');
    axis.setText(bootVisible?'0  ───────────  değer  ───────────  1':'');
    draw.setText(bootVisible?'Tekrar '+(shownRep.iteration+1)+' · '+shownRep.support+' kare · '+val(shownRep.value):'');
    interval.setText(bootVisible&&phase!=='groups'?'%95 aralık '+(bootstrap.interval?.map(val).join(' – ')??'tanımsız'):'');
    const start=Math.floor((selection?.row??0)/marks.length)*marks.length;
    targets=[];
    marks.forEach(({block,name},i)=>{
      const item=summary?.selected[start+i];
      block.visible=countsVisible&&!!item;
      name.setText(block.visible?item.sample_id.slice(-8):'','#fff8ee');
      if(!block.visible)return;
      block.userData.selection={row:start+i};
      block.material=d.solid(item===chosen?amber:plum);
      targets.push(block);
    });
    const freq=Array(10).fill(0);
    if(bootVisible)for(const row of bootstrap.traces){
      if(row.value!==null)freq[Math.min(9,Math.floor(row.value*10))]++;
    }
    const max=Math.max(1,...freq),marked=shownRep?.value==null?-1:Math.min(9,Math.floor(shownRep.value*10));
    histogram.forEach(({block,text},i)=>{
      const n=freq[i],height=.10+1.6*n/max;
      block.visible=bootVisible;
      block.scale.y=height;block.position.y=height/2-.09;text.mesh.position.y=height-.074;
      text.setText(bootVisible?String(n):'','#fff8e9');
      block.material=d.solid(i===marked?amber:n?olive:color.graphite);
    });
  }
  function detailAt(on){near=on;detail.visible=on;overview.visible=!on;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      edges.forEach(({geometry,material})=>{geometry.dispose();material.dispose();});root.removeFromParent();}};
}
