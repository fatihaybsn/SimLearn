import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stationCenters, stationFootprints, flowCorridors, campusRoutes, routePoints } from './station-layout.js';
import { buildCampusTransport } from './transport.js';
import { color } from './design.js';

function cutCorners(left,right,back,front,r){
  return [[left+r,back],[right-r,back],[right,back+r],[right,front-r],
    [right-r,front],[left+r,front],[left,front-r],[left,back+r]];
}

function outline(points){
  return points.map(([x,z])=>new THREE.Vector2(x,-z));
}

function slabGeometry(points,y,depth,bevel=.26){
  const shape=new THREE.Shape(outline(points));
  const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,steps:1});
  geometry.rotateX(-Math.PI/2);
  geometry.translate(0,y,0);
  return geometry;
}

function slab(parent,points,y,depth,material,bevel){
  const geometry=slabGeometry(points,y,depth,bevel);
  parent.add(new THREE.Mesh(geometry,material));
  return geometry;
}

function buildDecks(parent,d){
  const resources=[];
  const grid=[];
  const collars=[];
  const marks=new THREE.CanvasTexture(document.createElement('canvas'));
  const canvas=marks.image;
  canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d');
  const fade=ctx.createRadialGradient(48,48,14,48,48,48);
  fade.addColorStop(0,'rgba(8,7,9,.95)');
  fade.addColorStop(.68,'rgba(8,7,9,.50)');
  fade.addColorStop(1,'rgba(8,7,9,0)');
  ctx.fillStyle=fade;
  ctx.fillRect(0,0,96,96);
  marks.needsUpdate=true;
  const shadow=new THREE.MeshBasicMaterial({map:marks,transparent:true,depthWrite:false,opacity:.74});
  resources.push(marks,shadow);
  const count=Object.keys(stationCenters).length;
  const shadows=new THREE.InstancedMesh(d.panelGeometry,shadow,count);
  const stripMaterial=new THREE.MeshBasicMaterial({toneMapped:false});
  const strips=new THREE.InstancedMesh(d.boxGeometry,stripMaterial,count);
  const placement=new THREE.Object3D();
  let index=0;
  parent.add(shadows,strips);
  resources.push(shadows,strips,stripMaterial);

  for(const corridor of flowCorridors){
    const footprints=corridor.modes.map(mode=>[...stationCenters[mode],...stationFootprints[mode]]);
    const left=Math.min(...footprints.map(([x,,w])=>x-w))-6;
    const right=Math.max(...footprints.map(([x,,w])=>x+w))+6;
    const back=Math.min(...footprints.map(([,z,,depth])=>z-depth))-6;
    const front=Math.max(...footprints.map(([,z,,depth])=>z+depth))+5;
    const points=cutCorners(left,right,back,front,4.2);
    const bottom=corridor.height-3.7;
    resources.push(slab(parent,points,bottom,1.95,d.solid(color.structure)));
    resources.push(slab(parent,points,bottom+2.16,.58,d.solid(color.deck),.19));
    const accent=new THREE.MeshBasicMaterial({color:color[corridor.tone],toneMapped:false});
    const cassette=cutCorners(left-.35,right+.35,back-.35,front+.35,4.3);
    resources.push(accent,slab(parent,cassette,bottom+1.93,.16,accent,.025));
    const y=bottom+2.94;
    const inset=new THREE.Shape(outline(points));
    inset.holes.push(new THREE.Path(outline(cutCorners(left+.26,right-.26,back+.26,front-.26,4.1)).reverse()));
    const edgeGeometry=new THREE.ShapeGeometry(inset);
    const edgeMaterial=new THREE.MeshBasicMaterial({
      color:new THREE.Color(color[corridor.tone]).lerp(new THREE.Color(color.deck),.69),toneMapped:false,
    });
    const edge=new THREE.Mesh(edgeGeometry,edgeMaterial);
    edge.rotation.x=-Math.PI/2;
    edge.position.y=y+.012;
    parent.add(edge);
    resources.push(edgeGeometry,edgeMaterial);
    for(let x=Math.ceil((left+3)/5)*5;x<right-3;x+=5)grid.push(x,y,back+3,x,y,front-3);
    for(let z=Math.ceil((back+3)/5)*5;z<front-3;z+=5)grid.push(left+3,y,z,right-3,y,z);

    for(const [x,z,w,depth] of footprints){
      placement.rotation.x=-Math.PI/2;
      placement.position.set(x+.9,y+.012,z-.85);
      placement.scale.set((w+3.8)*2,(depth+4.5)*2,1);
      placement.updateMatrix();
      shadows.setMatrixAt(index,placement.matrix);
      const collar=cutCorners(x-w-.5,x+w+.5,z-depth-.5,z+depth+.5,1.55);
      collars.push(slabGeometry(collar,corridor.height-1.13,.23,.13));
      placement.rotation.x=0;
      placement.position.set(x,corridor.height-.81,z+depth+.54);
      placement.scale.set(w*1.39,.11,.24);
      placement.updateMatrix();
      strips.setMatrixAt(index,placement.matrix);
      strips.setColorAt(index,new THREE.Color(color[corridor.tone]));
      index++;
    }
  }
  const collarGeometry=mergeGeometries(collars);
  for(const collar of collars)collar.dispose();
  parent.add(new THREE.Mesh(collarGeometry,d.solid(color.structure)));
  resources.push(collarGeometry);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(grid,3));
  const gridMaterial=new THREE.LineBasicMaterial({color:0x77727a,transparent:true,opacity:.26});
  parent.add(new THREE.LineSegments(geometry,gridMaterial));
  resources.push(geometry,gridMaterial);
  return ()=>{for(const asset of resources)asset.dispose();};
}

