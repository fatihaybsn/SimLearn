import * as THREE from 'three';
import { channelSurface, makeOptics, spectrum } from './optics.js';

const vertical=new THREE.Vector3(0,1,0);
const headLength=3.25;

function lineParts(points,conditional){
  const verts=points.map(point=>new THREE.Vector3(...point));
  const parts=[];
  for(let i=1;i<verts.length;i++){
    const from=verts[i-1],end=verts[i];
    const length=from.distanceTo(end);
    if(length<.01)continue;
    const trimmed=i===verts.length-1?Math.max(0,length-headLength):length;
    if(conditional){
      for(let j=0;j<trimmed;j+=5.2){
        parts.push([from.clone().lerp(end,j/length),from.clone().lerp(end,Math.min(j+3.3,trimmed)/length)]);
      }
    }else if(trimmed>0){
      parts.push([from,from.clone().lerp(end,trimmed/length)]);
    }
  }
  return {verts,parts};
}

const matrix=new THREE.Object3D();
function place(mesh,index,from,to,width,depth){
  const direction=to.clone().sub(from);
  matrix.position.copy(from).lerp(to,.5);
  matrix.scale.set(width,direction.length(),depth);
  matrix.quaternion.setFromUnitVectors(vertical,direction.normalize());
  matrix.updateMatrix();
  mesh.setMatrixAt(index,matrix.matrix);
}

export function buildCampusTransport(parent,routes){
  const geometries=[new THREE.BoxGeometry(),new THREE.ConeGeometry(1,1,4)];
  const materials=[new THREE.MeshStandardMaterial({color:0x211e22,roughness:.44,metalness:.4}),
    new THREE.MeshBasicMaterial({toneMapped:false}),new THREE.MeshBasicMaterial({toneMapped:false})];
  const paths=routes.map(route=>({...route,...lineParts(route.points,route.conditional)}));
  const segments=paths.flatMap(path=>path.parts.map(pair=>({pair,color:path.color})));
  const casing=new THREE.InstancedMesh(geometries[0],materials[0],segments.length);
  const core=new THREE.InstancedMesh(geometries[0],materials[1],segments.length);
  const heads=new THREE.InstancedMesh(geometries[1],materials[2],paths.length);
  segments.forEach(({pair,color},i)=>{
    place(casing,i,...pair,1.58,.54);
    place(core,i,...pair,.86,.59);
    core.setColorAt(i,new THREE.Color(color));
  });
  paths.forEach(({verts,color},i)=>{
    const next=verts.at(-1),start=verts.at(-2);
    const base=next.clone().addScaledVector(start.clone().sub(next).normalize(),Math.min(headLength,start.distanceTo(next)));
    place(heads,i,base,next,1.78,1.38);
    heads.setColorAt(i,new THREE.Color(color));
  });
  parent.add(casing,core,heads);
  return ()=>{
    for(const mesh of [casing,core,heads]){mesh.dispose();mesh.removeFromParent();}
    for(const asset of [...geometries,...materials])asset.dispose();
  };
}

export function buildActiveTransport(parent){
  const group=new THREE.Group();
  const bodyGeometry=new THREE.BoxGeometry();
  const tipGeometry=new THREE.ConeGeometry(1,1,4);
  const shade=new THREE.MeshBasicMaterial({color:0x141215,toneMapped:false});
  const light=new THREE.MeshBasicMaterial({toneMapped:false});
  const tip=new THREE.Mesh(tipGeometry,light);
  const optics=makeOptics();
  const parcel=new THREE.Group();
  const marker=optics.light(parcel,spectrum.white,.46);
  const channels=Array.from({length:3},(_,i)=>{
    const plate=optics.plate(parcel);
    plate.mesh.position.set((i-1)*.42,(i-1)*.40,(i-1)*-.23);
    plate.mesh.scale.set(2.4,2.4,1);
    plate.mesh.rotation.set(-.5,-.25,.16);
    return plate;
  });
  const logits=[spectrum.amber,spectrum.orchid,spectrum.jade].map((ink,i)=>{
    const dot=optics.light(parcel,ink,.38);
    dot.position.x=(i-1)*.86;
    return {dot,ink};
  });
  group.add(tip,parcel);
  group.visible=false;
  parent.add(group);
  const dir=new THREE.Vector3();
  const shafts=[];
  let path;
  let travel=null;
  function setSegment(mesh,from,to,width,depth){
    dir.subVectors(to,from);
    mesh.position.copy(from).lerp(to,.5);
    mesh.scale.set(width,dir.length(),depth);
    mesh.quaternion.setFromUnitVectors(vertical,dir.normalize());
  }
  function show(points,color,animate,payload){
    const {verts,parts}=lineParts(points.map(([x,y,z])=>[x,y+3.9,z]),false);
    while(shafts.length<parts.length){
      const outer=new THREE.Mesh(bodyGeometry,shade);
      const core=new THREE.Mesh(bodyGeometry,light);
      group.add(outer,core);
      shafts.push([outer,core]);
    }
    shafts.forEach(([outer,core],index)=>{
      const part=parts[index];
      outer.visible=core.visible=Boolean(part);
      if(part){
        setSegment(outer,...part,2.05,.76);
        setSegment(core,...part,1.12,.85);
      }
    });
    const end=verts.at(-1),before=verts.at(-2);
    const base=end.clone().addScaledVector(before.clone().sub(end).normalize(),Math.min(headLength,before.distanceTo(end)));
    setSegment(tip,base,end,1.92,1.75);
    light.color.setHex(color);
    parcel.position.copy(verts[0]);
    parcel.visible=animate;
    marker.visible=animate&&!payload;
    marker.material=optics.basic(color);
    channels.forEach((plate,c)=>{
      plate.mesh.visible=!!payload?.tensor;
      if(plate.mesh.visible)plate.set([payload.tensor,payload.n,c],
        ()=>channelSurface(payload.tensor,payload.n,c,{limit:3}));
    });
    logits.forEach(({dot,ink},i)=>{
      dot.visible=!!payload?.logits;
      if(!dot.visible)return;
      const value=payload.logits[i];
      dot.scale.setScalar(.24+Math.min(.31,Math.abs(value)*.19));
      dot.material=optics.basic(value<0?spectrum.violet:ink);
    });
    path=new THREE.CurvePath();
    for(let i=1;i<verts.length;i++)path.add(new THREE.LineCurve3(verts[i-1],verts[i]));
    travel=animate?0:null;
    group.visible=true;
  }
  function hide(){group.visible=false;travel=null;}
  function update(dt){
    if(travel===null)return;
    travel=Math.min(1,travel+dt/.95);
    path.getPoint(travel,parcel.position);
    parcel.position.y+=Math.sin(travel*Math.PI)*3.5;
    if(travel===1)hide();
  }
  return {show,hide,update,dispose(){
    group.removeFromParent();
    channels.forEach(plate=>plate.dispose());
    optics.dispose();
    for(const asset of [bodyGeometry,tipGeometry,shade,light])asset.dispose();
  }};
}
