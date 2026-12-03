import * as THREE from 'three';
import { classNames } from '../engine/curation.js';
import { backboneLayerProbe } from '../state/backbone-run.js';
import { valueText as val } from './design.js';
import { channelSurface, makeOptics, rgbSurface, spectrum, tensorCell, verticalLabel } from './optics.js';

const positions=[[-11.4,3.85,0],[-6.5,5.3,-.6],[-1.35,6.5,-1.9],[3.45,7.2,-2.9],[7.24,7.75,-3.65]];
const titles=['RGB → NCHW','CNN blok 1','CNN blok 2','CNN blok 3','GAP / 64 kanal'];
const inks=[spectrum.amber,spectrum.jade,spectrum.jade,spectrum.jade,spectrum.orchid];
const idle=0x4d404b;
const vectors=positions.map(p=>new THREE.Vector3(...p));
const localNode=new THREE.Vector3(.58,2.15,4.8);
const localEnd=new THREE.Vector3(5.18,2.52,4.3);
const strength=value=>Math.min(1,Math.abs(value)*.43+.13);

export function buildCNNTrace(parent,d,preview){
  const root=new THREE.Group(),scope=new THREE.Group();
  parent.add(root);
  root.add(scope);
  scope.position.set(0,.75,-.52);
  const optics=makeOptics(),labels=[],plates=[];
  function label(group,x,y,z,w,h,text='',style={}){
    const tag=verticalLabel(d,group,x,y,z,w,h,text,style);
    labels.push(tag);
    return tag;
  }
  function texture(group){
    const plate=optics.plate(group);
    plates.push(plate);
    return plate;
  }
  const headline=label(root,-3.1,9.65,-2.1,18,.76);
  const layerNote=label(scope,.3,3.93,4.35,15.8,.65);
  const operands=label(scope,-4.25,.73,4.9,7.6,.52);
  const outNote=label(scope,5.3,1.16,4.86,8.4,.55);
  const surveyMatrix=new THREE.Object3D(),surveyColor=new THREE.Color();
  const inputImage=texture(root);
  inputImage.mesh.position.set(-11.5,4.4,.95);
  inputImage.mesh.scale.set(3.1,2.1,1);
  const displayLayers=positions.slice(0,4).map(([x,y,z],i)=>{
    const group=new THREE.Group();
    group.position.set(x,y,z);
    group.rotation.y=[.12,.24,-.19,.19][i];
    root.add(group);
    const side=[3.05,3.45,2.68,2.04][i];
    const ring=optics.aperture(group,inks[i],side*.56);
    ring.rotation.set(.18,.34,.38);
    ring.position.z=-.13;
    const face=texture(group);
    face.mesh.scale.set(side,side,1);
    const layers=Array.from({length:3},(_,k)=>{
      const layer=texture(group);
      layer.mesh.position.set(.16*(k+1),.18*(k+1),-.32*(k+1));
      layer.mesh.scale.set(side,side,1);
      return layer;
    });
    const probe=optics.aperture(group,spectrum.white,.13);
    probe.position.z=.135;
    const cells=new THREE.InstancedMesh(optics.sphere,optics.basic(0xffffff),25);
    cells.frustumCulled=false;
    group.add(cells);
    const labelTag=label(group,0,-side/2-.54,.09,4.5,.52,titles[i]);
    const shapeTag=label(group,0,-side/2-1.1,.09,4.5,.47);
    return {group,ring,face,layers,probe,cells,labelTag,shapeTag};
  });
  const ports=vectors.slice(1).map((to,i)=>{
    const from=vectors[i];
    const controls=[from.clone().add(new THREE.Vector3(1.65,0,0)),to.clone().add(new THREE.Vector3(-1.6,0,0))];
    const curve=new THREE.CubicBezierCurve3(from,...controls,to);
    const wire=new THREE.Mesh(new THREE.TubeGeometry(curve,18,.025,7,false),optics.basic(idle));
    root.add(wire);
    return {curve,wire,pulse:optics.light(root,inks[i+1],.16)};
  });
  const gap=optics.orb(root,spectrum.orchid,.63);
  gap.group.position.copy(vectors[4]);
  const gapTitle=label(root,7.2,6.1,-3.65,4.7,.52);
  const head=classNames.map((name,k)=>{
    const y=8.95-k*1.95,z=-3.75+k*.68;
    const item=optics.orb(root,[spectrum.amber,spectrum.orchid,spectrum.jade][k],.5);
    item.group.position.set(10.85,y,z);
    const wire=optics.conductor(root,idle,.023);
    wire.join(vectors[4],item.group.position);
    return {...item,wire,tag:label(root,12.17,y,z+.38,2.05,.46,name)};
  });
  const inlet=texture(scope),outlet=texture(scope);
  inlet.mesh.position.set(-8.96,2.22,3.82);
  outlet.mesh.position.copy(localEnd);
  inlet.mesh.scale.set(2.72,2.72,1);
  const inletProbe=optics.aperture(scope,spectrum.amber,.14);
  const outletProbe=optics.aperture(scope,spectrum.jade,.14);
  const reactor=optics.orb(scope,spectrum.jade,.84);
  reactor.group.position.copy(localNode);
  const rail=optics.conductor(scope,idle,.045);
  rail.join(localNode,localEnd);
  const egress=optics.light(scope,spectrum.jade,.12);
  const rows=Array.from({length:9},()=>{
    const node=optics.light(scope,spectrum.amber,.13);
    const wire=optics.conductor(scope,idle,.023);
    const pulse=optics.light(scope,spectrum.white,.095);
    const text=label(scope,0,0,0,1.58,.36);
    return {node,wire,pulse,text};
  });
  let stage=null,stageBlock=-1,lit=false;

  function paintCellSurvey({cells,face},tensor,n,c){
    const [,,height,width]=tensor.shape;
    const columns=Math.min(5,width),rows=Math.min(5,height);
    cells.count=rows*columns;
    for(let i=0;i<cells.count;i++){
      const h=Math.floor((Math.floor(i/columns)+.5)*height/rows);
      const w=Math.floor((i%columns+.5)*width/columns);
      const v=tensorCell(tensor,[n,c,h,w]);
      surveyMatrix.position.set((w+.5-width/2)*face.mesh.scale.x/width,(height/2-h-.5)*face.mesh.scale.y/height,.126);
      surveyMatrix.scale.setScalar(.037+.034*strength(v));
      surveyMatrix.updateMatrix();
      cells.setMatrixAt(i,surveyMatrix.matrix);
      surveyColor.setHex(v<0?spectrum.violet:v>0?spectrum.amber:0x675d69);
      cells.setColorAt(i,surveyColor);
    }
    cells.instanceMatrix.needsUpdate=true;
    cells.instanceColor.needsUpdate=true;
  }
  function renderPlate(plate,tensor,n,c,options={}){
    plate.set([tensor,n,c,options.limit],()=>channelSurface(tensor,n,c,options));
  }
  function mark(probe,surface,[,,h,w],shape,z=.08){
    const [,,H,W]=shape;
    probe.position.copy(surface.position);
    probe.position.x+=(w+.5-W/2)*surface.scale.x/W;
    probe.position.y+=(H/2-h-.5)*surface.scale.y/H;
    probe.position.z+=z;
  }
  function showLattice(frame,n,c){
    const {result,snapshot}=frame;
    const layers= snapshot.type==='layer'?result.layers.slice(0,snapshot.layer+1):
      ['block','gap','head','publish'].includes(snapshot.type)?result.layers.filter(row=>row.block<=(snapshot.block??2)):[];
    const input=result.rgb?.batch.X;
    const ready=!!input&&['input','layer','block','gap','head','publish'].includes(snapshot.type);
    const reference=result.forward?.samples[n];
    const picture=ready?preview?.(result.rgb.snapshot_id,n)?.resize.image:null;
    inputImage.mesh.visible=ready&&!!picture;
    if(inputImage.mesh.visible){
      inputImage.set([picture],()=>rgbSurface(picture));
      const size=2.94/Math.max(picture.width,picture.height);
      inputImage.mesh.scale.set(picture.width*size,picture.height*size,1);
    }
    headline.setText(ready?reference.sample_id+'  ·  '+result.rgb.provenance:'CNN · Girdi, özellik haritaları ve sınıf çıkışı');
    displayLayers.forEach((item,i)=>{
      const last=i?layers.findLast(row=>row.block===i-1):null;
      const tensor=i?last?.output:input;
      const visible=ready&&!!tensor;
      const source=visible&&i===0&&inputImage.mesh.visible;
      item.face.mesh.visible=item.cells.visible=visible&&!source;
      item.ring.material=optics.basic(visible?inks[i]:idle);
      item.probe.visible=visible&&!source&&stage?.block===i-1;
      const layerShape=last?.output.shape.slice(1)??(i?result.plan.blocks[i-1].output:result.plan.input);
      item.shapeTag.setText(layerShape.join(' × '));
      item.layers.forEach((plate,k)=>{
        plate.mesh.visible=visible&&k<2;
        if(plate.mesh.visible)renderPlate(plate,tensor,n,Math.min(c+k+1,tensor.shape[1]-1));
      });
      if(visible&&!source){
        const channel=Math.min(c,tensor.shape[1]-1);
        renderPlate(item.face,tensor,n,channel);
        paintCellSurvey(item,tensor,n,channel);
        if(item.probe.visible)mark(item.probe,item.face.mesh,stage.coord,tensor.shape);
      }
    });
    const gapAvailable=['gap','head','publish'].includes(snapshot.type);
    gap.signal(gapAvailable ? .95 : 0);
    gapTitle.setText(gapAvailable?'GAP · '+result.forward.gap.shape[1]+' kanal':'GAP');
    const y=gapAvailable?result.forward.heads[n].logits:null;
    head.forEach(({group,signal,wire,tag},i)=>{
      wire.join(vectors[4],group.position,y?spectrum.orchid:idle);
      signal(y?strength(y[i]):0,y?.[i]<0?spectrum.violet:[spectrum.amber,spectrum.orchid,spectrum.jade][i]);
      tag.setText(classNames[i]+(y?'  '+val(y[i]):''));
    });
    ports.forEach((port,i)=>{port.wire.material=optics.basic(ready&&layers.some(row=>row.block===i)||gapAvailable?inks[i+1]:idle);});
  }
  function trace(frame,n,c){
    let cells=[],subtitle='',summary='',end=null;
    let columns=3;
    let input=stage?.input,output=stage?.output;
    let inputCoord=stage?.coord,outputCoord=stage?.coord;
    let hue=spectrum.jade;
    if(stage?.window){
      const chosen=stage.window.channels.find(channel=>channel.terms.some(term=>term.product!==0))??stage.window.channels[0];
      columns=new Set(chosen.terms.map(term=>term.v)).size;
      cells=chosen.terms.map(term=>({
        text:term.padded?'Pad':val(term.x)+' × '+val(term.k),value:term.product,
        lit:!term.padded&&term.product!==0,ink:term.product<0?spectrum.violet:spectrum.amber,
      }));
      const chosenTap=chosen.terms.find(term=>!term.padded&&term.product!==0)??chosen.terms.find(term=>!term.padded);
      if(chosenTap)inputCoord=[n,chosen.channel,chosenTap.h,chosenTap.w];
      subtitle=stage.name+' · kanal '+chosen.channel+' / '+stage.window.channels.length;
      summary='Kanal ara toplamı '+val(chosen.subtotal)+' · tüm kanallar '+val(stage.window.value);
      end=stage.value;
    }else if(stage?.pool){
      columns=new Set(stage.pool.terms.map(term=>term.hw[1])).size;
      cells=stage.pool.terms.map(term=>({text:term.padded?'Pad':val(term.value),value:term.value,lit:term.winner,ink:spectrum.jade}));
      subtitle='MaxPool · pencere → tek değer';
      const winner=stage.pool.winner;
      if(winner)inputCoord=[n,c,...winner.hw];
      summary=winner?'Kazanan ['+winner.hw.join(', ')+'] → '+val(winner.value):'';
      end=stage.value;
    }else if(stage?.op_id==='O11'){
      const {cell}=stage;
      cells=[{text:'x '+val(cell.x),value:cell.x},{text:'ẋ '+val(cell.hat),value:cell.hat},
        {text:'γ '+val(cell.gamma),value:cell.gamma},{text:'β '+val(cell.beta),value:cell.beta}];
      const stats=stage.output.units[cell.unit];
      subtitle='BatchNorm · '+(stats.fixed?'Running istatistik':'Batch istatistiği');
      summary='μ '+val(stats.mean)+' · σ² '+val(stats.variance)+' · affine '+val(cell.y);
      end=cell.y;
      hue=spectrum.orchid;
    }else if(stage?.op_id==='O08'){
      const before=tensorCell(stage.input,stage.coord);
      cells=[{text:val(before),value:before}];
      subtitle='ReLU · '+(before>0?'Pozitif sinyal geçer':'Çıkış sıfır');
      summary=val(before)+' → '+val(stage.value);
      end=stage.value;
    }else if(frame.snapshot.type==='gap'){
      const {gap}=frame.result.forward;
      const address=Math.min(c,gap.shape[1]-1);
      const record=gap.records[n*gap.shape[1]+address];
      input=gap.source;
      inputCoord=[n,address,...record.terms[0].hw];
      cells=record.terms.slice(0,9).map(term=>({text:val(term.value),value:term.value}));
      subtitle='Global Average Pooling · kanal '+address;
      summary=val(record.sum)+' / '+record.count+' = '+val(record.value);
      end=record.value;
      hue=spectrum.orchid;
    }else if(['head','publish'].includes(frame.snapshot.type)){
      const head=frame.result.forward.heads[n];
      const index=head.logits.indexOf(Math.max(...head.logits));
      const row=head.rows[index];
      cells=row.terms.slice(0,9).map(({x,weight,product})=>({text:val(x)+' × '+val(weight),value:product}));
      subtitle='Tam bağlı başlık · '+classNames[index]+' logiti';
      summary=row.terms.length+' katkı · bias '+val(row.bias)+' · z '+val(row.value);
      end=row.value;
      hue=spectrum.orchid;
    }
    scope.visible=end!==null;
    if(!scope.visible)return;
    layerNote.setText(subtitle);
    operands.setText(cells.length===9&&subtitle.startsWith('Global')?'9 örnek hücre · tümü ortalamaya katılır':
      !stage&&subtitle.startsWith('Tam')?'İlk 9 katkı · toplam bütün girdileri içerir':'');
    outNote.setText(summary);
    inlet.mesh.visible=inletProbe.visible=!!input;
    outlet.mesh.visible=outletProbe.visible=!!output;
    if(input){
      const [,maxChannel]=input.shape;
      const next=[n,Math.min(inputCoord[1],maxChannel-1),inputCoord[2],inputCoord[3]];
      renderPlate(inlet,input,n,next[1]);
      mark(inletProbe,inlet.mesh,next,input.shape);
    }
    if(output){
      const side=2.7*Math.sqrt(output.shape[2]/input.shape[2]);
      outlet.mesh.scale.set(side,side,1);
      renderPlate(outlet,output,n,outputCoord[1]);
      mark(outletProbe,outlet.mesh,outputCoord,output.shape);
    }
    lit=end!==0;
    reactor.signal(lit?strength(end):0,end<0?spectrum.violet:hue);
    rail.join(localNode,localEnd,lit?hue:idle);
    rows.forEach(({node,wire,text},i)=>{
      const cell=cells[i];
      node.visible=wire.mesh.visible=!!cell;
      text.setText(cell?.text??'');
      if(!cell)return;
      const column=i%columns, row=Math.floor(i/columns);
      node.position.set(-6.35+column*1.52,2.95-row*.83,4.84-column*.16);
      node.scale.setScalar(.11+.13*strength(cell.value??0));
      const enabled=cell.lit??cell.value!==0;
      node.material=optics.basic(enabled?(cell.ink??spectrum.amber):idle);
      wire.join(node.position,localNode,enabled?(cell.ink??0x956948):idle);
      text.mesh.position.copy(node.position).add(new THREE.Vector3(0,-.36,.11));
      node.userData.firing=enabled;
    });
  }

  function paint(frame){
    const {result,snapshot,error}=frame;
    root.visible=!!result?.plan&&!error&&!['comparison','residual'].includes(snapshot.type);
    if(!root.visible)return false;
    const n=frame.selection?.n??0,c=frame.selection?.c??0;
    stage=backboneLayerProbe(frame);
    stageBlock=stage?.block??snapshot.block??(snapshot.type==='input'?0:3);
    showLattice(frame,n,c);
    trace(frame,n,stage?.coord[1]??c);
    animate(1);
    return true;
  }
  function animate(t){
    if(!root.visible)return;
    ports.forEach(({curve,pulse},i)=>{
      pulse.visible=i===stageBlock&&t<1;
      if(pulse.visible)curve.getPoint(t,pulse.position);
    });
    if(!scope.visible)return;
    rows.forEach(({node,pulse},i)=>{
      const p=THREE.MathUtils.clamp((t-.026*i)/.65,0,1);
      pulse.visible=node.visible&&node.userData.firing&&p>0&&p<1;
      if(pulse.visible)pulse.position.lerpVectors(node.position,localNode,p);
    });
    egress.visible=lit&&t>=.54&&t<1;
    if(egress.visible)egress.position.lerpVectors(localNode,localEnd,(t-.54)/.46);
  }
  return {
    paint,animate,targets:()=>displayLayers.slice(1).map(layer=>layer.face.mesh).filter(mesh=>mesh.visible),
    block:mesh=>displayLayers.findIndex(layer=>layer.face.mesh===mesh)-1,
    dispose(){
      labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      displayLayers.forEach(({cells})=>cells.dispose());
      plates.forEach(plate=>plate.dispose());
      ports.forEach(({wire})=>wire.geometry.dispose());
      optics.dispose();root.removeFromParent();
    },
  };
}
