import * as THREE from 'three';
import { color, valueText as val } from './design.js';
import { poolWindow, selectedRF } from '../state/pooling-run.js';

export const POOL_TARGET=[12.4,.7,-21.9];
export const POOL_EYE=[12.2,28,-.3];
export const POOL_POSES=Object.freeze({
  window:[[8.4,20.7,-4.65],[7.0,.32,-21.05]],
  rf:[[27.0,22.6,-3.45],[14.1,2.05,-21.13]],
  compare:[[11.2,23.4,-3.6],[11.2,.65,-21.0]],
  cost:[[14.2,22.3,-4.6],[13.5,.65,-21.1]],
});

const peat=0x554b39, aqua=0x557b76, teal=0x365c5c, gold=0xc48937;
const purple=0x69538d;
const ink='#3b3024', accent='#844420';
const coord=(hw)=>'['+hw.join(', ')+']';
const values=xs=>'['+xs.map(val).join(', ')+']';
const span=xs=>xs.join(' × ');
const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
const originZ=POOL_TARGET[2];
const originX=POOL_TARGET[0];

export function buildPoolingView(scene,d) {
  const root=new THREE.Group();
  root.name='O10 / Pooling ve alıcı alan';
  root.position.set(originX,0,originZ);
  scene.add(root);
  const detail=new THREE.Group(), overview=new THREE.Group();
  root.add(overview,detail);
  const labels=[], resources=[];
  const block=(p,x,y,z,w,h,l,hex)=>d.box(p,[x,y,z],[w,h,l],hex);
  function label(p,x,z,w,h,text='',options={}) {
    const l=d.inscription(p,[x,options.y??-.356,z],w,h,{text,ink,font:'740 77px Arial',...options});
    labels.push(l);
    return l;
  }
  function trace(p,points,hex,dashed=false) {
    const line=d.segmented(p,points,hex,dashed);
    resources.push(line.geometry,line.material);
    return line;
  }
  const board=0xe5d8c7;
  block(root,0,-.70,0,25.5,.22,16.85,color.graphite);
  block(root,0,-.537,0,25.28,.10,16.63,color.stone);
  block(root,0,-.453,0,25.05,.065,16.38,color.paper);
  block(root,-12.03,-.369,-7.07,.14,.035,1.6,aqua);
  label(root,-5.92,-7.13,11.75,1.09,'CNN / Pooling ve alıcı alan',{align:'left',font:'770 95px Arial'});
  const subtitle=label(root,5.9,-7,11.4,.57);
  trace(root,[[-12.0,-.372,-6.22],[12,-.372,-6.22]],color.rail);
  trace(root,[[-12.0,-.372,6.48],[12,-.372,6.48]],color.rail);
  label(root,-6.25,7.07,10,.60,'L031 · O08 → O10    /    L032 · Pool → GAP');
  label(root,6.22,7.07,10,.60,'L033 · S07 GAP → O07    /    O12 · Alıcı alan');
  for (const [x,w,tint] of [[-6.06,11.4,0xaabdb2],[6.08,11.4,0xc8b5dc]]) {
    block(overview,x,-.18,-.18,w,.49,7.29,tint);
    block(root,x,-.421,-.05,w,.035,11.6,0xeee4d5);
  }
  const pathPoints=[[25.05,.02,7.73],[24.52,-.305,7.73],[24.52,-.313,1.8],[24.57,-.320,-17.6],[24.67,-.320,-20.7]];
  const edge=pathPoints.map(([x,y,z])=>[x-originX,y,z-originZ]);
  trace(root,edge,teal,true);
  const route=trace(root,[...edge,[12.20,-.367,6.09],[-10.92,-.367,6.09],[-10.92,-.329,2.73]],teal);
  const gapRoute=trace(root,[[-3.45,-.266,2.63],[-3.45,-.349,5.86],[12.67,-.35,5.86],
    [24.99-originX,-.324,5.86],[24.99-originX,-.324,6.15-originZ],[26.08-originX,-.324,6.15-originZ]],gold);
  const outlet=block(root,11.93,-.279,1.21,.33,.20,.39,teal);
  const wait=label(detail,-5.9,.10,11.4,.66);

  const windows=new THREE.Group(), rf=new THREE.Group(), compare=new THREE.Group(), cost=new THREE.Group();
  detail.add(windows,rf,compare,cost);
  block(windows,-6.13,-.32,.20,11.38,.17,11.55,board);
  const windowHeader=label(windows,-6.13,-5.22,10.8,.68,'',{y:-.219});
  const sourceTitle=label(windows,-9.15,-4.39,4.85,.53,'',{y:-.218});
  const outputTitle=label(windows,-3.54,-4.39,4.8,.53,'',{y:-.218});
  const windowFormula=label(windows,-6.15,4.22,10.7,.61,'',{y:-.216});
  const windowDetail=label(windows,-6.15,5.13,10.25,.53,'',{y:-.216});
  const inputGroup=new THREE.Group(), outputGroup=new THREE.Group();
  const gapDeck=new THREE.Group(), vectors=new THREE.Group();
  gapDeck.add(vectors);
  windows.add(inputGroup,outputGroup,gapDeck);
  block(gapDeck,6.10,-.313,.18,11.37,.17,11.53,board);
  const gapTitle=label(gapDeck,6.10,-5.22,10.38,.67,'',{y:-.211});
  const gapFormula=label(gapDeck,6.10,4.22,10.48,.61,'',{y:-.211});
  const gapLink=d.beam(gapDeck,gold,.076);
  let vectorKey=null, vectorBlocks=[];
  const reduction=d.beam(windows,gold,.08);
  const flow=block(windows,0,.49,0,.28,.28,.28,gold);
  const edges=Array.from({length:4},()=>d.beam(windows,gold,.061));
  const scatter=[], inputs=[];
  let windowKeys=null;
  let inputCells=[],outputCells=[];
  function forget(group) {
    for (const child of [...group.children]) {
      if (child.isInstancedMesh) child.dispose();
      if (child.userData.inscription) {
        const i=labels.indexOf(child.userData.inscription);
        if (i>=0) labels.splice(i,1);
        child.material.map.dispose();child.material.dispose();
      }
      group.remove(child);
    }
  }

  function windowMeshes(pool,coord,terms) {
    const [n,c]=coord;
    const [,,h,w]=pool.source.shape;
    const top=Math.min(0,...terms.map(t=>t.hw[0]));
    const left=Math.min(0,...terms.map(t=>t.hw[1]));
    const bottom=Math.max(h,...terms.map(t=>t.hw[0]+1));
    const right=Math.max(w,...terms.map(t=>t.hw[1]+1));
    const signature=[pool,n,c,top,left,bottom,right];
    if (windowKeys?.every((item,i)=>item===signature[i])) return;
    windowKeys=signature;
    forget(inputGroup);forget(outputGroup);
    const inputPitch=Math.min(1.76,4.78/(right-left),6.76/(bottom-top));
    const inputOrigin=[-9.07-(right-left)*inputPitch/2,-.93-(bottom-top)*inputPitch/2];
    inputCells=[];
    for (let y=top;y<bottom;y++) for (let x=left;x<right;x++) {
      const valid=y>=0&&x>=0&&y<h&&x<w;
      const i=valid?((n*pool.source.shape[1]+c)*h+y)*w+x:null;
      const value=valid?pool.source.values[i]:null;
      const height=valid ? .19+Math.min(.77,Math.abs(value)*.18):.095;
      const [px,pz]=[inputOrigin[0]+(x-left+.5)*inputPitch,inputOrigin[1]+(y-top+.5)*inputPitch];
      const box=block(inputGroup,px,-.226+height/2,pz,inputPitch*.87,height,inputPitch*.87,
        !valid?color.rail:value<0?purple:aqua);
      const shown=label(inputGroup,px,pz,inputPitch*.88,inputPitch*.50,valid?val(value):'pad',{y:box.position.y+height*.5+.012,font:'740 68px Arial'});
      shown.mesh.userData.inscription=shown;
      inputCells.push({i,y,x,box,shown,value});
    }
    const [,,oh,ow]=pool.shape;
    const outPitch=Math.min(1.48,4.2/ow,5.5/oh);
    outputCells=pool.records.flatMap((row,i)=>{
      if (row.coord[0]!==n||row.coord[1]!==c) return [];
      const [,,y,x]=row.coord;
      const px=-3.44+(x-(ow-1)/2)*outPitch;
      const pz=-.95+(y-(oh-1)/2)*outPitch;
      const plinth=block(outputGroup,px,.17,pz,outPitch*.92,.76,outPitch*.92,peat);
      plinth.userData.pick={type:'window',i};
      const box=block(outputGroup,px,.841,pz,outPitch*.83,.40,outPitch*.83,gold);
      box.userData.pick=plinth.userData.pick;
      const shown=label(outputGroup,px,pz,outPitch*.89,.53,'',{y:1.050,font:'750 69px Arial'});
      shown.mesh.userData.inscription=shown;
      return [{i,plinth,box,shown,row}];
    });
  }

  function paintGap(result,row,snapshot,anchor) {
    const {gap,pool}=result;
    const direct=pool===gap;
    const done=['compose','backward','publish'].includes(snapshot.type);
    gapDeck.visible=!!gap&&(direct&&snapshot.type==='scan'||done);
    if (!gapDeck.visible) return;
    const [n,c]=gap.dense.shape;
    const sample=row.coord[0];
    if (vectorKey?.gap!==gap||vectorKey?.sample!==sample) {
      vectorKey={gap,sample};
      forget(vectors);
      const pitch=Math.min(2.03,8.1/c);
      vectorBlocks=Array.from({length:c},(_,channel)=>{
        const x=6.1+(channel-(c-1)/2)*pitch;
        const socket=block(vectors,x,.08,-.87,pitch*.88,.50,1.65,teal);
        const mesh=block(vectors,x,.54,-.87,pitch*.78,.42,1.46,gold);
        const output=label(vectors,x,.42,pitch*.95,.54,'',{y:-.211});
        output.mesh.userData.inscription=output;
        return {mesh,socket,output};
      });
    }
    const index=row.coord[1];
    vectorBlocks.forEach(({mesh,socket,output},i)=>{
      const k=sample*c+i;
      const known=done||k<=snapshot.i;
      socket.material=d.solid(i===index?teal:peat);
      mesh.visible=known;
      mesh.material=d.solid(i===index?gold:aqua);
      output.setText('C'+i+(known?'  ·  '+val(gap.dense.values[k]):''));
    });
    const current=gap.records[sample*c+index];
    const linkTarget=vectorBlocks[index].mesh.position.clone().setY(.91);
    gapLink.join(anchor,linkTarget,vectorBlocks[index].mesh.visible?1:0);
    gapTitle.setText((direct?'O10 · GAP':'L032 · POOL → GAP')+'    /    NC '+span([n,c]));
    gapFormula.setText(vectorBlocks[index].mesh.visible?'Kanal '+index+'   ·   '+val(current.sum)+' / '+current.count+' = '+val(current.value):'Kanal '+index+' · çıktı bekleniyor');
  }

  let hits=[], animation=null, lastRF=null, rfGeometry=null;
  function paintWindow(frame) {
    const {result,snapshot}=frame;
    const pool=result.pool;
    const {index,row,available}=poolWindow(frame);
    windowMeshes(pool,row.coord,row.terms);
    const inputByHW=new Map(inputCells.map(item=>[item.y+'/'+item.x,item]));
    const selected=outputCells.find(cell=>cell.i===index);
    const byHW=new Map(row.terms.map(t=>[t.hw.join('/'),t]));
    const scanning=snapshot.type==='scan'&&snapshot.i===index;
    const back=['backward','publish'].includes(snapshot.type);
    const drawBox=snapshot.type!=='input';
    const scatterTerms=back?result.backward.scatter[index]:[];
    const mapGrad=new Map(scatterTerms.map(t=>[t.index,t]));
    inputCells.forEach(({x,y,value,box,shown,i})=>{
      const term=byHW.get(y+'/'+x);
      const addition=mapGrad.get(i);
      const tone=!term||!drawBox?(value===null?color.rail:value<0?purple:aqua):
        term.padded?0xbd9c83:available&&term.winner?0xe2a046:
          available&&pool.kind==='max'&&term.value===row.value?0xa88bb5:0x75a39a;
      box.material=d.solid(tone);
      shown.setText(value===null?'pad':val(value)+(addition?' / '+val(addition.add):''));
    });
    let latest=-1;
    if (['compose','backward','publish'].includes(snapshot.type)) latest=pool.records.length-1;
    if (snapshot.type==='scan') latest=snapshot.i;
    outputCells.forEach(({plinth,box,shown,i,row})=>{
      box.visible=i<=latest;
      box.material=d.solid(i===index?gold:aqua);
      plinth.material=d.solid(i===index?teal:peat);
      shown.setText(box.visible?val(row.value):'');
      hits.push(plinth);
      if (box.visible) hits.push(box);
    });
    const start=inputByHW.get(row.terms[0].hw.join('/')).box;
    const last=inputByHW.get(row.terms.at(-1).hw.join('/')).box;
    const half=(inputCells[0].box.scale.x/.87)*.48;
    const x1=start.position.x-half,z1=start.position.z-half,x2=last.position.x+half,z2=last.position.z+half;
    const y=.86;
    const perimeter=[vec(x1,y,z1),vec(x2,y,z1),vec(x2,y,z2),vec(x1,y,z2)];
    edges.forEach((edge,i)=>edge.join(perimeter[i],perimeter[(i+1)%4],drawBox?1:0));
    const anchor=selected?.box.position.clone().setY(1.19);
    const pivotTerm=row.winner??row.terms.find(term=>!term.padded);
    const pointerFor=({hw})=>{
      const cube=inputByHW.get(hw.join('/')).box;
      return cube.position.clone().setY(cube.position.y+cube.scale.y/2+.14);
    };
    const emitter=pointerFor(pivotTerm);
    const valid=row.terms.filter(t=>!t.padded).map(pointerFor);
    const paths=scatterTerms.filter(t=>t.add!==0).map(pointerFor);
    while (scatter.length<paths.length) scatter.push(d.beam(windows,purple,.055));
    while (inputs.length<valid.length) inputs.push(d.beam(windows,gold,.048));
    animation={type:'window',anchor,emitter,available,scanning,paths,valid,max:pool.kind==='max',back};
    paintGap(result,row,snapshot,anchor);
    windowHeader.setText('O10 · '+(pool.kind==='average'?'AVERAGE':pool.kind.toUpperCase())+'   /   '+span(pool.kernel)+'   ·   stride '+pool.stride.join('/'));
    sourceTitle.setText('A · kanal '+row.coord[1]+'   /   '+span([pool.source.shape[2],pool.source.shape[3]]));
    outputTitle.setText('Y · kanal '+row.coord[1]+'   /   '+span([pool.shape[2],pool.shape[3]]));
    windowFormula.setText(!drawBox?'NCHW '+span(pool.source.shape):!available?'Pencere '+coord(row.coord.slice(2)):
      pool.kind==='max'?'Kazanan '+coord(row.winner.hw)+'   →   '+val(row.value):'Σ '+val(row.sum)+' / '+row.count+'   →   '+val(row.value));
    const channel=row.coord[0]*pool.source.shape[1]+row.coord[1];
    const area=pool.source.shape[2]*pool.source.shape[3];
    windowDetail.setText(back?'Mor · scatter-add    /    giriş gradyanı '+values(result.backward.values.slice(channel*area,(channel+1)*area)):
      snapshot.type==='compose'?'L032 · GAP '+values(result.gap.values):'Pad '+pool.pad.join('/')+'    ·    [h, w] '+coord(row.origin));
  }

  const fieldCenter=[6.01,-.55];
  const cell=.112;
  const fieldX=n=>fieldCenter[0]+(n-32)*cell;
  const fieldZ=n=>fieldCenter[1]+(n-32)*cell;
  const heightAt=i=>.10+i*1.01;
  const rfStatic=new THREE.Group(), rfActive=new THREE.Group();
  rf.add(rfStatic,rfActive);
  block(rf,6.0,-.29,.02,11.38,.17,11.48,0xe8ddd0);
  const rfHeadline=label(rf,6.06,-5.21,10.72,.62,'',{y:-.197});
  const rfStatus=label(rf,6.06,4.21,10.72,.62,'',{y:-.197});
  const rfBounds=label(rf,6.06,4.93,10.72,.51,'',{y:-.197});
  const rfGuide=Array.from({length:28},()=>d.beam(rfActive,gold,.053));
  const surfaceMats=Array.from({length:7},(_,i)=>new THREE.MeshBasicMaterial({
    color:i%2?0x6d558b:0x39807c,transparent:true,opacity:i===0?.25:.105,depthWrite:false,
  }));
  resources.push(...surfaceMats);
  const pickSurface=new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide});
  resources.push(pickSurface);
  const fieldTint=new THREE.MeshBasicMaterial({color:0xe2a238});
  const exterior=new THREE.MeshBasicMaterial({color:0xb44832,transparent:true,opacity:.49,depthWrite:false});
  resources.push(fieldTint,exterior);
  const envelope=new THREE.Mesh(d.boxGeometry,exterior);
  rfActive.add(envelope);
  const reached=new THREE.InstancedMesh(d.boxGeometry,fieldTint,4096);
  reached.frustumCulled=false;
  rfActive.add(reached);
  const obj=new THREE.Object3D();
  const rfMark=block(rfActive,6,.20,0,.48,.18,.48,gold);
  const shift=-11.82;
  const xProject=n=>fieldX(n)+shift;
  const projectionSize=64*cell;
  block(rf,-5.81,-.293,.02,11.36,.17,11.48,board);
  block(rf,xProject(32),-.181,fieldZ(32),projectionSize,.09,projectionSize,0xb3c2ac);
  const projectionTitle=label(rf,-5.86,-5.16,10.72,.61,'Girdi düzlemi · 64 × 64',{y:-.197});
  const projectionLabel=label(rf,-5.86,4.34,10.6,.64,'',{y:-.197});
  for (let i=0;i<=64;i+=8) {
    trace(rf,[[xProject(i),-.127,fieldZ(0)],[xProject(i),-.127,fieldZ(64)]],aqua);
    trace(rf,[[xProject(0),-.127,fieldZ(i)],[xProject(64),-.127,fieldZ(i)]],aqua);
  }
  const projectionBeam=d.beam(rfActive,gold,.058);

  function planeBounds(axis,doShape,offset) {
    const [h,w]=doShape;
    return [fieldX(axis.start[1]+offset-axis.jump[1]/2),
      fieldX(axis.start[1]+offset+(w-.5)*axis.jump[1]),
      fieldZ(axis.start[0]+offset-axis.jump[0]/2), fieldZ(axis.start[0]+offset+(h-.5)*axis.jump[0])];
  }
  function layerGrid(plan,stage) {
    if (lastRF?.plan===plan && lastRF?.stage===stage) return;
    if (rfGeometry?.pick) rfGeometry.pick.dispose();
    for (const item of rfGeometry?.lines??[]) {
      item.geometry.dispose();item.material.dispose();
    }
    rfStatic.clear();
    const layers=[], lines=[];
    for (const [i,row] of plan.slice(0,stage+1).entries()) {
      const layer=new THREE.Group();
      rfStatic.add(layer);
      const [x1,x2,z1,z2]=planeBounds(row,row.shape,0);
      const py=heightAt(i);
      const surface=new THREE.Mesh(d.boxGeometry,surfaceMats[i]);
      surface.position.set((x1+x2)/2,py,(z1+z2)/2);
      surface.scale.set(x2-x1,.058,z2-z1);
      layer.add(surface);
      const outline=d.segmented(layer,[[x1,py,z1],[x2,py,z1],[x2,py,z2],[x1,py,z2],[x1,py,z1]],i%2?purple:teal);
      lines.push(outline);
      const segments=[];
      const [h,w]=row.shape;
      for (let y=1;y<h;y+=Math.max(1,Math.floor(h/8))) {
        const z=z1+(z2-z1)*y/h;
        segments.push(x1,py,z,x2,py,z);
      }
      for (let x=1;x<w;x+=Math.max(1,Math.floor(w/8))) {
        const dx=x1+(x2-x1)*x/w;
        segments.push(dx,py,z1,dx,py,z2);
      }
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(segments,3));
      const wire=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:i%2?purple:teal,transparent:true,opacity:.36}));
      lines.push(wire);layer.add(wire);layers.push(layer);
    }
    const row=plan[stage], [h,w]=row.shape;
    const pick=new THREE.InstancedMesh(d.boxGeometry,pickSurface,h*w);
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      obj.position.set(fieldX(row.start[1]+x*row.jump[1]),heightAt(stage),fieldZ(row.start[0]+y*row.jump[0]));
      obj.scale.set(row.jump[1]*cell,.16,row.jump[0]*cell);
      obj.updateMatrix();
      pick.setMatrixAt(y*w+x,obj.matrix);
    }
    pick.userData.pick={type:'rf'};
    rfStatic.add(pick);
    rfGeometry={pick,lines,layers};
    lastRF={plan,stage};
  }

  function areaEdges([y,x],i) {
    const py=heightAt(i)+.04;
    return [vec(fieldX(x[0]),py,fieldZ(y[0])),vec(fieldX(x[1]),py,fieldZ(y[0])),
      vec(fieldX(x[1]),py,fieldZ(y[1])),vec(fieldX(x[0]),py,fieldZ(y[1]))];
  }

  function paintRF(frame) {
    const {result,snapshot}=frame;
    const footprint=selectedRF(frame);
    const project=['project','publish'].includes(snapshot.type);
    const shown=project?result.stage:snapshot.i??0;
    layerGrid(result.plan,result.stage);
    rfGeometry.layers.forEach((mesh,i)=>{mesh.visible=i<=shown;});
    rfGeometry.pick.visible=shown===result.stage;
    rfMark.visible=rfGeometry.pick.visible;
    if (rfGeometry.pick.visible) hits.push(rfGeometry.pick);
    const row=result.plan[result.stage];
    const [y,x]=footprint.output;
    rfMark.position.set(fieldX(row.start[1]+x*row.jump[1]),heightAt(result.stage)+.18,fieldZ(row.start[0]+y*row.jump[0]));
    rfMark.scale.set(row.jump[1]*cell*.96,.18,row.jump[0]*cell*.96);
    envelope.visible=reached.visible=project;
    const areas=footprint.stack.map(({bounds,row},i)=>areaEdges(bounds.map(([start,end],axis)=>
      [row.start[axis]+(start-.5)*row.jump[axis],row.start[axis]+(end-.5)*row.jump[axis]]),i));
    const [a,,c]=areas[0];
    envelope.position.set((a.x+c.x)/2+shift,-.043,(a.z+c.z)/2);
    envelope.scale.set(c.x-a.x,.075,c.z-a.z);
    if (project) {
      let n=0;
      for (const sy of footprint.input.reached[0]) for (const sx of footprint.input.reached[1]) {
        obj.position.set(xProject(sx+.5),.026,fieldZ(sy+.5));
        obj.scale.set(cell*.89,.037,cell*.89);
        obj.updateMatrix();reached.setMatrixAt(n++,obj.matrix);
      }
      reached.count=n;reached.instanceMatrix.needsUpdate=true;
    }
    const [theory,valid]=[footprint.input.theoreticalCount,footprint.input.realCount];
    const last=result.plan[shown];
    rfHeadline.setText('S06 · '+last.id+'    /    '+span(last.shape)+'    ·    r '+span(last.r)+'    j '+span(last.jump));
    rfStatus.setText(project?'H/W '+coord(footprint.output)+' → '+span(row.r)+'    ·    gerçek '+valid+' / '+theory:
      'Girdi ↑ '+last.id+'    ·    teorik boyut ve sıçrama');
    rfBounds.setText(project?'Kiremit · sınır dışı   /   altın · gerçek destek   /   '+(theory-valid)+' padding kesintisi':'Katman düzlemleri piksel merkezine hizalı.');
    projectionTitle.setText('Girdi düzlemi · '+span(result.plan[0].shape));
    projectionLabel.setText(project?'Altın '+valid+' gerçek piksel   /   kiremit '+(theory-valid)+' kesinti':'Geri izdüşüm bekleniyor');
    animation={type:'rf',areas,project,shift};
  }

  const compared=[];
  const formats=[];
  for (const [x,name] of [[-6.0,'Conv s=1 → ReLU → MaxPool'],[6.0,'Conv s=2 → ReLU']]) {
    block(compare,x,-.32,0,10.9,.18,11.35,board);
    const title=label(compare,x,-4.85,10,.64,name,{y:-.215});
    const shape=label(compare,x,-3.98,10,.55,'',{y:-.215});
    const info=label(compare,x,4.26,10.35,.65,'',{y:-.214});
    const plates=Array.from({length:2},(_,c)=>Array.from({length:4},(_,i)=>{
      const px=x+(c===0?-3.54:1.25)+(i%2)*.9;
      const pz=-2.37+Math.floor(i/2)*.93;
      const mesh=block(compare,px,-.22,pz,.76,.45,.77,aqua);
      const t=label(compare,px,pz,.76,.48,'',{y:.017});
      return {mesh,t};
    }));
    const finals=Array.from({length:2},(_,c)=>{
      const px=x-2.05+c*4.1;
      const base=block(compare,px,.07,1.13,2.0,.58,1.51,peat);
      const value=block(compare,px,.53,1.13,1.70,.34,1.26,gold);
      const t=label(compare,px,2.31,3,.65,'',{y:-.216});
      return {base,value,t};
    });
    const links=Array.from({length:2},()=>d.beam(compare,gold,.073));
    compared.push({x,title,shape,info,plates,finals,links});
  }
  const same=label(compare,0,5.51,21,.55,'',{y:-.219});
  for (const [x,title,area] of [[-6,'GAP + Dense',1],[6,'Flatten + Dense',64]]) {
    const channels=64;
    block(cost,x,-.32,0,10.9,.18,11.35,board);
    label(cost,x,-5.32,10,.61,title,{y:-.215});
    const feats=label(cost,x,3.67,10,.60,'',{y:-.214});
    const param=label(cost,x,4.78,10.15,.53,'',{y:-.214});
    const tiles=new THREE.InstancedMesh(d.boxGeometry,d.solid(x<0?aqua:purple),channels*area);
    tiles.frustumCulled=false;cost.add(tiles);
    for (let c=0;c<channels;c++) {
      const x0=x-2.94+(c%8)*.84;
      const z0=1.87-(7-Math.floor(c/8))*.79;
      for (let px=0;px<area;px++) {
        const size=area===1?.70:.079;
        const dx=area===1?0:(px%8-3.5)*.086;
        const dz=area===1?0:(Math.floor(px/8)-3.5)*.086;
        obj.position.set(x0+dx,area===1?.12:.37,z0+dz);
        obj.scale.set(size,area===1?.30:.82,size);
        obj.updateMatrix();tiles.setMatrixAt(c*area+px,obj.matrix);
      }
    }
    const outputs=Array.from({length:3},(_,j)=>block(cost,x+(j-1)*1.62,.05,2.92,1.08,.47,.65,x<0?teal:purple));
    formats.push({tiles,feats,param,outputs});
  }
  function paintCompare(frame) {
    const {result,snapshot}=frame;
    const {common,direct,pool}=result;
    const first=snapshot.index>=2, second=snapshot.index>=3;
    compared.forEach((lane,i)=>{
      const visible=i?second:first;
      const item=i?direct:common;
      const final=i?direct.activation.values:pool.values;
      lane.shape.setText(visible?'Conv '+span(item.engine.shape)+'   /   '+item.engine.macsPerSample+' MAC':'X '+span(item.engine.inputShape)+'   /   K '+span(item.engine.kernelShape));
      lane.info.setText(visible?'Çıkış '+values(final)+'  ·  '+item.engine.parameters+' parametre':'Ortak tensör ve ağırlık adresi');
      lane.plates.forEach((panel,c)=>panel.forEach(({mesh,t},n)=>{
        const count=item.activation.values.length/2;
        mesh.visible=visible&&n<count;
        const value=item.activation.values[c*count+n];
        mesh.material=d.solid(value===0?color.rail:aqua);
        t.setText(mesh.visible?val(value):'');
      }));
      lane.finals.forEach(({base,value,t},j)=>{
        base.visible=value.visible=visible;
        value.scale.y=.19+.28*Math.abs(final[j]);
        value.position.y=.36+value.scale.y/2;
        t.setText(visible?'Kanal '+j+'   →   '+val(final[j]):'');
      });
    });
    same.setText('S04 · aynı X / K / b    ·    sol: pencere içinden seçim    /    sağ: seyrek öğrenilebilir örnekleme');
    animation={type:'compare',index:snapshot.type==='stride-conv'?1:0,first,second,pool};
  }
  function paintCosts(frame) {
    const {result,snapshot}=frame;
    const [h,w]=result.plan.at(-1).shape;
    formats.forEach(({tiles,feats,param,outputs},i)=>{
      const row=result.costs[i];
      tiles.visible=i===0||snapshot.index>=2;
      outputs.forEach(item=>{item.visible=snapshot.index>=3;});
      feats.setText(tiles.visible?(i===0?'64 kanal × 1':'64 kanal × '+h+' × '+w)+' → '+row.features+' öznitelik':'Uzamsal eksenler korunuyor');
      param.setText(snapshot.index>=3?row.parameters+' parametre  /  '+row.mac+' MAC · 3 sınıf':'');
    });
  }

  function animate(progress) {
    if (!animation) return;
    if (animation.type==='window') {
      const {anchor,emitter,available,paths,valid,scanning,max,back}=animation;
      flow.visible=available&&scanning&&!!anchor;
      if (anchor) {
        const fraction=scanning?progress:1;
        const compete=max&&scanning&&fraction<.64;
        const converge=max?Math.max(0,(fraction-.64)/.36):fraction;
        reduction.join(emitter,anchor,available&&max&&!back?converge:0);
        if (flow.visible) {
          if (compete) flow.position.copy(valid[Math.min(valid.length-1,Math.floor(fraction/.64*valid.length))]);
          else flow.position.copy(emitter).lerp(anchor,converge);
        }
        inputs.forEach((beam,i)=>beam.join(valid[i]??anchor,anchor,available&&!max&&!back&&valid[i]?
          Math.max(0,Math.min(1,fraction*1.36-.36*i/valid.length)):0));
        scatter.forEach((beam,i)=>beam.join(anchor,paths[i]??anchor,paths[i]?progress:0));
      }
    }
    if (animation.type==='rf') {
      const {areas,project,shift}=animation;
      const ground=areas[0][0].clone();
      projectionBeam.join(ground,ground.clone().add(vec(shift,-.06,0)),project?progress:0);
      let index=0;
      areas.forEach((polygon,i)=>{
        if (i>0) polygon.forEach((p,j)=>rfGuide[index++].join(p,areas[i-1][j],project?progress:0));
      });
      while (index<rfGuide.length) rfGuide[index++].mesh.visible=false;
    }
    if (animation.type==='compare') {
      compared.forEach(({links,plates,finals},lane)=>{
        const known=lane?animation.second:animation.first;
        links.forEach((link,c)=>{
          const winner=lane?0:animation.pool.records[c].winner.hw[0]*2+animation.pool.records[c].winner.hw[1];
          const from=plates[c][winner].mesh.position.clone().setY(.19);
          const to=finals[c].value.position.clone().setY(.73);
          link.join(from,to,known?(animation.index===lane?progress:1):0);
        });
      });
    }
  }
  function paint(frame) {
    const {result,error,snapshot,config}=frame;
    hits=[];animation=null;
    wait.setText(error?'Teknik port bekleniyor':snapshot.type==='ready'?'O10 · İlk işlem bekleniyor':'');
    subtitle.setText((result?.origin??'GİRDİ BEKLENİYOR')+'   /   '+snapshot.op_id);
    const live=!!result&&!error&&snapshot.index>0;
    route.visible=live&&config.experiment==='window'&&config.source==='linked';
    gapRoute.visible=live&&config.experiment==='window'&&config.source==='s07'&&snapshot.type==='publish';
    outlet.material=d.solid(route.visible?teal:color.rail);
    windows.visible=live&&config.experiment==='window';
    rf.visible=live&&config.experiment==='rf';
    compare.visible=live&&config.experiment==='compare';
    cost.visible=live&&config.experiment==='cost';
    if (windows.visible) paintWindow(frame);
    if (rf.visible) paintRF(frame);
    if (compare.visible) paintCompare(frame);
    if (cost.visible) paintCosts(frame);
    animate(1);
  }
  let near=true;
  return {
    paint,animate,
    detailAt(value) {near=value;detail.visible=value;overview.visible=!value;},
    targets:()=>near?hits:[],
    hit({object,instanceId}) {return object.userData.pick.type==='rf'?{type:'rf',i:instanceId}:object.userData.pick;},
    dispose() {
      for (const {mesh} of labels) {mesh.material.map.dispose();mesh.material.dispose();}
      for (const item of resources) item.dispose();
      for (const item of rfGeometry?.lines??[]) {item.geometry.dispose();item.material.dispose();}
      rfGeometry?.pick.dispose();reached.dispose();
      for (const {tiles} of formats) tiles.dispose();
    },
  };
}
