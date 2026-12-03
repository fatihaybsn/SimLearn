import * as THREE from 'three';
import { color, valueText as val } from './design.js';
import { pixelEvidence } from '../state/rgb-run.js';
import { channelSurface, makeOptics, rgbSurface, spectrum, verticalLabel } from './optics.js';

export const RGB_TARGET=[-31.2,6.18,.01];
export const RGB_EYE=[-29.4,13.3,22.3];

const steps=['ready','source','crop','flip','light','fit','geometry','scale','normalize','layout','publish'];
const bands=[['R',spectrum.red,[255,119,97]],['G',spectrum.green,[121,227,139]],['B',spectrum.blue,[158,183,255]]];
const framePositions=[[-5.25,6.8,-4.7],[0,7.4,-5],[5.25,8,-5.3]];
const vector=point=>new THREE.Vector3(...point);

export function buildRGBView(scene,d){
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='O31 → O06 → O05 → O27 / Kareden tensöre';
  root.position.x=RGB_TARGET[0];
  root.add(detail,overview);
  scene.add(root);
  const optics=makeOptics(),labels=[],plates=[];
  function label(x,y,z,w,h,text=''){
    const item=verticalLabel(d,detail,x,y,z,w,h,text);
    labels.push(item);
    return item;
  }
  function photograph(parent,x,y,z,accent,width=4.3){
    const group=new THREE.Group();
    parent.add(group);
    group.position.set(x,y,z);
    const line=optics.aperture(group,accent,1);
    line.scale.set(width*.53,width*.53,1);
    line.position.z=-.16;
    const back=d.box(group,[0,0,-.095],[width+.16,width+.16,.15],color.graphite);
    const surface=optics.plate(group);
    surface.mesh.position.z=.015;
    const marker=optics.aperture(group,accent,.13);
    marker.position.z=.055;
    plates.push(surface);
    function shape(w,h){
      const scale=width/Math.max(w,h);
      surface.mesh.scale.set(w*scale,h*scale,1);
      back.scale.set(w*scale+.15,h*scale+.15,.15);
    }
    return {group,surface,marker,shape,setImage(image,xy=null){
      surface.set([image],()=>rgbSurface(image));
      shape(image.width,image.height);
      marker.visible=!!xy;
      if(xy)marker.position.set((xy[0]+.5-image.width/2)*surface.mesh.scale.x/image.width,
        (image.height/2-xy[1]-.5)*surface.mesh.scale.y/image.height,.055);
    }};
  }
  const cards=framePositions.map((position,i)=>{
    const card=photograph(detail,...position,[spectrum.amber,spectrum.amber,spectrum.jade][i]);
    const [x,y,z]=position;
    const title=label(x,y+2.82,z,4.8,.58,['Kaynak kare','Kadraj ve ışık','Resize + dolgu'][i]);
    const note=label(x,y-2.65,z,4.95,.46);
    card.surface.mesh.userData.surface=['source','augment','output'][i];
    return {...card,title,note};
  });
  const arm=framePositions.slice(1).map((to,i)=>{
    const from=vector(framePositions[i]).add(new THREE.Vector3(2.18,0,.06));
    const end=vector(to).add(new THREE.Vector3(-2.18,0,.06));
    const wire=optics.conductor(detail,spectrum.amber,.031);
    wire.join(from,end);
    return {wire,from,end,light:optics.light(detail,spectrum.amber,.105)};
  });
  const sampleLabel=label(0,11.4,-5.6,12,.66);
  const pixelTitle=label(0,6.44,1.18,8,.52);
  const address=label(0,6.02,1.21,8,.43);
  const splitter=optics.orb(detail,spectrum.amber,.48);
  splitter.group.position.set(0,6.12,-1.67);
  const pixelIn=optics.conductor(detail,spectrum.amber);
  const signal=optics.light(detail,spectrum.white,.105);
  const channelCards=bands.map(([name,ink,words],c)=>{
    const card=photograph(detail,0,0,0,ink,2.16);
    const heading=label((c-1)*3.05,3.62,1.74,2.93,.53);
    const wire=optics.conductor(detail,ink,.033);
    card.surface.mesh.userData.surface='output';
    return {...card,heading,wire,ink,words,name};
  });
  const batchTitle=label(5.66,5.54,1.79,3.8,.43);
  const batchSet=Array.from({length:6},(_,i)=>{
    const card=photograph(detail,4.69+i%3*.98,4.8-Math.floor(i/3)*.89,1.92,spectrum.jade,.86);
    card.surface.mesh.userData.surface='batch';
    return card;
  });
  const waiting=label(0,4.7,2,11,1,'Kare bekleniyor');
  const resizeTap=label(-5.97,5.46,1.7,3.22,.43);
  const cropGeometry=new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-.5,-.5,0),new THREE.Vector3(.5,-.5,0),
    new THREE.Vector3(.5,.5,0),new THREE.Vector3(-.5,.5,0),
  ]);
  const cropOutline=new THREE.LineLoop(cropGeometry,optics.basic(spectrum.amber));
  cards[0].group.add(cropOutline);
  const tapNodes=Array.from({length:12},()=>({
    node:optics.light(detail,spectrum.amber,.07),wire:optics.conductor(detail,0x5c4538,.012),
  }));
  const distant=photograph(overview,0,2.3,0,spectrum.amber,3.95);
  distant.group.rotation.y=.35;
  distant.marker.visible=false;
  let current,phase;

  function paint(frame){
    const {result,n,selection,snapshot,stale,error}=frame;
    phase=steps.indexOf(snapshot.type);
    const item=!stale&&!error?result?.items[n]:null;
    const evidence=item?pixelEvidence(result,item,selection):null;
    current={item,evidence,result};
    const has=!!item&&phase>=1;
    const derived=has&&phase>=2;
    const resized=has&&phase>=6;
    const numeric=has&&phase>=7;
    const published=has&&phase>=10;
    waiting.setText(error??(has?'':'Kare bekleniyor'));
    sampleLabel.setText(has?item.ref.sample_id+' · '+result.origin:'');
    for(const [i,card] of cards.entries()){
      card.group.visible=[has,derived,resized][i];
      card.title.mesh.visible=card.group.visible;
      card.note.mesh.visible=card.group.visible;
    }
    if(item)distant.setImage(item.input.image);
    distant.group.visible=!!item;
    if(has){
      cards[0].setImage(item.input.image,evidence.sourceXY);
      cards[0].note.setText(item.input.image.width+' × '+item.input.image.height+' · RGB / 8 bit');
    }
    cropOutline.visible=has&&phase===2&&!!item.augment.crop;
    if(cropOutline.visible){
      const [x,y,right,bottom]=item.augment.crop;
      const w=right-x,h=bottom-y;
      const frame=cards[0].surface.mesh.scale;
      const image=item.input.image;
      cropOutline.scale.set(w*frame.x/image.width,h*frame.y/image.height,1);
      cropOutline.position.set((x+w/2-image.width/2)*frame.x/image.width,(image.height/2-y-h/2)*frame.y/image.height,.065);
    }
    if(derived){
      const image=phase===2?item.augment.cropped??item.augment.image:phase===3?item.augment.flipped??item.augment.image:item.augment.image;
      const xy=phase===2&&item.augment.crop&&evidence.dest?
        evidence.sourceXY.map((value,i)=>value-item.augment.crop[i]):evidence.dest;
      cards[1].setImage(image,xy);
      cards[1].note.setText(phase===2&&item.augment.crop?'Kadraj '+item.augment.crop.join(' · '):
        phase===3&&item.augment.trace?.flip?'Yatay yansıtma':
          item.augment.trace&&phase>=4?'Parlaklık ×'+val(item.augment.trace.brightness):'RGB '+image.width+' × '+image.height);
    }
    if(resized){
      cards[2].setImage(item.resize.image,evidence.trace.xy);
      cards[2].note.setText(item.resize.resized.join(' × ')+' → '+item.resize.image.width+' × '+item.resize.image.height);
    }
    arm[0].wire.mesh.visible=derived && !!item.augment.trace;
    arm[1].wire.mesh.visible=resized;
    splitter.group.visible=numeric;
    pixelIn.mesh.visible=numeric;
    if(numeric){
      const p=cards[2].marker.position.clone().add(cards[2].group.position);
      pixelIn.join(p,splitter.group.position);
      splitter.signal(.8);
    }
    pixelTitle.setText(numeric?(phase===7?'RGB 0–255 → 0–1':phase===8?'Kanal standardizasyonu':phase===9?'Üç ayrı sayısal kanal':'O27 · Modele hazır NCHW'):'');
    address.setText(numeric?'Piksel ['+evidence.trace.xy.join(', ')+'] · RGB '+evidence.trace.rgb.join(' / '):'');
    resizeTap.setText(resized?(evidence.trace.padding?'Sabit dolgu pikseli':evidence.trace.terms.length+' kaynak katkısı'+
      (evidence.trace.terms.length>tapNodes.length?' · ilk '+tapNodes.length:'')):'');
    const visibleTaps=resized?evidence.trace.terms.slice(0,tapNodes.length):[];
    tapNodes.forEach(({node,wire},i)=>{
      const term=visibleTaps[i];
      node.visible=wire.mesh.visible=!!term;
      if(!term)return;
      const columns=Math.min(4,visibleTaps.length);
      node.position.set(-6.82+(i%columns)*.43,4.1+Math.floor(i/columns)*.33,1.76);
      node.scale.setScalar(.055+.18*Math.sqrt(term.weight));
      wire.join(node.position,vector([-5.03,4.47,1.75]));
    });
    const tensor=item?.tensor;
    const tensor4=tensor&&{shape:[1,...tensor.shape],values:tensor.values};
    const signed=phase>=8;
    const [px,py]=evidence?.trace.xy??[0,0];
    channelCards.forEach((card,c)=>{
      card.group.visible=card.wire.mesh.visible=numeric;
      card.heading.setText(numeric?card.name+'  '+val(signed?evidence.normalized[c]:evidence.trace.rgb[c]/result.recipe.divisor):'');
      if(!numeric)return;
      if(signed)card.surface.set([tensor,c],()=>channelSurface(tensor4,0,c,{limit:3}));
      else {
        card.surface.set([item.resize.image,c,'float'],()=>{
          const image=item.resize.image, raw=image.bytes(), bytes=new Uint8Array(image.width*image.height*4);
          for(let i=0;i<bytes.length/4;i++){
            for(let k=0;k<3;k++)bytes[i*4+k]=Math.round(card.words[k]*raw[i*3+c]/result.recipe.divisor);
            bytes[i*4+3]=255;
          }
          return {bytes,width:image.width,height:image.height};
        });
      }
      const [,h,w]=tensor.shape;
      card.shape(w,h);
      card.marker.position.set((px+.5-w/2)*card.surface.mesh.scale.x/w,(h/2-py-.5)*card.surface.mesh.scale.y/h,.06);
      card.marker.visible=true;
    });
    batchTitle.setText(published?result.batch.X.shape.join(' × ')+' · örnek '+(n+1)+'/'+result.items.length:'');
    const page=Math.floor(n/6)*6;
    batchSet.forEach((card,i)=>{
      const example=published?result.items[page+i]:null;
      card.group.visible=!!example;
      if(!example)return;
      card.setImage(example.resize.image);
      card.marker.visible=page+i===n;
      card.marker.position.set(0,0,.07);
      card.marker.scale.setScalar(.48);
      card.surface.mesh.userData.n=page+i;
    });
    animate(1);
  }
  function animate(progress){
    const flipping=phase===3&&current.item?.augment.trace?.flip;
    cards[1].group.scale.x=flipping?(progress<.5?-1:1)*Math.max(.08,Math.abs(2*progress-1)):1;
    for(const [i,edge] of arm.entries()){
      edge.light.visible=edge.wire.mesh.visible&&phase===(i===0?3:6)&&progress<1;
      if(edge.light.visible)edge.light.position.lerpVectors(edge.from,edge.end,progress);
    }
    const t=phase===9?THREE.MathUtils.smoothstep(progress,0,1):1;
    channelCards.forEach((card,c)=>{
      card.group.position.set((c-1)*(1.06+1.99*t),4.69+c*.09,1.38+(c-1)*.29*t);
      if(card.group.visible)card.wire.join(splitter.group.position,card.group.position,card.ink);
    });
    signal.visible=splitter.group.visible&&(phase===7||phase===8||phase===9)&&progress<1;
    if(signal.visible)signal.position.lerpVectors(pixelIn.mesh.position,splitter.group.position,progress);
  }
  function detailAt(on){detail.visible=on;overview.visible=!on;}
  detailAt(false);
  return {paint,animate,detailAt,targets:()=>detail.visible?
    [...cards,...channelCards,...batchSet].filter(card=>card.group.visible).map(card=>card.surface.mesh):[],
    hit({object,uv}){
      const {surface,n,imageSize:[w,h]}=object.userData;
      if(surface==='batch')return {surface,n};
      const xy=[Math.min(w-1,Math.floor(uv.x*w)),Math.min(h-1,Math.floor((1-uv.y)*h))];
      if(surface!=='augment')return {surface,x:xy[0],y:xy[1]};
      const {augment}=current.item;
      const source=phase===2&&augment.crop?xy.map((value,i)=>value+augment.crop[i]):augment.trace?.address(...xy)??xy;
      return {surface:'source',x:source[0],y:source[1]};
    },
    dispose(){
      plates.forEach(plate=>plate.dispose());
      cropGeometry.dispose();
      labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      optics.dispose();root.removeFromParent();
    },
  };
}
