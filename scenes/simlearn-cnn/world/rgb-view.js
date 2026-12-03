import * as THREE from 'three';
import { color, valueText } from './design.js';
import { pixelEvidence } from '../state/rgb-run.js';

export const RGB_TARGET=[-31.2,0.47,2.02];
export const RGB_EYE=[-27.5,27.4,15.6];
const phases=['ready','source','crop','flip','light','fit','geometry','scale','normalize','layout','publish'];
const channels=['R','G','B'];
const inks=[0xaf492c,0x556135,0x5f528d];
const length=4.25;
const labelColor='#493522';
const format=values=>values?.map(valueText).join('  ')??'';
const clamp=value=>Math.max(0,Math.min(1,value));

export function buildRGBView(scene,d) {
  const root=new THREE.Group();
  root.name='O31 → O06 → O05 → O27 / RGB';
  root.position.set(RGB_TARGET[0],0,0);
  scene.add(root);
  const labels=[];
  const own=[];
  const box=(parent,position,scale,hex)=>d.box(parent,position,scale,hex);
  function label(parent,position,width,height,text='',options={}) {
    const entry=d.inscription(parent,position,width,height,{text,ink:labelColor,...options});
    labels.push(entry);
    return entry;
  }
  function line(parent,points,ink,dashed) {
    const obj=d.segmented(parent,points,ink,dashed);
    own.push(obj.geometry,obj.material);
    return obj;
  }
  box(root,[0,-0.69,0],[14.25,0.18,20.6],color.graphite);
  box(root,[0,-0.545,0],[14,0.12,20.36],color.stone);
  box(root,[0,-0.471,0],[13.75,0.035,20.1],color.paper);
  box(root,[-6.55,-0.442,-8.92],[0.16,0.045,1.72],color.data);
  label(root,[-0.05,-0.438,-9.23],12.65,1.04,'RGB / Kareden tensöre',{font:'750 95px Arial',align:'left'});
  const subtitle=label(root,[-0.05,-0.437,-8.39],12.6,0.63,'',{font:'700 68px Arial',align:'left'});
  line(root,[[-6.68,-0.43,-7.88],[6.68,-0.43,-7.88]],color.rail);
  line(root,[[6.54,-0.43,7.76],[-6.54,-0.43,7.76]],color.rail);
  const connection=new THREE.Group();
  connection.position.x=-RGB_TARGET[0];
  root.add(connection);
  const inRoute=[[-32.3,-0.36,11.45],[-32.3,-0.35,10.42],[-36.1,-0.30,10.42],[-36.1,-0.23,7.7]];
  line(connection,inRoute,color.result,true);
  const linked=line(connection,inRoute,color.result,false);
  label(root,[-3.23,-0.423,9.2],6.05,0.58,'L008 / L009 · O04 → RGB',{font:'700 74px Arial'});
  line(root,[[4.8,-0.30,5.81],[4.8,-0.30,7.75],[5.95,-0.31,7.75]],color.weight,true);
  box(root,[6.05,-0.306,7.75],[0.28,0.12,0.35],color.weight);
  label(root,[3.08,-0.407,9.2],7.16,0.58,'L017 · batch.X → model (planlanan)',{font:'700 66px Arial'});

  const detail=new THREE.Group();
  root.add(detail);
  let near=true;
  const overview=new THREE.Group();
  root.add(overview);
  for (const [x,hex] of [[-4.55,color.graphite],[0,color.data],[4.55,color.weight]]) {
    box(overview,[x,-0.25,-5.15],[3.88,0.43,3.65],hex);
  }
  box(overview,[-0.46,-0.16,3.05],[6.43,0.56,3.3],color.weightPale);
  box(overview,[4.84,-0.10,3.05],[2.72,0.66,3.3],color.resultPale);
  overview.visible=false;
  function textureMesh(parent,track=true) {
    const material=new THREE.MeshBasicMaterial({toneMapped:false,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(d.panelGeometry,material);
    mesh.rotation.x=-Math.PI/2;
    parent.add(mesh);
    if (track) own.push(material);
    return mesh;
  }
  function changeTexture(mesh,data,w,h) {
    if (mesh.material.map) mesh.material.map.dispose();
    const map=new THREE.DataTexture(data,w,h,THREE.RGBAFormat);
    map.colorSpace=THREE.SRGBColorSpace;
    map.flipY=true;
    map.magFilter=THREE.NearestFilter;
    map.minFilter=THREE.NearestFilter;
    map.needsUpdate=true;
    mesh.material.map=map;
    mesh.material.needsUpdate=true;
  }
  function rgbaFor(image) {
    const rgb=image.bytes();
    const rgba=new Uint8Array(image.width*image.height*4);
    for (let i=0,j=0;i<rgb.length;i+=3,j+=4) {
      rgba[j]=rgb[i]; rgba[j+1]=rgb[i+1]; rgba[j+2]=rgb[i+2]; rgba[j+3]=255;
    }
    return rgba;
  }

  function plate(x,z,title,surface) {
    const group=new THREE.Group();
    group.position.set(x,0,z);
    detail.add(group);
    const bezel=box(group,[0,0.045,0],[length+0.12,0.20,length+0.12],color.graphite);
    box(group,[0,-0.208,0],[2.8,0.44,2.15],color.stone);
    const mesh=textureMesh(group);
    mesh.position.y=0.151;
    mesh.userData.surface=surface;
    const outline=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.5,0,-0.5),new THREE.Vector3(0.5,0,-0.5),
      new THREE.Vector3(0.5,0,0.5),new THREE.Vector3(-0.5,0,0.5),
    ]), new THREE.LineBasicMaterial({color:0xffd85d,depthTest:false}));
    outline.renderOrder=7;
    group.add(outline);
    own.push(outline.geometry,outline.material);
    const name=label(group,[0,-0.428,2.56],4.56,0.66,title,{font:'750 79px Arial'});
    const status=label(group,[0,-0.427,3.09],4.58,0.51,'',{font:'700 70px Arial'});
    let current;
    return {
      group,mesh,bezel,name,status,
      image(image) {
        mesh.visible=!!image;
        if (!image || image===current) return;
        current=image;
        changeTexture(mesh,rgbaFor(image),image.width,image.height);
        const scale=length/Math.max(image.width,image.height);
        mesh.scale.set(image.width*scale,image.height*scale,1);
        mesh.userData.size=[image.width,image.height];
      },
      mark(xy,size=1) {
        outline.visible=!!xy && mesh.visible;
        if (!outline.visible) return;
        const [w,h]=mesh.userData.size;
        const a=mesh.scale.x/w,b=mesh.scale.y/h;
        outline.position.set((xy[0]+0.5)*a-mesh.scale.x/2,0.184,(xy[1]+0.5)*b-mesh.scale.y/2);
        outline.scale.set(a*size,1,b*size);
      },
    };
  }
  const raw=plate(-4.55,-5.18,'O31 · RGB HWC','source');
  const aug=plate(0,-5.18,'O06 · Train / Eval','augment');
  const geo=plate(4.55,-5.18,'O05 · Resize / Pad','output');
  const cage=box(detail,[4.55,0.115,-5.18],[length+0.10,0.064,length+0.10],color.weight);
  const a=new THREE.Vector3(-2.38,0.28,-5.18), b=new THREE.Vector3(-2.18,0.28,-5.18);
  const c=new THREE.Vector3(2.19,0.28,-5.18), e=new THREE.Vector3(2.38,0.28,-5.18);
  const first=d.beam(detail,color.data,0.075), second=d.beam(detail,color.data,0.075);
  const evalRoute=line(detail,[[-4.55,0.075,-3.66],[-4.55,0.075,-1.87],[4.55,0.075,-1.87],[4.55,0.075,-3.0]],color.result,true);
  const route=[new THREE.Vector3(4.55,0.17,-2.97),new THREE.Vector3(4.55,0.17,0.2),new THREE.Vector3(0,0.18,0.2)];
  const down=[d.beam(detail,color.weight,0.063),d.beam(detail,color.weight,0.063)];
  const beacon=box(detail,[0,0,0],[0.24,0.24,0.24],color.data);
  const probeMaterial=new THREE.MeshBasicMaterial({color:0xffc15d,toneMapped:false});
  const probe=new THREE.Mesh(d.boxGeometry,probeMaterial);
  probe.scale.set(0.28,0.20,0.28);
  detail.add(probe);
  own.push(probeMaterial);
  const track=box(detail,[-0.22,-0.286,3.28],[7.06,0.31,6.13],0xdad1c4);
  const channelsRoot=new THREE.Group();
  channelsRoot.position.set(-0.42,0,3.00);
  detail.add(channelsRoot);
  const channelPlates=channels.map((name,index)=>{
    const group=new THREE.Group();
    channelsRoot.add(group);
    box(group,[0,0,0],[3.55,0.14,3.55],inks[index]);
    const mesh=textureMesh(group);
    mesh.scale.set(3.35,3.35,1);
    mesh.position.y=0.079;
    mesh.userData.surface='output';
    const mark=box(group,[0,0.123,0],[0.11,0.058,0.11],0xffd85d);
    const railLabel=label(detail,[-2.96+index*2.44,-0.099,6.23],2.16,0.43,name,{font:'750 65px Arial'});
    return {group,mesh,mark,railLabel};
  });
  const channelTitle=label(detail,[-0.51,-0.105,6.82],6.9,0.78,'O05 · HWC → CHW',{font:'760 83px Arial'});
  const statsLabel=label(detail,[-0.51,-0.104,7.39],7.25,0.54,'',{font:'680 65px Arial'});

  const magnifier=new THREE.Group();
  magnifier.position.set(-5.13,-0.025,3.43);
  detail.add(magnifier);
  box(magnifier,[0,-0.19,0],[2.75,0.4,5.22],0xe3d7c7);
  const magnifyTitle=label(detail,[-5.13,-0.426,6.82],3.5,0.76,'O05 · Filtre izi',{font:'750 77px Arial'});
  const tapsLabel=label(detail,[-5.13,-0.425,7.39],3.22,0.54,'',{font:'720 66px Arial'});
  // One weighted height per tap when it fits. At wider kernels the full trace remains inspectable.
  const columns=new THREE.InstancedMesh(d.boxGeometry,d.solid(0xffffff),144);
  const o=new THREE.Object3D();
  const pixelColor=new THREE.Color();
  columns.frustumCulled=false;
  magnifier.add(columns);

  const batchRoot=new THREE.Group();
  batchRoot.position.set(4.8,0,3.15);
  detail.add(batchRoot);
  const batchBase=box(batchRoot,[0,-0.20,0],[3.25,0.43,5.22],0xe3d7c7);
  const batchTitle=label(detail,[4.77,-0.426,6.62],3.65,0.76,'O27 · NCHW',{font:'760 83px Arial'});
  const batchStatus=label(detail,[4.77,-0.425,7.14],3.4,0.54,'',{font:'715 69px Arial'});
  const batchBlocks=[];
  let priorTensor,priorBatch,priorPage;
  const heatmap=(values,area,index)=>{
    const rgba=new Uint8Array(area*4);
    for (let i=0;i<area;i++) {
      const j=i*4;
      const v=values[index*area+i];
      const strength=Math.min(1,Math.abs(v)/3);
      const tint=v<0?[94,68,132]:[176,68,35];
      for (let c=0;c<3;c++) rgba[j+c]=Math.round(239+(tint[c]-239)*strength);
      rgba[j+3]=255;
    }
    return rgba;
  };
  function drawBatch(items,selected) {
    const page=Math.floor(selected/6)*6;
    const visible=items.slice(page,page+6);
    if (priorBatch!==items || priorPage!==page) {
      batchRoot.remove(...batchBlocks.map(block=>block.group));
      for (const block of batchBlocks) {
        block.mesh.material.map?.dispose();
        block.mesh.material.dispose();
      }
      batchBlocks.length=0;
      const step=Math.min(2.07,4.79/visible.length);
      visible.forEach((item,index)=>{
        const group=new THREE.Group();
        group.position.z=(index-(visible.length-1)/2)*step;
        batchRoot.add(group);
        for (let c=0;c<3;c++) box(group,[0,0.12+c*0.14,0],[2.69,0.108,Math.max(0.035,step*0.80)],inks[c]);
        const mesh=textureMesh(group,false);
        const [,h,w]=item.tensor.shape;
        changeTexture(mesh,heatmap(item.tensor.values,h*w,2),w,h);
        mesh.position.y=0.47;
        mesh.scale.set(2.59,step*0.77,1);
        mesh.userData.surface='batch';
        mesh.userData.n=page+index;
        const marker=box(group,[1.42,0.33,0],[0.28,0.49,step*.73],color.data);
        batchBlocks.push({group,mesh,marker,item});
      });
      priorBatch=items;
      priorPage=page;
    }
    batchBlocks.forEach(block=>{ block.marker.visible=block.mesh.userData.n===selected; });
  }

  function updateChannels(item,evidence,phase,display) {
    const {tensor,resize}=item;
    const {width:w,height:h}=resize.image;
    const area=w*h;
    channelsRoot.visible=display;
    if (!display) return;
    const key=[tensor,phase];
    const xy=evidence.trace.xy;
    const signed=phase>=phases.indexOf('normalize');
    channelPlates.forEach(({group,mesh,mark,railLabel},index)=>{
      group.visible=phase>=phases.indexOf('layout') || !index;
      group.position.set((index-1)*1.55,index*0.72+0.14,(index-1)*-0.55);
      if (phase<phases.indexOf('layout')) group.position.set(0,0.24,0);
      if (priorTensor?.[0]!==key[0] || priorTensor?.[1]!==key[1]) {
        const rgba=signed?heatmap(tensor.values,area,index):rgbaFor(resize.image);
        changeTexture(mesh,rgba,w,h);
        mesh.userData.size=[w,h];
      }
      mark.position.x=((xy[0]+0.5)/w-0.5)*mesh.scale.x;
      mark.position.z=((xy[1]+0.5)/h-0.5)*mesh.scale.y;
      const values=signed?evidence.normalized:evidence.trace.rgb.map(v=>v/255);
      railLabel.setText(phase>=phases.indexOf('normalize')?channels[index]+' / '+valueText(values[index]):'');
    });
    priorTensor=key;
  }

  function drawWeights(trace) {
    const terms=trace.terms;
    columns.count=Math.min(terms.length,144);
    const coordsX=[...new Set(terms.map(({xy})=>xy[0]))];
    const coordsY=[...new Set(terms.map(({xy})=>xy[1]))];
    const minX=coordsX[0]??0,minY=coordsY[0]??0;
    const sx=2.36/(coordsX.at(-1)-minX+1||1);
    const sy=4.66/(coordsY.at(-1)-minY+1||1);
    const max=terms.reduce((m,{weight})=>Math.max(m,weight),0);
    for (let index=0;index<columns.count;index++) {
      const {xy:[x,y],weight,rgb}=terms[index];
      const height=0.075+1.58*weight/max;
      o.position.set((x-minX+0.5)*sx-1.18,height/2,(y-minY+0.5)*sy-2.33);
      o.scale.set(sx*.83,height,sy*.83);
      o.updateMatrix();
      columns.setMatrixAt(index,o.matrix);
      pixelColor.setRGB(...rgb.map(v=>v/255),THREE.SRGBColorSpace);
      columns.setColorAt(index,pixelColor);
    }
    columns.instanceMatrix.needsUpdate=true;
    if (columns.instanceColor) columns.instanceColor.needsUpdate=true;
    tapsLabel.setText(trace.padding?'PAD · sabit RGB':terms.length+' kaynak terimi'+(terms.length>144?' · ilk 144':''));
  }

  let info=null;
  function paint(frame) {
    const {result,n,selection,snapshot,stale}=frame;
    const phase=phases.indexOf(snapshot.type);
    const item=result?.items[n];
    linked.visible=phase>=1 && !stale && result?.config.source==='local';
    subtitle.setText((result?.origin??'GİRDİ BEKLENİYOR')+'   /   '+snapshot.op_id);
    const hasSource=!!item && phase>=1 && !stale;
    const hasAug=hasSource && phase>=2;
    const hasGeo=hasSource && phase>=phases.indexOf('geometry');
    const hasBatch=hasSource && phase>=phases.indexOf('publish');
    const hasChannels=hasSource && phase>=phases.indexOf('scale');
    const evidence=hasSource?pixelEvidence(result,item,selection):null;
    raw.image(hasSource?item.input.image:null);
    const isCrop=snapshot.type==='crop';
    aug.image(hasAug?(isCrop?item.augment.cropped:phase<phases.indexOf('light')?item.augment.flipped??item.augment.image:item.augment.image):null);
    geo.image(hasGeo?item.resize.image:null);
    cage.visible=hasGeo;
    raw.mark(evidence?.sourceXY,2);
    aug.mark(hasAug?(isCrop && evidence.dest?evidence.sourceXY.map((xy,i)=>xy-item.augment.crop[i]):evidence.dest):null,2);
    geo.mark(hasGeo?evidence?.trace.xy:null);
    raw.status.setText(hasSource?item.input.image.width+'×'+item.input.image.height+' · EXIF '+item.input.orientation:'RGB kaynağı');
    aug.status.setText(hasAug?item.augment.trace?(isCrop?'Kadraj '+item.augment.crop.join(' / '):phase<phases.indexOf('light')?
      (item.augment.trace.flip?'X ekseni yansıtıldı':'X ekseni korundu'):'Parlaklık ×'+valueText(item.augment.trace.brightness)):'Eval / kimlik':'Train dönüşümü');
    geo.status.setText(hasGeo?item.resize.resized.join('×')+' → '+result.recipe.size+'²':'Half-up · antialias');
    columns.visible=hasGeo;
    if (hasGeo) drawWeights(evidence.trace);
    else tapsLabel.setText('');
    track.visible=hasChannels;
    if (item && evidence) updateChannels(item,evidence,phase,hasChannels);
    else channelsRoot.visible=false;
    if (!hasChannels) for (const {railLabel} of channelPlates) railLabel.setText('');
    channelTitle.setText(phase>=9?'O05 · CHW':phase>=8?'O05 · Normalize':phase>=7?'O05 · u / 255':'O05 · HWC → CHW');
    statsLabel.setText(phase>=8&&evidence?'z  '+format(evidence.normalized):phase>=7&&evidence?'u/255  '+format(evidence.trace.rgb.map(u=>u/result.recipe.divisor)):'');
    batchRoot.visible=hasBatch;
    batchBase.visible=hasBatch;
    if (hasBatch) drawBatch(result.items,n);
    batchStatus.setText(hasBatch?result.batch.X.shape.join(' × ')+' / n='+n:'');
    info={phase,route:hasAug,geometry:hasGeo,channel:hasChannels,item,evidence};
    animate(1);
  }

  const v=new THREE.Vector3();
  function animate(progress) {
    if (!info) return;
    const {phase,route:augLive,geometry,channel}=info;
    const mix=clamp(progress);
    probe.visible=near && !!info.evidence?.dest && !!info.item?.augment.trace && (phase===3 || phase===4);
    if (probe.visible) {
      const item=info.item;
      const {evidence}=info;
      const {width,height}=item.augment.image;
      const start=item.augment.crop?evidence.sourceXY[0]-item.augment.crop[0]:evidence.sourceXY[0];
      const end=evidence.dest[0];
      const col=phase===3?start+(end-start)*mix:end;
      const scale=length/Math.max(width,height);
      probe.position.set((col+0.5-width/2)*scale,0.43,(evidence.dest[1]+0.5-height/2)*scale-5.18);
      const rgb=phase===4?item.augment.trace.brightnessAt(evidence.beforeLight,mix):evidence.inRGB;
      probeMaterial.color.setRGB(...rgb.map(u=>u/255),THREE.SRGBColorSpace);
    }
    const throughAug=!!info.item?.augment.trace;
    evalRoute.visible=geometry && !throughAug;
    first.join(a,b,augLive&&throughAug?(phase===3?mix:1):0);
    second.join(c,e,geometry&&throughAug?(phase===6?mix:1):0);
    down.forEach((edge,i)=>edge.join(route[i],route[i+1],geometry?(phase===6?mix:1):0));
    beacon.visible=near && geometry && phase===6;
    if (beacon.visible) {
      const segment=mix<0.5?0:1;
      beacon.position.copy(v.copy(route[segment]).lerp(route[segment+1],mix*2-segment)).y=0.32;
    }
    if (channel && phase===9) {
      channelPlates.forEach(({group},index)=>{group.position.y=0.14+index*0.72*(0.15+0.85*mix);});
    }
  }

  return {
    paint,animate,
    detailAt(value) { near=value; detail.visible=value; overview.visible=!value; },
    targets() {
      if (!near) return [];
      const candidates=[raw.mesh,aug.mesh,geo.mesh].filter(mesh=>mesh.visible);
      if (channelsRoot.visible) candidates.push(...channelPlates.filter(({group})=>group.visible).map(({mesh})=>mesh));
      if (batchRoot.visible) candidates.push(...batchBlocks.map(({mesh})=>mesh));
      return candidates;
    },
    hit({object,uv}) {
      if (object.userData.surface==='batch') return {surface:'batch',n:object.userData.n};
      const [w,h]=object.userData.size;
      const xy=[Math.min(w-1,Math.floor(uv.x*w)),Math.min(h-1,Math.floor((1-uv.y)*h))];
      if (object.userData.surface==='augment') {
        const source=info.phase===2?xy.map((v,i)=>v+info.item.augment.crop[i]):info.item.augment.trace?.address(...xy)??xy;
        return {surface:'source',x:source[0],y:source[1]};
      }
      return {surface:object.userData.surface,x:xy[0],y:xy[1]};
    },
    dispose() {
      for (const {mesh} of labels) {mesh.material.map.dispose();mesh.material.dispose();}
      for (const mesh of [raw.mesh,aug.mesh,geo.mesh,...channelPlates.map(x=>x.mesh)]) mesh.material.map?.dispose();
      for (const block of batchBlocks) {block.mesh.material.map.dispose();block.mesh.material.dispose();}
      columns.dispose();
      for (const item of own) item.dispose();
    },
  };
}
