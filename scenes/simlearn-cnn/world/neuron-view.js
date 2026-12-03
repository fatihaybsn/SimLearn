import * as THREE from 'three';
import { activationKinds } from '../engine/neuron.js';
import { cellAddress, curveSegments } from '../state/neuron-run.js';
import { classNames } from '../engine/curation.js';
import { color,valueText as val } from './design.js';
import { kinds } from './neuron-controls.js';
import { makeOptics, spectrum, verticalLabel } from './optics.js';

export const NEURON_TARGET=[37.9,0.72,1.8];
export const NEURON_EYE=[36,25.5,22.1];
export const NEURON_POSES=Object.freeze({
  neuron:[[33.9,21.8,18.8],[33.5,.53,1.43]],
  head:[[31.3,16.1,14.9],[31.1,.28,1.61]],
  init:[[47.0,14.9,14.7],[46.7,.40,2.75]],
  conv:[[39.2,16.1,15.0],[39,.29,1.60]],
});
const ink='#322b24';
const tone=['#9c4025','#575e36','#5f488a'];
const sign=v=>v<0?color.negative:v>0?color.positive:color.rail;

export function buildNeuronView(scene,d) {
  const world=new THREE.Group();
  world.position.x=NEURON_TARGET[0];
  world.name='O07 / O08 / O13';
  scene.add(world);
  const detail=new THREE.Group(), overview=new THREE.Group();
  world.add(detail,overview);
  const owned=[], inscriptions=[];
  const optics=makeOptics();
  function text(parent,x,z,width,height,label='',options={}) {
    const entry=d.inscription(parent,[x,options.y??-.34,z],width,height,{text:label,ink,font:'730 76px Arial',...options});
    inscriptions.push(entry);
    return entry;
  }
  function rail(parent,points,tint,dashed=false) {
    const line=d.segmented(parent,points,tint,dashed);
    owned.push(line.geometry,line.material);
    return line;
  }
  const place=(parent,x,y,z,w,h,l,hex)=>d.box(parent,[x,y,z],[w,h,l],hex);
  const local=x=>x-NEURON_TARGET[0];
  place(world,0,-.69,1.5,25.3,.22,13.2,color.graphite);
  place(world,0,-.53,1.5,25.09,.10,12.98,color.stone);
  place(world,0,-.455,1.5,24.9,.06,12.78,color.paper);
  place(world,-12.01,-.374,-4.02,.13,.06,1.08,color.data);
  text(world,-6.28,-4.12,11.04,1.09,'CNN / Nöron ve aktivasyon',{align:'left',font:'760 96px Arial'});
  const top=text(world,7.21,-4.12,9.1,.66,'',{font:'700 68px Arial'});
  rail(world,[[-12.05,-.378,-3.35],[12.05,-.378,-3.35]],color.rail);
  rail(world,[[local(25.4),-.278,0],[local(26),-.278,0],[local(26),-.348,6.96],[1.47,-.348,6.96]],
    color.result,true);
  const inlet=rail(world,[[local(25.4),-.272,0],[local(26),-.272,0],[local(26),-.342,6.96],[1.47,-.342,6.96]],color.result);
  const bnInlet=rail(world,[[1.47,-.342,6.96],[1.47,-.10,5.45]],color.weight);
  const inletText=text(world,-7.9,7.44,8.3,.67,'L029 · fwd.conv → O08');
  text(world,1.49,7.44,7.62,.65,'L031 · O08 → Pooling');
  text(world,9.28,7.44,5.93,.65,'L025 · θ → CNN');
  for (const [x,width,tint] of [[-8.1,7.56,color.dataPale],[1.12,7.93,color.weightPale],[9.1,6.44,color.resultPale]]) {
    place(overview,x,-.20,1.5,width-.8,.40,6.63,tint);
    place(world,x,-.427,1.35,width,.04,8.83,color.tile);
    rail(world,[[x-width/2,-.395,-3],[x-width/2,-.395,5.78]],color.rail);
  }
  const dense=new THREE.Group(), curves=new THREE.Group(), masks=new THREE.Group(), init=new THREE.Group();
  detail.add(dense,curves,masks,init);
  for (const [x,w,title] of [[-8.07,7.95,'O07 · Çarpım / Toplam / Bias'],[1.15,8.09,'O08 · Aktivasyon / Yerel gradyan'],[9.02,6.54,'O13 · Fan / Başlatma']]) {
    text(world,x,6.29,w,.72,title,{font:'750 74px Arial'});
    rail(world,[[x-w/2,-.379,5.89],[x+w/2,-.379,5.89]],color.rail);
  }

  const denseRows=[];
  const inputLabels=[];
  const denseDeck=place(dense,-8.18,-.31,1.24,7.56,.22,8.89,color.tile);
  const inputX=[-11,-8.92,-6.84];
  for (let i=0;i<3;i++) inputLabels.push(text(dense,inputX[i],-2.87,1.96,.54,'',{y:-.165}));
  for (let j=0;j<3;j++) {
    const row=new THREE.Group();
    dense.add(row);
    const yBase=-.18;
    const terms=inputX.map((x,i)=>{
      const socket=place(row,x,yBase,0,1.42,.17,1.02,color.rail);
      const tower=place(row,x,yBase,0,.62,.03,.55,color.data);
      const value=text(row,x,.73,1.77,.46,'',{y:-.19});
      return {socket,tower,value,i};
    });
    const result=optics.orb(row,spectrum.amber,.47);
    result.group.position.set(-4.98,.79,0);
    result.shell.userData.selection={type:'row',i:j};
    terms.forEach(term=>{term.wire=optics.conductor(row,0x9d7755,.024);});
    const resultValue=text(row,-4.96,.71,1.78,.47,'',{y:-.175});
    rail(row,[[-11.1,-.077,0],[-5.74,-.077,0]],color.data);
    place(row,-5.87,-.15,0,.28,.16,.34,color.ink);
    const pulse=optics.light(row,spectrum.amber,.14);
    const selected=place(row,-4.98,-.326,0,1.59,.105,1.30,color.dataPale);
    const name=text(row,-8.11,-.78,7.2,.42,'',{y:-.19,align:'left'});
    denseRows.push({row,terms,result,resultValue,pulse,name,selected});
  }
  const affineRoute=rail(detail,[[-4.23,-.104,1.47],[-3.55,-.11,1.47],[-3.55,-.115,-1.5]],color.data);
  const affineLabel=text(dense,-8.13,5.39,7.67,.50,'',{y:-.175,font:'700 68px Arial'});

  const plotX=1.1, plotW=6.45, plotLeft=plotX-plotW/2;
  const plotZ=[-1.14,3.02], plotY=[.54,.57];
  const yScale=[.58,2.35];
  const plots=[];
  const lineMaterial=[new THREE.MeshBasicMaterial({color:color.data}),new THREE.MeshBasicMaterial({color:color.weight})];
  owned.push(...lineMaterial);
  const plotCoords=(component,z,value)=>[plotX+plotW*z/12,plotY[component]+yScale[component]*value,plotZ[component]];
  for (let p=0;p<2;p++) {
    const x=plotX,z=plotZ[p];
    place(curves,x,-.29,z,7.6,.28,2.66,color.tile);
    place(curves,plotLeft,.20,z,.08,1.21,.085,color.rail);
    place(curves,x+plotW/2,.20,z,.08,1.21,.085,color.rail);
    const span=p?[0,1.05]:[-1.07,6.19];
    rail(curves,[plotCoords(p,-6,0),plotCoords(p,6,0)],color.graphite);
    rail(curves,[plotCoords(p,0,span[0]),plotCoords(p,0,span[1])],color.graphite);
    for (const grid of p?[.5,1]:[-1,2,4,6]) {
      rail(curves,[plotCoords(p,-6,grid),plotCoords(p,6,grid)],color.rail,true);
    }
    for (const zTick of [-6,-2,0,2,6]) {
      const tickX=plotCoords(p,zTick,0)[0];
      rail(curves,[[tickX,plotY[p]-.09,z],[tickX,plotY[p]+.09,z]],color.rail);
      text(curves,tickX,z+.67,.76,.37,zTick===0?'0':val(zTick),{y:-.115});
    }
    const title=text(curves,x,z+1.06,6.86,.53,'',{y:-.107});
    const probe=place(curves,x,plotY[p],z,.22,.22,.22,p?color.weight:color.data);
    const selection=rail(curves,[[0,0,0],[0,1,0]],p?color.weight:color.data,true);
    plots.push({title,probe,selection,lines:[]});
  }
  const curveLabel=text(curves,1.11,5.33,7.41,.53);
  let lastCurves='';
  function paintCurve(frame,type) {
    const {config,result,selection}=frame;
    const index=selection?.type==='curve'?selection.i:activationKinds.indexOf(config.kind);
    const sample=result.at[index];
    const signature=sample.kind+'/'+config.alpha;
    if (signature!==lastCurves) {
      plots.forEach(({lines},p)=>{
        for (const line of lines) {curves.remove(line);line.geometry.dispose();}
        lines.length=0;
        const component=p?'slope':'a';
        for (const segment of curveSegments(sample.kind,config.alpha,component)) {
          const points=segment.map(([z,value])=>new THREE.Vector3(...plotCoords(p,z,value)));
          const path=new THREE.CurvePath();
          for (let i=1;i<points.length;i++) path.add(new THREE.LineCurve3(points[i-1],points[i]));
          const geometry=new THREE.TubeGeometry(path,Math.max(12,points.length-1),.032,6,false);
          const line=new THREE.Mesh(geometry,lineMaterial[p]);
          curves.add(line);
          lines.push(line);
        }
      });
      lastCurves=signature;
    }
    plots.forEach(({probe,title,selection:marker,lines},p)=>{
      const available=!p||type!=='forward';
      for (const line of lines) line.visible=available;
      title.setText(available?(p?'f′(z) · '+val(sample.slope):kinds[sample.kind]+' · f(z) '+val(sample.a)):'Yerel eğim bekliyor');
      const show=available&&sample.z>=-6&&sample.z<=6;
      probe.visible=marker.visible=show;
      if (show) {
        probe.position.set(...plotCoords(p,sample.z,p?sample.slope:sample.a));
        marker.position.x=probe.position.x;
        marker.position.y=plotY[p];
        marker.position.z=plotZ[p];
        marker.scale.y=probe.position.y-plotY[p]||.055;
      }
    });
    curveLabel.setText(sample.z>=-6&&sample.z<=6?'z '+val(sample.z)+(type==='forward'?'':'  /  g × f′ '+val(sample.gradient)):'z '+val(sample.z)+' · grafik alanı dışında');
  }

  place(masks,1.12,-.26,1.55,7.93,.29,8.09,color.tile);
  const mapHeader=text(masks,1.11,-2.24,7.51,.48,'',{y:-.096});
  text(masks,-1.54,2.40,2.56,.46,'GİRDİ z',{y:-.096});
  text(masks,2.66,2.40,2.56,.46,'ÇIKIŞ a',{y:-.096});
  const relay=place(masks,.63,.05,3.60,.31,.32,.32,color.weight);
  const relayLabels=[
    text(masks,-1.48,4.34,2.72,.50,'',{y:-.097}),
    text(masks,.65,4.34,1.44,.50,'',{y:-.097}),
    text(masks,2.71,4.34,2.62,.50,'',{y:-.097}),
  ];
  const relayUp=d.beam(masks,color.negative,.086);
  const relayOut=d.beam(masks,color.weight,.076);
  rail(masks,[[-1.48,-.08,3.6],[2.77,-.08,3.6]],color.rail,true);
  const headRoute=rail(detail,[[-2.6,-.10,4.91],[-4.01,-.12,4.91],[-4.21,-.11,3.62]],color.result);
  const start=new THREE.Vector3(-1.48,.12,3.6);
  const middle=new THREE.Vector3(.63,.12,3.6);
  const end=new THREE.Vector3(2.76,.12,3.6);
  const mapFooter=text(masks,1.11,5.34,7.62,.54,'',{y:-.096});
  const mapData=new THREE.Group();
  masks.add(mapData);
  let maskCells=[];
  let priorMap;
  function buildMap(map) {
    if (map===priorMap) return;
    mapData.clear();
    const [,channels,h,w]=map.shape;
    const cellW=Math.min(.72,2.94/w),cellD=Math.min(.72,7.1/(h*channels+channels));
    maskCells=map.cells.map((cell,i)=>{
      const [,c,y,x]=cellAddress(map.shape,i);
      const position=-1.56+c*(h+1)*cellD+y*cellD;
      const inputX=-2.45+(x+.5)*cellW, outputX=1.17+(x+.5)*cellW;
      const input=place(mapData,inputX,.015,position,cellW*.82,.23,cellD*.84,sign(cell.z));
      input.userData.selection={type:'cell',i};
      const height=.1+Math.min(1.8,Math.abs(cell.a)*.37);
      const block=place(mapData,outputX,-.103+height/2,position,cellW*.80,height,cellD*.84,sign(cell.a));
      block.userData.selection=input.userData.selection;
      const mark=place(mapData,inputX,-.093,position,cellW*.96,.07,cellD*.96,0xdeaf42);
      const exit=place(mapData,outputX,-.093,position,cellW*.96,.08,cellD*.96,0xdeaf42);
      return {input,block,mark,exit,cell};
    });
    priorMap=map;
  }
  const maskBeam=d.beam(masks,color.weight,.053);
  const a=new THREE.Vector3(),b=new THREE.Vector3();
  const gate=optics.orb(masks,spectrum.jade,.42);
  gate.group.position.set(.62,1.54,-1.78);
  const gateInput=optics.conductor(masks,spectrum.amber,.023);
  const gateOutput=optics.conductor(masks,spectrum.jade,.025);
  const gatePulse=optics.light(masks,spectrum.amber,.105);
  const gateText=verticalLabel(d,masks,.62,2.25,-1.6,4.7,.45);
  inscriptions.push(gateText);

  place(init,9.05,-.294,1.35,6.44,.25,8.61,color.tile);
  const histBase=1.8;
  const bars=Array.from({length:15},(_,i)=>{
    const x=6.19+i*.405;
    const mark=place(init,x,-.133,histBase,.374,.14,1.52,color.rail);
    mark.userData.selection={type:'bin',i};
    const bar=place(init,x,0,histBase,.33,.22,1.3,i<7?color.negative:i>7?color.data:color.result);
    bar.userData.selection=mark.userData.selection;
    return {bar,mark};
  });
  const volumes=Array.from({length:3},(_,i)=>place(init,7.04+i*2,0,4.85,1.47,.12,1.06,color.result));
  const volumeLabels=volumes.map((_,i)=>text(init,7.04+i*2,5.48,1.71,.47,'',{y:-.14}));
  const fanText=text(init,9.06,-2.61,6.14,.54,'',{y:-.137});
  const fitText=text(init,9.06,-2.06,6.15,.59,'',{y:-.137,font:'760 81px Arial'});
  const histText=text(init,9.06,3.35,6.24,.46,'',{y:-.137});
  const initDetail=text(init,9.06,-1.36,6.12,.50,'',{y:-.137,font:'700 66px Arial'});
  const histPick=place(init,9.06,-.22,histBase,.398,.064,1.78,0xf6c55c);
  const pending=text(detail,1.18,1.15,8.15,.68,'',{font:'730 68px Arial'});
  let sketch,near=true;
  let hitObjects=[];

  function densePaint({result,selection,snapshot,config}) {
    const active=['operands','multiply','accumulate','bias','forward','slope','publish'].includes(snapshot.type);
    dense.visible=active;
    if (!active) return;
    const {rows,features}=result.dense;
    const head=config.experiment==='head';
    denseDeck.visible=true;
    const revealed=snapshot.type==='operands'?-1:snapshot.type==='multiply'?snapshot.operand:features.length-1;
    const summed=['accumulate','bias','forward','slope','publish'].includes(snapshot.type);
    const biased=summed&&snapshot.type!=='accumulate';
    const selected=selection?.type==='row'?selection.i:0;
    inputLabels.forEach((label,i)=>label.setText(i<features.length?'x'+i+' · '+val(features[i]):''));
    const peak=Math.max(.2,...rows.flatMap(row=>row.terms.map(({product})=>Math.abs(product))));
    denseRows.forEach((entry,j)=>{
      const row=rows[j];
      entry.row.visible=!!row;
      if (!row) return;
      entry.row.position.z=head?(-1.73+j*2.67):1.43;
      entry.selected.visible=j===selected;
      entry.name.setText(head?classNames[j]+'  /  j='+j:'n=1  /  elle verilen ağırlıklar',tone[j]);
      entry.terms.forEach((entryTerm,i)=>{
        const {socket,tower,value,wire}=entryTerm;
        const term=row.terms[i];
        socket.visible=!!term;
        tower.visible=!!term&&i<=revealed;
        value.setText(!term?'':i<=revealed?'× '+val(term.weight)+' → '+val(term.product):'w '+val(term.weight));
        wire.mesh.visible=!!term;
        if(term){
          entryTerm.ink=term.product<0?spectrum.violet:spectrum.amber;
          wire.join(socket.position,entry.result.group.position,i<=revealed?entryTerm.ink:0x614b41);
        }
        if (term&&tower.visible) {
          const height=.10+Math.abs(term.product)/peak*1.73;
          tower.material=d.solid(sign(term.product));
          tower.position.y=-.05+height/2;
          tower.scale.y=height;
        }
      });
      entry.resultValue.setText(biased?'z '+val(row.value):summed?'Σ '+val(row.subtotal):'b '+val(row.bias));
      entry.result.signal(biased?Math.min(1,.21+Math.abs(row.value)*.65):0,row.value<0?spectrum.violet:spectrum.amber);
      entry.pulse.visible=snapshot.type==='multiply';
      if (head) hitObjects.push(entry.result.shell);
    });
    affineLabel.setText(head?'L033 · h '+features.map(val).join('  ')+'    /    L038 · Logit çıkışı':'L030 · Ara affine → Aktivasyon');
  }

  function paintMask(frame) {
    const {snapshot,result,selection}=frame;
    const {map}=result;
    buildMap(map);
    const selected=selection?.type==='cell'?selection.i:snapshot.operand??0;
    const limit=snapshot.type==='publish'||result.dense?map.cells.length-1:snapshot.operand??-1;
    maskCells.forEach(({block,mark,exit,input},i)=>{
      block.visible=i<=limit;mark.visible=i===selected;exit.visible=i===selected&&block.visible;
      hitObjects.push(input);
      if (block.visible) hitObjects.push(block);
    });
    const cell=map.cells[selected];
    mapHeader.setText('NCHW '+map.shape.join(' × ')+' · z  →  a');
    mapFooter.setText(cellAddress(map.shape,selected).join(' / ')+'   '+val(cell.z)+(selected<=limit?' → '+val(cell.a)+'   ·   f′ '+val(cell.slope):''));
    sketch.map=maskCells[selected];
    sketch.relayReady=selected<=limit;
    gate.signal(sketch.relayReady&&cell.a!==0 ? .87 : 0);
    gateText.setText('z '+val(cell.z)+(sketch.relayReady?' → '+val(cell.a):''));
    gateInput.join(sketch.map.input.position,gate.group.position,cell.z<0?spectrum.violet:spectrum.amber);
    gateOutput.mesh.visible=sketch.relayReady&&cell.a!==0;
    if(gateOutput.mesh.visible)gateOutput.join(gate.group.position,sketch.map.block.position);
    relayLabels[0].setText('g  '+val(cell.upstream));
    relayLabels[1].setText(selected<=limit?'f′ '+val(cell.slope):'');
    relayLabels[2].setText(selected<=limit?'g·f′  '+val(cell.gradient):'');
    relay.material=d.solid(selected<=limit&&cell.open?color.weight:color.rail);
    relay.rotation.z=selected<=limit&&cell.open?Math.PI/4:0;
  }

  function paintInit(frame) {
    const {snapshot,result,selection}=frame;
    const {layer,symmetry}=result;
    const drawn=['draw','buffers','symmetry','publish'].includes(snapshot.type);
    const responded=['symmetry','publish'].includes(snapshot.type);
    const initialized=['buffers','symmetry','publish'].includes(snapshot.type);
    fanText.setText(layer.id+'  /  '+layer.shape.join(' × ')+'  ·  fan '+layer.fanIn+' / '+layer.fanOut);
    fitText.setText((layer.policy==='zero'?'Sıfır':layer.policy==='kaiming'?'Kaiming':'Xavier')+' / σ '+val(layer.sigma));
    initDetail.setText(initialized?(layer.bn?'γ 1   β 0   μ 0   var 1':'bias 0   /   optimizer adımı 0'):'seed '+result.weights.seed+'  /  n '+layer.values.length);
    const max=Math.max(1,...layer.binning.map(bin=>bin.count));
    const selected=selection?.type==='bin'?selection.i:7;
    histPick.position.x=bars[selected].mark.position.x;
    histPick.visible=drawn;
    bars.forEach(({bar,mark},i)=>{
      mark.visible=drawn;bar.visible=drawn&&layer.binning[i].count>0;
      const height=.08+2.19*layer.binning[i].count/max;
      bar.scale.y=height;
      bar.position.y=.02+height/2;
      if (drawn) hitObjects.push(mark);
      if (bar.visible) hitObjects.push(bar);
    });
    const bin=layer.binning[selected];
    histText.setText(drawn?(selection?'['+val(bin.left)+', '+val(bin.right)+'] → '+bin.count:
      '−'+val(layer.extent)+'   /   0   /   '+val(layer.extent)+'     σ̂ '+val(layer.realized)):'Ağırlık çekilişi bekliyor');
    volumes.forEach((mesh,i)=>{
      mesh.visible=responded&&i<symmetry.outputs.length;
      const cell=symmetry.outputs[i];
      volumeLabels[i].setText(mesh.visible?'a'+i+' '+val(cell.a):'');
      if (!mesh.visible) return;
      mesh.scale.y=.14+Math.min(.96,Math.abs(cell.a)*.55);
      mesh.position.y=-.165+mesh.scale.y*.5;
      mesh.material=d.solid(sign(cell.a));
    });
  }

  function animate(progress) {
    if (!sketch) return;
    const {type,operand,map,relayReady}=sketch;
    if (type==='multiply') {
      denseRows.filter(({row})=>row.visible).forEach(entry=>{
        const term=entry.terms[operand];
        entry.pulse.position.lerpVectors(term.socket.position,entry.result.group.position,progress);
        entry.pulse.material=optics.basic(term.ink);
      });
    }
    if (map) {
      relayUp.join(start,middle,1);
      relayOut.join(middle,end,relayReady?Math.min(1,Math.abs(map.cell.gradient))*(type==='map-cell'?progress:1):0);
    }
    gatePulse.visible=!!map&&type==='map-cell'&&progress>0&&progress<1;
    if(gatePulse.visible){
      if(progress<.55)gatePulse.position.lerpVectors(map.input.position,gate.group.position,progress/.55);
      else if(gateOutput.mesh.visible)gatePulse.position.lerpVectors(gate.group.position,map.block.position,(progress-.55)/.45);
      else gatePulse.visible=false;
    }
    if (map && relayReady) {
      a.copy(map.input.position);a.y=.24;
      b.copy(map.block.position);b.y=.24;
      maskBeam.join(a,b,type==='map-cell'?progress:1);
    }
    if (type==='draw') {
      for (const {bar} of bars) {
        if (!bar.visible) continue;
        const height=(bar.position.y-.02)*2;
        const size=height*Math.max(.05,progress);
        bar.scale.y=size;
      }
    }
  }

  function paint(frame) {
    const {result,snapshot,error,config}=frame;
    const {type,operand}=snapshot;
    hitObjects=[];
    sketch={type,operand};
    top.setText((result?.origin??'Port bekleniyor')+'  /  '+snapshot.op_id);
    inlet.visible=!error&&snapshot.index>0&&config.experiment==='conv';
    bnInlet.visible=!!result&&!error&&config.experiment==='bn';
    inletText.setText(config.experiment==='bn'?'L028 · fwd.bn_trace → O08':'L029 · fwd.conv → O08');
    pending.setText(error?(config.experiment==='bn'?'L028 · O11 portu bekleniyor':'Teknik port bekleniyor'):'');
    const ready=result&&!error&&snapshot.index>0;
    dense.visible=!!ready&&!!result.dense;
    curves.visible=!!ready&&!!result.at&&['forward','slope','publish'].includes(type);
    masks.visible=!!ready&&!!result.map;
    init.visible=!!ready&&!!result.layer;
    affineRoute.visible=curves.visible&&config.sample==='affine';
    headRoute.visible=masks.visible&&config.experiment==='head'&&type!=='head-mask';
    maskBeam.mesh.visible=false;
    if (dense.visible) densePaint(frame);
    if (curves.visible) paintCurve(frame,type);
    if (masks.visible) paintMask(frame);
    if (init.visible) paintInit(frame);
    animate(1);
  }

  return {
    paint,animate,
    detailAt(value) {near=value;detail.visible=value;overview.visible=!value;},
    hit(hit) {return hit.object.userData.selection;},
    targets() {return near?hitObjects:[];},
    dispose() {
      optics.dispose();
      for (const {mesh} of inscriptions) {mesh.material.map.dispose();mesh.material.dispose();}
      plots.forEach(({lines})=>lines.forEach(line=>line.geometry.dispose()));
      owned.forEach(resource=>resource.dispose());
    },
  };
}
