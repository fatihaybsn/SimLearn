import * as THREE from 'three';
import { classNames } from '../engine/curation.js';
import { valueText as val } from './design.js';
import { makeOptics, rgbSurface, spectrum, verticalLabel } from './optics.js';

const source=new THREE.Vector3(-4.36,3.68,-.95);
const left=-2.45,right=2.65,targetX=5.55,gradientX=7.25;
const neutral=0x60505d;
const classColors=[spectrum.amber,spectrum.orchid,spectrum.jade];

export function buildDecisionTrace(parent,d,preview){
  const root=new THREE.Group();
  parent.add(root);
  const optics=makeOptics(),labels=[],geometries=[];
  function label(x,y,z,w,h,text=''){
    const entry=verticalLabel(d,root,x,y,z,w,h,text);
    labels.push(entry);
    return entry;
  }
  const portrait=optics.plate(root);
  portrait.mesh.position.set(-6.64,3.68,-1.2);
  const packet=optics.orb(root,spectrum.amber,.39);
  packet.group.position.copy(source);
  const inputTitle=label(-4.36,2.83,-.82,2.38,.43,'O07 · Giriş');
  const identity=label(-2.55,7.15,-1.2,13,.64);
  const rawTitle=label(left,6.45,-1.5,3.6,.56,'Logitler');
  const scoreTitle=label(right,6.45,-1.9,3.8,.56,'Olasılıklar');
  const targetTitle=label(targetX,6.45,-2.2,2.8,.5,'Hedef');
  const gradientTitle=label(gradientX,6.95,-2.35,2.8,.5,'∂L/∂z');
  const decision=label(1.25,.9,2.2,12,.69);
  const merger=optics.orb(root,spectrum.amber,.61);
  merger.group.position.set(.1,3.82,-.12);
  const method=label(.1,2.43,.28,3.5,.53,'Softmax');
  const rank=[];
  function link(from,to,hue){
    const start=from.clone(),end=to.clone();
    const bend=start.clone().lerp(end,.55);
    bend.z+=.58;
    const curve=new THREE.QuadraticBezierCurve3(start,bend,end);
    const shape=new THREE.TubeGeometry(curve,18,.029,6,false);
    const mesh=new THREE.Mesh(shape,optics.basic(neutral));
    geometries.push(shape);
    root.add(mesh);
    return {curve,mesh,pulse:optics.light(root,hue,.125)};
  }
  const paths=[];
  for(const [k,name] of classNames.entries()){
    const y=5.3-k*1.58,z=-1.52+k*.68;
    const ink=classColors[k];
    const raw=optics.orb(root,ink,.42),score=optics.orb(root,ink,.52),target=optics.orb(root,spectrum.amber,.32),
      grad=optics.orb(root,spectrum.violet,.34);
    raw.group.position.set(left,y,z);
    score.group.position.set(right,y+.18,z-.45);
    target.group.position.set(targetX,y+.18,z-.75);
    grad.group.position.set(gradientX,y+.56,z-.9);
    for(const orb of [raw,score,target,grad])orb.shell.userData.selection={klass:k};
    const strands=[link(source,raw.group.position,ink),link(raw.group.position,merger.group.position,ink),
      link(merger.group.position,score.group.position,ink),link(score.group.position,grad.group.position,ink),
      link(target.group.position,grad.group.position,spectrum.orchid)];
    paths.push(...strands);
    rank.push({raw,score,target,grad,strands,ink,name,
      input:label(left,y-.62,z+.26,2.3,.42),
      result:label(right,y-.51,z-.16,3.3,.51),
      truth:label(targetX,y-.34,z-.46,2,.45),
      derivative:label(gradientX,y+.03,z-.64,2.85,.42),
    });
  }
  let mainPhase=0,selected=0;
  const phaseMap={ready:0,logit:1,shift:1,softmax:2,target:3,loss:3,reduce:3,gradient:4,publish:4};
  function paint(frame,row,sample){
    root.visible=!!row&&!frame.error;
    if(!root.visible)return;
    const {result,snapshot,selection}=frame;
    mainPhase=phaseMap[snapshot.type]??0;
    selected=selection?.klass??row.prediction;
    packet.group.visible=inputTitle.mesh.visible=mainPhase>=1;
    packet.signal(.52);
    const ref=result.port?.sample_refs?.[sample];
    const photo=preview?.(result.port?.source_snapshot_id,sample)?.resize.image;
    portrait.mesh.visible=!!photo;
    if(photo){
      portrait.set([photo],()=>rgbSurface(photo));
      const s=2.76/Math.max(photo.width,photo.height);
      portrait.mesh.scale.set(s*photo.width,s*photo.height,1);
    }
    identity.setText((ref?.sample_id??result.port?.sample_id??'Örnek '+(sample+1))+' · '+result.origin);
    rawTitle.setText(snapshot.type==='shift'?'z − max(z)':'Logitler');
    scoreTitle.mesh.visible=mainPhase>=2;
    merger.group.visible=method.mesh.visible=mainPhase>=2;
    merger.signal(.74);
    const gradients=mainPhase>=4?result.dlogits?.values.slice(sample*3,sample*3+3):null;
    const knownTarget=mainPhase>=3&&!!row.target;
    targetTitle.mesh.visible=knownTarget;
    gradientTitle.mesh.visible=!!gradients;
    rank.forEach(({raw,score,target,grad,result,input,truth,derivative,strands,ink,name},k)=>{
      const logit=(snapshot.type==='shift'?row.shifted:row.logits)[k];
      raw.group.visible=mainPhase>=1;
      score.group.visible=mainPhase>=2;
      target.group.visible=knownTarget;
      grad.group.visible=!!gradients;
      const probability=row.probabilities[k];
      const power=k===row.prediction?1:.15;
      raw.signal(Math.min(1,Math.abs(logit)+.09),logit<0?spectrum.violet:ink);
      score.signal(power*.3+probability*.7);
      score.group.scale.setScalar(.36+Math.sqrt(probability)*.55);
      target.signal(knownTarget?row.target[k]:0);
      grad.signal(gradients?Math.min(1,Math.abs(gradients[k])+.1):0,gradients?.[k]<0?spectrum.violet:spectrum.amber);
      input.setText(mainPhase>=1?val(logit):'');
      result.setText(mainPhase>=2?(k===row.prediction?'◆ ':'')+name+'  %'+val(probability*100):'');
      truth.setText(knownTarget?val(row.target[k]):'');
      derivative.setText(gradients?val(gradients[k]):'');
      strands.forEach(({mesh},i)=>{
        mesh.visible=[mainPhase>=1,mainPhase>=2,mainPhase>=2,!!gradients,!!gradients&&knownTarget][i];
        mesh.material=optics.basic(k===selected?ink:neutral);
      });
    });
    decision.setText(mainPhase<2?'':knownTarget&&['loss','reduce','gradient','publish'].includes(snapshot.type)?
      'Karar '+classNames[row.prediction]+' · çapraz entropi '+val(row.loss):
      'Karar '+classNames[row.prediction]+' · %'+val(100*row.probabilities[row.prediction]));
    animate(1);
  }
  function animate(t){
    paths.forEach(({mesh,pulse,curve},i)=>{
      const stageIndex=i%5;
      pulse.visible=mesh.visible&&t>0&&t<1&&
        (mainPhase===1?stageIndex===0:mainPhase===2?stageIndex===1||stageIndex===2:mainPhase===4&&stageIndex>=3);
      if(pulse.visible)curve.getPoint(t,pulse.position);
    });
  }
  return {paint,animate,targets:()=>root.visible?rank.flatMap(row=>['raw','score','target','grad']
    .map(key=>row[key]).filter(orb=>orb.group.visible).map(orb=>orb.shell)):[],dispose(){
    labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
    geometries.forEach(item=>item.dispose());
    portrait.dispose();optics.dispose();
  }};
}
