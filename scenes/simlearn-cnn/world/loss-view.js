import * as THREE from 'three';
import { classNames } from '../engine/curation.js';
import { color, valueText as val } from './design.js';

export const LOSS_TARGET=[33.3,.55,-14.7];
export const LOSS_EYE=[32.9,23.5,0];
const stageX=[-5.4,-1.9,1.6,5.1];
const colors=[color.data,color.result,color.weight,0x674887];
const names=['Logit z','Olasılık p','Hedef t','Gradyan dlogit'];
const phases={ready:0,logit:1,shift:1,softmax:2,target:3,loss:3,reduce:3,gradient:4,publish:4};
const vector=xs=>xs.map(val).join('  /  ');

export function buildLossView(scene,d) {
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
  const rows=new THREE.Group(),measure=new THREE.Group();
  detail.add(rows,measure);
  const classLabels=classNames.map((name,k)=>label(rows,-7.18,-1.89+1.83*k,1.49,.56,name));
  const slots=stageX.map((x,i)=>{
    box(overview,x,-.13,-.2,3.05,.41,5.2,colors[i]);
    box(rows,x,-.246,-.08,3.08,.18,6.02,color.stone);
    label(rows,x,-3.52,3.15,.68,names[i]);
    const bars=classNames.map((_,k)=>{
      const z=-1.89+1.83*k;
      const plinth=box(rows,x,.06,z,2.0,.32,1.07,color.stone);
      const bar=box(rows,x,.30,z,1.88,.35,1.0,colors[i]);
      bar.userData.selection=plinth.userData.selection={klass:k};
      const text=label(rows,x,z,1.76,.61,'',.485);
      return {bar,plinth,text,k};
    });
    return {bars,foot:label(rows,x,3.69,3.18,.59)};
  });
  const edge=slots.map((_,i)=>d.beam(rows,0x545f3d,.065));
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
    rows.visible=!!result?.rows&&!error;
    measure.visible=!!result&&!result.rows&&!error;
    const sample=selection?.sample??0,k=selection?.klass??result?.rows?.[sample].hardTarget??0;
    const row=result?.rows?.[sample];
    const stage=phases[snapshot.type]??0;
    const gradientReady=(snapshot.type==='gradient'||snapshot.type==='publish')&&!!result?.dlogits;
    title.setText(result?.origin??'O14 · Girdi bekliyor');
    io.setText(result?.port?'L038 · '+result.port.snapshot_id:'L038 · O07 logitleri');
    inlet.visible=!!row&&!error&&config.source==='head'&&!frame.historical;
    backboneInlet.visible=!!row&&!error&&config.source==='backbone'&&!frame.historical;
    outlet.visible=gradientReady&&snapshot.state==='Q08'&&!frame.historical&&!error;
    waiting.setText(error?'Q01 · '+error:'');
    if (rows.visible) {
      const raw=snapshot.type==='shift'?row.shifted:row.logits;
      const vectors=[raw,row.probabilities,row.target,gradientReady?result.dlogits.values.slice(sample*3,sample*3+3):null];
      const firstScale=Math.max(1,...raw.map(Math.abs));
      const y=.24;
      classLabels.forEach((text,klass)=>text.setText((klass===k?'▸ ':'')+classNames[klass]));
      slots.forEach(({bars,foot},i)=>{
        const values=stage>=i+1?vectors[i]:null;
        foot.setText(values?(i===1?'◆ '+classNames[row.prediction]:''):
          i===2&&!row.target?'Etiketsiz':i===3&&!result.dlogits?'Eval / Karar':'Bekleniyor');
        const available=i<2||i===2&&!!row.target||i===3&&!!result.dlogits;
        bars.forEach(({bar,plinth,text,k:klass})=>{
          plinth.visible=available;
          const value=values?.[klass];
          bar.visible=value!==undefined;
          const selected=klass===k;
          plinth.material=d.solid(selected?0xe6aa57:color.stone);
          text.setText(bar.visible?val(value):'',selected?'#432514':'#fff9ee');
          if(available)targets.push(plinth);
          if (!bar.visible) return;
          targets.push(bar);
          const height=.15+Math.min(1.26,Math.abs(value)/(i===0?firstScale:1)*1.12);
          bar.position.y=y+height/2;
          bar.scale.y=height;
          bar.material=d.solid(selected?0xe7a54b:value<0?color.negative:colors[i]);
          text.mesh.position.y=y+height+.015;
        });
        const link=edge[i];
        const end=i===0?1:3;
        const z=-1.89+1.83*k;
        const visible=i===0?stage>=2:i<3&&gradientReady;
        const offset=i===1?-.56:0;
        link.join(new THREE.Vector3(stageX[i]+1.09,y,z+offset),
          new THREE.Vector3(stageX[end]-1.09,y,z+offset),Number(visible));
      });
      summary.setText(['loss','reduce','gradient','publish'].includes(snapshot.type)&&row.target?
        'Örnek '+sample+' · CE '+val(row.loss)+' · '+(gradientReady?'L039 / Ters geçiş':'Örnek kaybı'):
        stage>=2?'Karar '+row.prediction+' · '+classNames[row.prediction]:'Örnek '+sample);
    } else if (measure.visible) {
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
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose() {
      labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      resources.forEach(resource=>resource.dispose());
      root.removeFromParent();
    }};
}
