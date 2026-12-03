import * as THREE from 'three';
import { color, valueText as val } from './design.js';
import { buildDecisionTrace } from './decision-trace-view.js';

export const LOSS_TARGET=[33.3,3.35,-14.7];
export const LOSS_EYE=[34.7,15.5,5.6];
const stageX=[-5.4,-1.9,1.6,5.1];
const colors=[color.data,color.result,color.weight,0x674887];
const vector=xs=>xs.map(val).join('  /  ');

export function buildLossView(scene,d,preview) {
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='O14 / Karar ve kayıp';
  root.position.set(LOSS_TARGET[0],0,LOSS_TARGET[2]);
  root.add(detail,overview);
  scene.add(root);
  const labels=[], resources=[];
  const box=(g,x,y,z,w,h,l,hex)=>d.box(g,[x,y,z],[w,h,l],hex);
  function label(g,x,z,w,h,text='',y=-.344) {
    const item=d.inscription(g,[x,y,z],w,h,{text,font:'740 74px Arial',ink:'#3b3024'});
    labels.push(item);
    return item;
  }
  function wire(points,hex,dashed=false,parent=root) {
    const line=d.segmented(parent,points,hex,dashed);
    resources.push(line.geometry,line.material);
    return line;
  }
  box(root,0,-.65,0,16.4,.22,11.7,color.graphite);
  box(root,0,-.50,0,16.2,.09,11.52,color.stone);
  box(root,0,-.41,0,16,.067,11.32,color.paper);
  label(root,-4,-4.95,7.61,1.04,'CNN / Karar ve kayıp');
  const title=label(root,3.64,-4.93,7.34,.62);
  const io=label(root,2.8,-4.17,8.35,.53);
  const headLink=[[-8.05,-.32,4.55],[-6.75,-.30,4.55],[-6.75,-.30,3.92]];
  wire(headLink,color.data,true);
  const inlet=wire(headLink,color.data);
  const backboneLink=[[-8.05,-.32,-4.55],[-6.75,-.32,-4.55],[-6.75,-.32,-3.92]];
  const backboneInlet=wire(backboneLink,color.data);
  const gradientLink=[[7.20,-.28,2.6],[7.85,-.27,2.6],[8.10,-.31,3.18]];
  wire(gradientLink,color.weight,true);
  const outlet=wire(gradientLink,color.weight);
  const measure=new THREE.Group();
  detail.add(measure);
  for(const [i,x] of stageX.entries())box(overview,x,-.13,-.2,3.05,.41,5.2,colors[i]);
  const decisionView=buildDecisionTrace(detail,d,preview);
  const costs=[-4.65,0,4.65].map((x,i)=>{
    const bar=box(measure,x,.25,.15,2.56,.68,1.63,colors[i]);
    if (i<2) bar.userData.selection={sample:i};
    const text=label(measure,x,1.74,4.14,.76);
    return {bar,text};
  });
  const summary=label(detail,0,4.75,15.1,.68);
  const waiting=label(detail,0,0,13.9,1.25);
  let near=false,targets=[];
  function paint(frame) {
    const {snapshot,result,config,selection,error}=frame;
    targets=[];
    measure.visible=!!result&&!result.rows&&!error;
    const sample=selection?.sample??0,k=selection?.klass??result?.rows?.[sample].hardTarget??0;
    const row=result?.rows?.[sample];
    const gradientReady=(snapshot.type==='gradient'||snapshot.type==='publish')&&!!result?.dlogits;
    title.setText(result?.origin??'O14 · Girdi bekliyor');
    io.setText(result?.port?'L038 · '+result.port.snapshot_id:'L038 · O07 logitleri');
    inlet.visible=!!row&&!error&&config.source==='head'&&!frame.historical;
    backboneInlet.visible=!!row&&!error&&config.source==='backbone'&&!frame.historical;
    outlet.visible=gradientReady&&snapshot.state==='Q08'&&!frame.historical&&!error;
    waiting.setText(error?'Q01 · '+error:'');
    decisionView.paint(frame,row,sample);
    if (measure.visible) {
      const total=result.total;
      const reduced=['reduce','publish'].includes(snapshot.type);
      const values=[...result.losses,Array.isArray(total.value)?total.numerator:total.value];
      costs.forEach(({bar,text},i)=>{
        bar.visible=i<2||reduced;
        bar.scale.y=.2+values[i];
        bar.position.y=bar.scale.y/2-.32;
        bar.material=d.solid(i===sample?0xe7a54b:colors[i]);
        text.setText(bar.visible?(i<2?'L'+i+' = '+val(values[i]):'Reduction = '+val(values[i])):'');
        if (i<2) targets.push(bar);
      });
      summary.setText(reduced?'Pay '+val(total.numerator)+' / Payda '+val(total.denominator)+' · Ölçek '+vector(total.scales):'S12 · İki unreduced loss');
    } else summary.setText('');
  }
  function detailAt(visible) {near=visible;detail.visible=visible;overview.visible=!visible;}
  detailAt(false);
  return {paint,detailAt,animate:decisionView.animate,targets:()=>near?[...targets,...decisionView.targets()]:[],hit:({object})=>object.userData.selection,
    dispose() {
      decisionView.dispose();
      labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      resources.forEach(resource=>resource.dispose());
      root.removeFromParent();
    }};
}
