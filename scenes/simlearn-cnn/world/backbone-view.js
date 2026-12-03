import * as THREE from 'three';
import { backboneLayerProbe, backboneProbe } from '../state/backbone-run.js';
import { color, valueText as val } from './design.js';

export const BACKBONE_TARGET=[-28.8,.62,-26.6];
export const BACKBONE_EYE=[-31.7,30.5,-5.2];
const locations=[-7.2,-.6,6];
const z=-.9;
const olive=0x657548, gold=0xe4a84e, plum=0x70518e;
const tint=[color.dataPale,color.resultPale,color.weightPale];
const shape=xs=>xs.join(' × ');
const number=new Intl.NumberFormat('tr-TR');

export function buildBackboneView(scene,d) {
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='O12 / O28 · CNN backbone';
  root.position.set(BACKBONE_TARGET[0],0,BACKBONE_TARGET[2]-1.8);
  root.add(detail,overview);
  scene.add(root);
  const resources=[],labels=[];
  const box=(parent,x,y,z,w,h,l,hex)=>d.box(parent,[x,y,z],[w,h,l],hex);
  function label(parent,x,z,w,h,text='',y=-.335) {
    const item=d.inscription(parent,[x,y,z],w,h,{text,font:'740 73px Arial',ink:'#3b3024'});
    labels.push(item);
    return item;
  }
  function wire(parent,points,hex,dashed=false) {
    const line=d.segmented(parent,points,hex,dashed);
    resources.push(line.geometry,line.material);
    return line;
  }
  const arrowGeometry=new THREE.ConeGeometry(.27,.59,4);
  const arrowMaterial=new THREE.MeshBasicMaterial({color:color.inference,toneMapped:false});
  resources.push(arrowGeometry,arrowMaterial);
  function arrow(parent,start,end,y,z){
    const beam=d.box(parent,[(start+end-.59)/2,y,z],[end-start-.59,.14,.23],color.inference);
    beam.material=arrowMaterial;
    const head=new THREE.Mesh(arrowGeometry,arrowMaterial);
    head.rotation.z=-Math.PI/2;
    head.position.set(end-.295,y,z);
    parent.add(head);
  }
  box(root,0,-.64,0,25.4,.24,14.1,color.graphite);
  box(root,0,-.49,0,25.2,.09,13.9,color.stone);
  box(root,0,-.40,0,25,.075,13.7,color.paper);
  label(root,-6.05,-6.03,11.78,1.13,'CNN / Topoloji ve backbone');
  const total=label(root,6.1,-6.03,11.1,.65);
  const input=label(root,-8.18,-4.96,7.8,.57);
  const thetaLabel=label(root,8.9,-4.96,6.18,.57);
  const caption=label(detail,-.25,-4.88,8.10,.68);
  const terminalLabel=label(detail,10.68,2.12,2.75,.63);
  const endVector=label(detail,10.65,3.1,3.44,.61);
  const shaft=box(detail,10.66,.20,z,2.19,.91,1.82,plum);
  const terminalBars=Array.from({length:3},(_,i)=>box(detail,10.66+(i-1)*.60,.78,z,.43,.31,.53,plum));
  box(overview,10.66,.15,z,2.32,.80,2.12,color.weightPale);
  const volumeFrames=[];
  const dummy=new THREE.Object3D();
  const routeLine=new THREE.Group();
  detail.add(routeLine);
  for(const [start,end] of [[-11.8,-9.66],[-4.74,-2.86],[1.67,4.04],[7.94,9.47]]){
    arrow(routeLine,start,end,.45,z);
  }
  const shortcut=wire(detail,[[-11.35,.15,1.36],[-11.35,2.3,3.77],[-4.75,3.6,3.77],[2.48,2.3,3.77],[2.48,.15,1.36]],plum);
  const junction=box(detail,2.48,.26,1.36,.48,.48,.48,plum);
  const residualLabel=label(detail,-4.35,4.18,12.7,.71);
  const costs=locations.map((x,i)=>{
    const block=box(detail,x,.05,5.05,1.4,.28,1.02,i===0?color.data:olive);
    const text=label(detail,x,6.03,6.01,.64);
    return {block,text};
  });
  const rfBase=box(detail,10.57,-.06,4.74,3.85,.12,2.57,color.stone);
  const rfPatch=box(detail,10.57,.035,4.74,1.1,.07,1.1,olive);
  const rfLabel=label(detail,10.62,6.27,4.2,.53);
  const rfBeam=d.beam(detail,olive,.065);

  const transform=new THREE.Group();
  transform.position.set(0,0,3.95);
  detail.add(transform);
  const shapesBefore=box(transform,-7.3,.24,0,3.15,.48,.99,color.dataPale);
  const operator=box(transform,0,.27,0,3.4,.54,1.05,plum);
  const shapesAfter=box(transform,7.3,.24,0,3.15,.48,.99,color.resultPale);
  const carrier=box(transform,-5.55,.58,0,.25,.25,.25,gold);
  arrow(transform,-5.55,-1.87,.32,0);
  arrow(transform,1.87,5.55,.32,0);
  const beforeText=label(transform,-7.3,1.06,6.85,.55);
  const opText=label(transform,0,1.06,6.85,.6);
  const afterText=label(transform,7.3,1.06,6.85,.55);
  const transformMaps=[shapesBefore,shapesAfter].map(()=>{
    const material=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide});
    const plane=new THREE.Mesh(d.panelGeometry,material);
    plane.rotation.x=-Math.PI/2;
    transform.add(plane);
    resources.push(material);
    return {plane,key:null,texture:null};
  });
  function setTensor(volume,sample,n,c){
    const [base,overlay]=volume;
    const [,channels,h,w]=sample.shape;
    base.scale.set(1.45+1.9*w/64,.20+.82*channels/64,.46+.95*h/64);
    base.position.y=base.scale.y/2;
    const {plane}=overlay;
    plane.position.set(base.position.x,base.scale.y+.015,0);
    plane.scale.set(base.scale.x,base.scale.z,1);
    if(overlay.key?.sample===sample&&overlay.key.n===n&&overlay.key.c===c)return;
    const start=(n*channels+c)*h*w;
    const channel=sample.values.slice(start,start+h*w);
    const max=channel.reduce((limit,value)=>Math.max(limit,Math.abs(value)),.001);
    const bytes=new Uint8Array(h*w*4);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const value=channel[y*w+x]/max,offset=((h-1-y)*w+x)*4;
      const shade=value<0?[116,79,158]:[195,89,38];
      for(let k=0;k<3;k++)bytes[offset+k]=238+(shade[k]-238)*Math.abs(value);
      bytes[offset+3]=255;
    }
    overlay.texture?.dispose();
    const texture=new THREE.DataTexture(bytes,w,h);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.needsUpdate=true;
    plane.material.map=texture;
    plane.material.needsUpdate=true;
    overlay.texture=texture;
    overlay.key={sample,n,c};
  }
  function animate(progress){
    if(!transform.visible)return;
    carrier.position.x=-5.55+11.1*progress;
    carrier.visible=progress>0&&progress<1;
  }

  function makeStack(x,i) {
    const size=[4.74,4.22,3.65][i];
    box(overview,x,.21,z,size,.9,size,tint[i]);
    const stack=new THREE.InstancedMesh(d.boxGeometry,d.solid(tint[i]),64);
    stack.frustumCulled=false;
    detail.add(stack);
    const plate=new THREE.Mesh(d.panelGeometry,new THREE.MeshBasicMaterial({color:color.tile,side:THREE.DoubleSide}));
    plate.rotation.x=-Math.PI/2;
    plate.scale.set(size,size,1);
    plate.userData.block=i;
    detail.add(plate);
    const marker=box(detail,x,1,z,.22,.08,.22,gold);
    const stripe=box(detail,x,0,z,size+.09,.018,size+.09,gold);
    const title=label(root,x,1.96,6.07,.66);
    const desc=label(detail,x,2.60,6.42,.54);
    const bottom=label(detail,x,3.24,6.4,.55);
    volumeFrames.push({x,size,stack,plate,marker,stripe,title,desc,bottom,texture:null,textureKey:null});
  }
  locations.forEach(makeStack);
  const toThree=xs=>new THREE.Vector3(...xs);
  let near=false;
  let shapes;
  function heatmap(volume,cache,address) {
    const {n,c}=address;
    const signature=volume.textureKey;
    if (!cache||signature?.cache===cache&&signature.n===n&&signature.c===c) return;
    const [,C,H,W]=cache.output.shape;
    const start=(n*C+c)*H*W;
    const values=cache.output.values.slice(start,start+H*W);
    const limit=values.reduce((max,v)=>Math.max(max,Math.abs(v)),.00001);
    const bytes=new Uint8Array(H*W*4);
    for (let h=0;h<H;h++) for (let w=0;w<W;w++) {
      const level=Math.min(1,Math.abs(values[h*W+w])/limit);
      const offset=4*((H-1-h)*W+w);
      bytes.set([232-159*level,224-111*level,202-143*level,255],offset);
    }
    volume.texture?.dispose();
    volume.texture=new THREE.DataTexture(bytes,W,H);
    volume.texture.colorSpace=THREE.SRGBColorSpace;
    volume.texture.needsUpdate=true;
    volume.textureKey={cache,n,c};
    volume.plate.material.map=volume.texture;
    volume.plate.material.needsUpdate=true;
  }
  function paint(frame) {
    const {result,snapshot,error}=frame;
    const plan=result?.plan;
    const probe=plan?backboneProbe(frame):null;
    const blocked=!!error;
    const layer=blocked?null:backboneLayerProbe(frame);
    transform.visible=!!layer;
    if(layer){
      const after=layer.output;
      const [n,c]=layer.coord;
      const inlet=layer.window?.channels[0]?.channel??Math.min(c,layer.input.shape[1]-1);
      setTensor([shapesBefore,transformMaps[0]],layer.input,n,inlet);
      setTensor([shapesAfter,transformMaps[1]],after,n,c);
      operator.material=d.solid(layer.op_id==='O10'?olive:plum);
      beforeText.setText('Giriş C'+inlet+' · '+shape(layer.input.shape));
      opText.setText(layer.name+' · ['+layer.coord.slice(1).join(', ')+']');
      afterText.setText('Çıkış C'+c+' · '+shape(after.shape)+' = '+val(layer.value));
      animate(0);
    }
    total.setText(plan?number.format(plan.parameters)+' θ · '+number.format(plan.macs)+' MAC':'O12 · Plan bekliyor');
    input.setText('L017 · '+(result?.rgb&&!blocked?result.rgb.snapshot_id:'O27 batch.X'));
    thetaLabel.setText('L025 · '+(result?.init&&!blocked?result.init.snapshot_id:'O13 θ'));
    const forwardReady=!blocked&&['head','publish'].includes(snapshot.type)&&!!result?.forward;
    terminalLabel.setText('GAP 64 → O07');
    endVector.setText(forwardReady?'logit · '+val(result.forward.heads[probe.address.n].logits[0]):'NC → 3');
    terminalBars.forEach((bar,i)=>{
      const value=forwardReady?result.forward.heads[probe.address.n].logits[i]:0;
      bar.scale.y=.16+Math.min(1.2,Math.abs(value)*.3);
      bar.position.y=.68+bar.scale.y/2;
      bar.material=d.solid(value<0?color.negative:plum);
    });
    shaft.visible=routeLine.visible=!!plan;
    const residual=snapshot.type==='residual'&&!blocked;
    shortcut.visible=junction.visible=residual;
    residualLabel.setText(residual?(result.residual.projection?'P(x) · 1×1':'x · Özdeş')+' → ⊕ → ['+result.residual.values.map(val).join(', ')+']':'');
    const compare=snapshot.type==='comparison'&&!blocked;
    costs.forEach(({block,text},i)=>{
      block.visible=!blocked&&!residual&&!layer;
      const labelValue=compare?[result.comparison.standard,result.comparison.depthwise,result.comparison.pointwise][i]:
        plan?.blocks[i].macs;
      block.scale.y=.08+(labelValue??0)/(compare?result.comparison.standard:plan?.macs??1)*2.3;
      block.position.y=block.scale.y/2-.07;
      text.setText(block.visible ? (compare?['Standart','Depthwise','Pointwise'][i]+' ': 'MAC / örnek · ')+number.format(labelValue??0):'');
    });
    shapes=plan?.blocks.map(block=>block.output);
    caption.setText(blocked?'Q01 · '+error:probe?'NCHW ['+probe.coord.join(', ')+'] · '+
      (probe.value===undefined?'RF seçimi':('Değer '+val(probe.value)+' · '+probe.cache.revision)):'');
    rfBase.visible=rfPatch.visible=!!probe&&!blocked&&!compare&&!layer;
    rfLabel.setText(rfBase.visible?'RF '+probe.rf.input.realCount+'/'+probe.rf.input.theoreticalCount:'');
    if (rfBase.visible) {
      const [[h0,h1],[w0,w1]]=probe.rf.input.reached.map(axis=>[axis[0],axis.at(-1)+1]);
      const source=plan.input[1];
      rfPatch.scale.set((w1-w0)/source*3.64,.08,(h1-h0)/source*2.38);
      rfPatch.position.set(10.57+((w0+w1)/2/source-.5)*3.64,.08,4.74+((h0+h1)/2/source-.5)*2.38);
    }
    volumeFrames.forEach(({x,size,stack,plate,marker,stripe,title,desc,bottom},i)=>{
      const b=plan?.blocks[i];
      const selected=probe?.address.block===i;
      title.setText('Blok '+(i+1)+(b?' · '+shape(b.output):''));
      desc.setText(b?b.convs.map(conv=>conv.kernel[0]===1?'1×1':'3×3').join(' → ')+' · BN · ReLU'+
        (b.reductions.length?' · '+(b.reductions.length>1?'2× ': '')+'MaxPool':''):'');
      bottom.setText(b?(selected?'Kanal '+probe.address.c+' / '+b.output[0]:'θ '+number.format(b.parameters)):'');
      stack.visible=plate.visible=!!b;
      marker.visible=stripe.visible=!!selected&&!blocked;
      if (!b) return;
      const [C,H,W]=b.output;
      const gap=selected ? .040 : .020;
      stack.count=C;
      for (let c=0;c<C;c++) {
        dummy.position.set(x,.14+c*gap,z);
        dummy.scale.set(size,.009,size);
        dummy.updateMatrix();
        stack.setMatrixAt(c,dummy.matrix);
      }
      stack.instanceMatrix.needsUpdate=true;
      plate.position.set(x,.16+C*gap,z);
      const activeCache=selected&&!blocked?probe.cache:null;
      heatmap(volumeFrames[i],activeCache,probe.address);
      const map=activeCache?volumeFrames[i].texture:null;
      if (plate.material.map!==map) {plate.material.map=map;plate.material.needsUpdate=true;}
      plate.material.color.setHex(map?0xffffff:tint[i]);
      if (marker.visible) {
        const addr=probe.address;
        const y=plate.position.y+.055;
        marker.position.set(x+((addr.w+.5)/W-.5)*size,y,z+((addr.h+.5)/H-.5)*size);
        stripe.position.y=.14+addr.c*gap;
      }
      if (marker.visible&&rfBase.visible) rfBeam.join(marker.position,toThree([rfPatch.position.x,.1,rfPatch.position.z]));
    });
    if (!rfBase.visible) rfBeam.mesh.visible=false;
  }
  function detailAt(visible) {
    near=visible;
    detail.visible=visible;
    overview.visible=!visible;
  }
  detailAt(false);
  return {paint,detailAt,animate,
    targets:()=>near&&shapes?volumeFrames.map(row=>row.plate):[],
    hit({object,uv}) {
      const block=object.userData.block;
      const [,H,W]=shapes[block];
      return {block,h:Math.max(0,Math.min(H-1,Math.floor((1-uv.y)*H))),
        w:Math.max(0,Math.min(W-1,Math.floor(uv.x*W))),c:0};
    },
    dispose() {
      for (const {stack,plate,texture} of volumeFrames) {
        stack.dispose();plate.material.dispose();texture?.dispose();
      }
      labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      transformMaps.forEach(item=>item.texture?.dispose());
      resources.forEach(item=>item.dispose());
      root.removeFromParent();
    },
  };
}