export function buildLayout(scene,d){
  scene.background=new THREE.Color(color.sky);
  scene.fog=new THREE.Fog(color.sky,305,760);
  const fill=new THREE.HemisphereLight(0xf2edf1,0x68616a,1.45);
  const key=new THREE.DirectionalLight(0xfff8ef,1.82);
  key.position.set(-72,110,48);
  const rim=new THREE.DirectionalLight(0xeaacb7,.66);
  rim.position.set(28,27,-110);
  scene.add(fill,key,rim);

  const plan=new THREE.Group();
  plan.name='Sistem yerleşimi';
  scene.add(plan);
  const releaseDecks=buildDecks(plan,d);
  const routes=new THREE.Group();
  plan.add(routes);
  const releaseRoutes=buildCampusTransport(routes,campusRoutes.map(route=>({
    points:routePoints(route),color:color[route.tone],conditional:route.conditional,
  })));

  const stage=new THREE.Group();
  stage.name='CNN / O09';
  scene.add(stage);
  d.box(stage,[.1,-.65,0],[48,.22,22.8],color.graphite);
  d.box(stage,[.1,-.50,0],[47.65,.1,22.45],color.stone);
  d.box(stage,[.1,-.42,0],[46.8,.07,21.6],color.paper);
  d.box(stage,[-22.7,-.35,-9.15],[.12,.03,2.1],color.data);
  const labels=[
    d.inscription(stage,[-12.9,-.35,-9.57],18,1.7,{text:'CNN / Konvolüsyon',font:'700 97px Arial',align:'left'}),
    d.inscription(stage,[-12.9,-.35,-8.41],18,.84,{text:'S04 KAYNAK GİRDİSİ  /  O09',ink:'#ffc695',font:'700 69px Arial',align:'left'}),
    d.inscription(stage,[-18.6,-.34,9.75],8.1,.75,{text:'L018 · batch.X',font:'700 80px Arial'}),
    d.inscription(stage,[18.7,-.34,9.75],8.35,.75,{text:'L029 · fwd.conv → O08',font:'700 80px Arial'}),
  ];
  d.box(stage,[-23.3,-.22,0],[.55,.22,.55],color.data);
  d.box(stage,[23.5,-.22,0],[.55,.22,.55],color.result);
  d.box(stage,[.1,-.32,-7.5],[45.2,.1,.085],color.rail);
  d.box(stage,[.1,-.32,7.4],[45.2,.1,.085],color.rail);
  return {stage,showRoutes(value){routes.visible=value;},dispose(){
    releaseDecks();
    releaseRoutes();
    for(const {mesh} of labels){mesh.material.map.dispose();mesh.material.dispose();}
    plan.removeFromParent();
    stage.removeFromParent();
  }};
}
