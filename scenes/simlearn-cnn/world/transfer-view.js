import * as THREE from 'three';
import { color,valueText as val } from './design.js';

export const TRANSFER_TARGET=[-55.1,.62,-35.65];
export const TRANSFER_EYE=[-55.1,22.1,-18.6];
const olive=0x616f42,plum=0x684f84,amber=0xa36d32;

export function buildTransferView(scene,d){
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='O20 · ResNet18';
  root.position.set(TRANSFER_TARGET[0],0,TRANSFER_TARGET[2]);
  root.add(overview,detail);scene.add(root);
  const labels=[],edges=[];
  const box=(g,x,y,z,w,h,l,hex)=>d.box(g,[x,y,z],[w,h,l],hex);
  function label(g,x,z,w,h,text='',y=-.326){
    const item=d.inscription(g,[x,y,z],w,h,{text,font:'740 74px Arial',ink:'#362d22'});
    labels.push(item);return item;
  }
  function line(points,hex,dashed=false){
    const item=d.segmented(root,points,hex,dashed);edges.push(item);return item;
  }
  box(root,0,-.62,0,22.39,.22,10.78,color.graphite);
  box(root,0,-.48,0,22.16,.09,10.55,color.stone);
  box(root,0,-.4,0,22.01,.067,10.4,color.paper);
  label(root,-5.58,-4.59,10.63,.91,'CNN / ResNet18 transfer');
  const title=label(root,5.47,-4.58,10.25,.66);
  const base=label(root,0,4.61,20.95,.62);
  const path=label(detail,0,1.37,20.06,.59);
  const policy=label(detail,0,2.31,20.06,.60);
  const norm=label(detail,0,3.27,20.06,.55);
  const links=Array.from({length:7},(_,i)=>{
    const x=-9.14+i*3.04,hex=i<6?plum:olive,height=[1.13,1.45,1.39,1.3,1.19,.89,.73][i];
    box(overview,x,.12,-1.27,2.65,.94,2.11,hex);
    const volume=box(detail,x,height/2-.23,-1.27,2.64,height,2.23,hex);
    volume.userData.selection=i;
    const name=label(detail,x,-1.27,2.54,.57,'',height-.218);
    const shape=label(detail,x,.12,2.64,.45);
    if(i<6)line([[x+1.32,-.24,-1.27],[x+1.72,-.24,-1.27]],color.rail);
    const short=i>=1&&i<=4?line([[x-1.28,-.23,-2.4],[x-1.13,.15,-3.46],
      [x+1.13,.15,-3.46],[x+1.28,-.23,-2.4]],i===1?olive:color.data,i!==1):null;
    return {volume,name,shape,short};
  });
  let near=false,targets=[];
  function paint(frame){
    const {snapshot,result,selection,error}=frame;
    const reveal=Math.min(7,snapshot.index-1);
    const layer=result?.layers[selection??Math.max(0,reveal-1)];
    title.setText(error?'O20 · Ayar hatası':'S11 · IMAGENET1K_V1 · Faz '+result.phase);
    path.setText(layer&&reveal>0?layer.input.join('×')+' → '+layer.output.join('×')+' · '+layer.path:'');
    policy.setText(result?'Head η '+val(result.groups[0].lr)+' · '+result.head+' parametre'+
      (result.phase===2?' · Layer4 non-BN η '+val(result.groups[1].lr):' · Backbone eval ve frozen'):'');
    norm.setText(result?'Kısa kenar '+result.normalization.short_edge+' → Center crop '+result.normalization.center_crop+
      ' · μ ['+result.normalization.mean.join(', ')+'] · σ ['+result.normalization.std.join(', ')+']':'');
    base.setText(error??'Scratch 3×64×64 / ResNet18 3×224×224 · BN affine + running sabit');
    targets=[];
    links.forEach(({volume,name,shape,short},i)=>{
      const spec=result?.layers[i],on=i<reveal;
      volume.visible=!!spec;
      volume.material=d.solid(!on?color.rail:(layer===spec?amber:spec.trainable?olive:plum));
      name.setText(spec?.id??'','#fff9ed');
      shape.setText(on&&spec?spec.output.join('×'):'');
      if(short)short.visible=on;
      if(on&&spec)targets.push(volume);
    });
  }
  function detailAt(on){near=on;detail.visible=on;overview.visible=!on;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      edges.forEach(({geometry,material})=>{geometry.dispose();material.dispose();});root.removeFromParent();}};
}
