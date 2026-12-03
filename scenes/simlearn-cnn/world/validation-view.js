import * as THREE from 'three';
import { color,valueText as val } from './design.js';

export const VALIDATION_TARGET=[37.9,.55,-27.5];
export const VALIDATION_EYE=[36.7,27.2,-6.8];
const olive=0x63734a,plum=0x6c5089,gold=0xe3a147;
export function buildValidationView(scene,d){
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='O30 / O19 · Doğrulama ve seçim';
  root.position.set(VALIDATION_TARGET[0],0,VALIDATION_TARGET[2]);
  root.add(detail,overview);scene.add(root);
  const labels=[],resources=[];
  const box=(g,x,y,z,w,h,l,hex)=>d.box(g,[x,y,z],[w,h,l],hex);
  function label(g,x,z,w,h,text='',y=-.329){
    const item=d.inscription(g,[x,y,z],w,h,{text,font:'740 74px Arial',ink:'#3b3024'});
    labels.push(item);return item;
  }
  function line(points,hex,dashed=false){
    const edge=d.segmented(root,points,hex,dashed);
    resources.push(edge.geometry,edge.material);return edge;
  }
  box(root,0,-.64,0,19.18,.22,11.69,color.graphite);
  box(root,0,-.49,0,18.96,.09,11.44,color.stone);
  box(root,0,-.40,0,18.8,.066,11.3,color.paper);
  label(root,-4.43,-5.03,9.33,1.05,'CNN / Val ve seçim');
  const title=label(root,4.52,-5.03,8.53,.61);
  label(root,0,5.14,17.82,.53,'L052 · Val → O19    /    L053 · Ayrı kalibrasyon    /    Test kilitli');
  const amber=box(detail,6.55,.68,-2.02,3.48,1.28,2.29,olive);
  box(overview,6.55,.52,-2.02,3.48,1.44,2.29,olive);
  const lock=box(root,6.61,.27,2.1,2.20,.78,2.12,color.graphite);
  const best=label(detail,6.53,-.52,4.69,.64);
  const counter=label(detail,6.56,.24,4.71,.63);
  label(root,6.56,3.45,4.56,.62,'TEST · KİLİTLİ');
  const status=label(detail,-1.75,3.86,12.39,.72);
  const route=line([[2.79,-.24,-2.05],[4.74,-.24,-2.05]],olive);
  line([[6.55,-.22,-.76],[6.55,-.22,1.05]],plum,true);
  const columns=Array.from({length:5},(_,i)=>{
    const x=-7.4+i*2.35;
    box(overview,x,-.08,0,1.96,.58,4.7,color.resultPale);
    const base=box(detail,x,-.233,-.1,2.09,.18,6.3,color.stone);
    const name=label(detail,x,2.64,2.11,.58,'',-.134);
    const values=[color.data,plum,olive].map((hex,j)=>{
      const z=-1.87+j*1.63;
      const bar=box(detail,x,.25,z,1.57,.51,1.18,hex);
      bar.userData.selection=i;
      const text=label(detail,x,z,1.42,.54,'',.51);
      return {bar,text,hex};
    });
    return {base,name,values};
  });
  let near=false,targets=[];
  function paint(frame){
    const {snapshot,result,config,error,selection}=frame;
    targets=[];
    title.setText(config.source==='s10'?'S10 · Temsili kayıt':'O30 · Eval/no-grad');
    const index=snapshot.operand??-1;
    const chosen=result?.epochs[selection??index];
    const decision=snapshot.type==='val'?result?.epochs[index-1]?.selection:chosen?.selection;
    const bestEpoch=decision?.best?.epoch;
    const stopped=decision?.stop;
    amber.visible=!!bestEpoch&&!error;
    amber.material=d.solid(stopped?gold:olive);
    lock.visible=true;
    best.setText(bestEpoch?'En iyi epoch '+bestEpoch:'Snapshot bekliyor');
    counter.setText(error?'Q01':stopped?'Dur · sayaç '+decision.badEpochs:decision?'Sayaç '+decision.badEpochs+'/'+config.patience:'');
    status.setText(error?'Q01 · '+error:chosen?'Train CE '+val(chosen.report.train_ce)+' / Val CE '+val(chosen.report.val_ce)+
      ' / Macro F1 '+val(chosen.report.val_macro_f1):'Train CE · Val CE · Macro F1');
    route.visible=amber.visible;
    columns.forEach(({base,name,values},i)=>{
      const row=result?.epochs[i];
      base.visible=!!row&&!error;
      name.setText(row?'Epoch '+row.report.epoch:'');
      values.forEach(({bar,text,hex},j)=>{
        const value=row?[row.report.train_ce,row.report.val_ce,row.report.val_macro_f1][j]:null;
        bar.visible=!!row&&i<=index&&!error&&Number.isFinite(value);
        text.setText(bar.visible?val(value):'','#fff9ee');
        if(!bar.visible)return;
        bar.scale.y=.09+1.02*value;
        bar.position.y=.09+bar.scale.y/2;
        text.mesh.position.y=.104+bar.scale.y;
        bar.material=d.solid(i===(selection??index)?0x9f6c36:hex);
        targets.push(bar);
      });
    });
  }
  function detailAt(on){near=on;detail.visible=on;overview.visible=!on;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){
      labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});resources.forEach(item=>item.dispose());root.removeFromParent();
    }};
}
