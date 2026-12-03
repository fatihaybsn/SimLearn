import * as THREE from 'three';
import { partitions } from '../engine/group-split.js';
import { color } from './design.js';

export const SPLIT_TARGET=[-28,1,22.5];
const laneZ={train:-4.8,val:0.1,test:5.0};
const laneColors={train:0x576236,val:0x6c5186,test:0x2e5159};
const classColors=[0xbb4b25,0x6b4b8c,0x596438];
const stationLabel={train:'TRAIN',val:'VAL',test:'TEST · KİLİTLİ'};
const alarm=0x9f3130;
const maximum=360;

export function buildSplitView(scene,d) {
  const root=new THREE.Group();
  root.name='O04 / Gruplu bölme';
  root.position.set(SPLIT_TARGET[0],0,SPLIT_TARGET[2]);
  scene.add(root);
  d.box(root,[0,-0.66,0],[21.7,0.24,22],color.graphite);
  d.box(root,[0,-0.49,0],[21.3,0.10,21.7],color.stone);
  d.box(root,[0,-0.42,0],[21.1,0.07,21.5],color.paper);
  d.box(root,[-10.1,0.13,-9.48],[0.10,0.035,1.35],color.data);
  d.box(root,[0,0.00,-9.48],[20.2,0.22,1.36],color.paper);
  d.inscription(root,[-3.8,0.13,-9.58],12.4,1.14,{text:'Gruplu bölme ve sızıntı',align:'left',font:'700 92px Arial'});
  const caption=d.inscription(root,[6.65,0.13,-9.53],6.1,0.78,{font:'700 69px Arial',ink:'#58463a',align:'left'});

  const laneText={};
  for (const lane of partitions) {
    const z=laneZ[lane], tint=laneColors[lane];
    d.box(root,[0.9,-0.30,z],[18.3,0.19,3.5],color.stone);
    d.box(root,[-8.43,-0.24,z],[0.18,0.11,3.27],tint);
    d.box(root,[8.14,-0.19,z],[3.72,0.24,3.31],color.tile);
    d.inscription(root,[-6.25,-0.19,z-1.35],4.0,0.8,{text:stationLabel[lane],align:'left',font:'700 84px Arial'});
    laneText[lane]=d.inscription(root,[8.13,-0.055,z],3.73,1.16,{font:'700 68px Consolas, monospace'});
    d.segmented(root,[[-8.1,-0.305,z+1.87],[9.8,-0.305,z+1.87]],color.rail);
  }
  d.inscription(root,[-5.69,-0.36,8.9],9.25,0.75,{text:'L004 / L005 · KABUL VE KOPYA BAĞI',align:'left',ink:'#5f4237',font:'700 72px Arial'});
  const exportText=d.inscription(root,[4.65,-0.36,8.9],9.72,0.75,{font:'700 73px Arial'});
  const mapText=d.inscription(root,[0,0.33,-7.82],20.1,0.76,{font:'700 69px Arial',ink:'#4f4439'});
  const outlet=d.box(root,[10.39,-0.10,-4.8],[0.32,0.35,0.62],laneColors.train);
  const outletLink=d.segmented(root,[[10.4,-0.10,-4.8],[11.25,-0.10,-4.8],[11.25,-0.28,-10.5],[-4.3,-0.35,-10.5],[-4.3,-0.36,-11.05]],laneColors.train,true);
  const barrier=d.box(root,[6.15,0.15,5.0],[0.17,0.8,3.32],laneColors.test);

  const mesh=new THREE.InstancedMesh(d.boxGeometry,d.solid(0xffffff),maximum);
  const caps=new THREE.InstancedMesh(d.boxGeometry,d.solid(0xffffff),maximum);
  for (const item of [mesh,caps]) {
    item.count=0;
    item.frustumCulled=false;
    item.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(item);
  }
  const matrix=new THREE.Matrix4();
  const tone=new THREE.Color();
  const links=Array.from({length:2},()=>d.beam(root,color.weight,0.096));
  const badLinks=Array.from({length:2},()=>d.beam(root,alarm,0.14));
  const probeLabels=[0,1].map(()=>d.inscription(root,[0,0,0],2.05,0.76,{font:'700 83px Consolas, monospace',ink:'#3a2734'}));
  const selectionMarker=d.box(root,[0,0,0],[0.69,0.11,0.63],color.ink);
  let records=[];
  let focused;
  let frame;
  let near=false;
  let oldKey;
  let phaseAnimation=false;

  const groupPos=(index)=>[-5.9+(index%19)*0.64,-0.13,-5.6+Math.floor(index/19)*0.66];
  const lanePos=(lane,index)=>[-5.75+(index%18)*0.64,-0.13,laneZ[lane]+0.66-(Math.floor(index/18)%4)*0.56+Math.floor(index/72)*0.94];

  function allocate() {
    const {snapshot,result,probe,selected}=frame;
    const assigned=snapshot.index>=2;
    phaseAnimation=snapshot.type==='assign';
    records=[];
    if (probe && snapshot.index>=1) {
      for (let i=0;i<2;i++) {
        const origin=[-3.4+i*3.3,-0.11,-0.9];
        const lane=probe.lanes[i];
        const destination=assigned?[1.6+i*1.95,-0.11,laneZ[lane]]:origin;
        records.push({id:probe.groups[i],origin,destination,height:0.67,hex:color.weightPale,
          cap:assigned&&!probe.disjoint?alarm:color.weight,selected:probe.groups[i]===selected,symbol:probe.groups[i]});
      }
    } else if (result && snapshot.index>=1) {
      const originIndex=new Map(result.units.map((unit,index)=>[unit.id,index]));
      const overlaps=new Set(result.audit.component_overlaps.map(({id})=>id));
      function add(unit,size,index,lane) {
        const id=unit.id;
        const classes=unit.vector.slice(1).map((count,i)=>count>0?i:-1).filter((i)=>i!==-1);
        const shade=classes.length===1?classColors[classes[0]]:color.weightPale;
        const origin=groupPos(originIndex.get(id));
        const destination=lane?lanePos(lane,index):origin;
        records.push({id,origin,destination,height:Math.min(1.46,0.24+Math.sqrt(size)*0.22),hex:shade,
          cap:lane&&overlaps.has(id)?alarm:laneColors[lane]??color.muted,selected:id===selected,symbol:null});
      }
      if (assigned) {
        const units=new Map(result.units.map((unit)=>[unit.id,unit]));
        for (const lane of partitions) {
          const byGroup=new Map();
          for (const row of result.members[lane]) byGroup.set(row.group_id,(byGroup.get(row.group_id)??0)+1);
          [...byGroup].sort(([a],[b])=>a<b?-1:a>b?1:0).forEach(([id,size],index)=>{
            if (index<72) add(units.get(id),size,index,lane);
          });
        }
      } else {
        result.units.slice(0,133).forEach((unit,i)=>add(unit,unit.members.length,i,null));
      }
    }
    mesh.count=caps.count=records.length;
    mesh.boundingSphere=caps.boundingSphere=null;
    for (const [i,item] of records.entries()) {
      mesh.setColorAt(i,tone.setHex(item.hex));
      caps.setColorAt(i,tone.setHex(item.cap));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    if (caps.instanceColor) caps.instanceColor.needsUpdate=true;
  }

  function animate(fraction) {
    if (!frame) return;
    const progress=phaseAnimation?1-Math.pow(1-Math.max(0,Math.min(1,fraction)),2):1;
    const positions=records.map((item,i)=>{
      const p=new THREE.Vector3(...item.origin).lerp(new THREE.Vector3(...item.destination),progress);
      matrix.makeScale(0.53,item.height,0.52).setPosition(p.x,p.y+item.height/2,p.z);
      mesh.setMatrixAt(i,matrix);
      matrix.makeScale(0.61,0.12,0.60).setPosition(p.x,p.y+item.height+0.04,p.z);
      caps.setMatrixAt(i,matrix);
      p.y+=item.height+0.14;
      return p;
    });
    mesh.instanceMatrix.needsUpdate=caps.instanceMatrix.needsUpdate=true;
    if (phaseAnimation) mesh.boundingSphere=caps.boundingSphere=null;
    const {probe,selected,result,snapshot}=frame;
    const inspected=selected??(snapshot.index>=3?result?.audit.component_overlaps[0]?.id:null);
    const selectedPoints=positions.filter((_,i)=>records[i].id===inspected);
    const kind=probe&&snapshot.index>=2&&!probe.disjoint || selectedPoints.length>1&&!probe?badLinks:links;
    for (const beam of [...links,...badLinks]) beam.mesh.visible=false;
    const points=probe?positions:selectedPoints;
    for (let i=1;i<Math.min(points.length,3);i++) kind[i-1].join(points[0],points[i],1);
    selectionMarker.visible=!!selected && selectedPoints.length>0;
    if (selectionMarker.visible) selectionMarker.position.copy(selectedPoints[0]).y+=0.04;
    probeLabels.forEach((label,i)=>{
      const item=records[i];
      label.setText(item?.symbol??'');
      label.mesh.visible=near && !!item?.symbol;
      if (label.mesh.visible) {
        label.mesh.position.copy(positions[i]);
        label.mesh.position.x+=0.95;
        label.mesh.position.z+=0.40;
        label.mesh.position.y+=0.15;
      }
    });
  }

  function paint(view) {
    frame=view;
    const {snapshot,result,config,probe,error}=view;
    const valid=snapshot.type==='publish'&&!!result?.output;
    const problem=snapshot.index>=3&&(probe&&!probe.disjoint || result&&!result.audit.disjoint_verified);
    caption.setText(probe?'S01 · AYRI GRUP PROBU':config.source==='fixture'?'S01 · KAYNAK REÇETESİ':'O03 · ETKİN MANİFEST');
    mapText.setText(error?'O04 · GİRDİ BEKLİYOR':probe?snapshot.index>=3?(probe.disjoint?'TEK BİLEŞEN · ORTAK KORİDOR':'BİLEŞEN ÇAKIŞMASI · GEÇİŞ KAPALI'):'P07 ↔ P12 · AYRI YAKIN KOPYA PROBU':
      snapshot.index>=1?result.units.length+' AYRIK BİLEŞEN · '+view.inputCount+' KAYIT':'FİZİKSEL GRUP + YAKIN KOPYA → BİLEŞEN');
    exportText.setText(valid?'L006–L009 · O04 ÇIKIŞI HAZIR':problem?'SIZINTI · O04 ÇIKIŞI ENGELLİ':
      snapshot.type==='publish'?'GÖSTERİM · MANİFEST YAYIMLANMADI':'O04 → RGB / ÇIKIŞ BEKLENİYOR');
    outlet.visible=outletLink.visible=valid;
    barrier.visible=snapshot.index>=2;
    for (const lane of partitions) {
      const count=result?.audit.distribution[lane];
      laneText[lane].setText(snapshot.index>=2 && count?count.groups+' grup / '+count.samples:'',
        lane=== 'test'?'#274751':'#39352d');
    }
    const newKey=snapshot.snapshot_id+'/'+view.selected;
    if (oldKey!==newKey) {
      oldKey=newKey;
      allocate();
      animate(phaseAnimation?0:1);
    }
  }

  return {
    paint,animate,
    detailAt(value) {
      if (near===value) return;
      near=value;
      for (const item of probeLabels) item.mesh.visible=value&&!!frame?.probe&&frame.snapshot.index>=1;
    },
    targets:()=>mesh.count>0?[mesh,caps]:[],
    hit:(hit)=>records[hit.instanceId]?.id,
    dispose:()=>{mesh.dispose();caps.dispose();},
  };
}

export const splitPhaseLabel=Object.freeze({
  ready:'Hazır',components:'Bağlı bileşenler',assign:'Bölümlere atama',audit:'Kesişim denetimi',
  publish:'O04 sonuçları',blocked:'Girdi bekleniyor',
});
