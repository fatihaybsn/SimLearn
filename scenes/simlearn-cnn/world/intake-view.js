import * as THREE from 'three';
import { color } from './design.js';
import { classNames } from '../engine/curation.js';

export const INTAKE_TARGET = [-52,1,4];
const hues = [0xbb4b25,0x6b4b8c,0x596438];
const warm = 0xe6a875;
const classInk = ['#843516','#4f366b','#3f4c25'];
const rows = [-5,-2,1];
const nodes = Object.freeze({
  ready:[-9,0.68,8], task:[-8,0.72,6], manifest:[-4,0.95,6], origin:[-4,0.95,6],
  quality:[0,1.18,6], votes:[4,1.42,6], adjudication:[7.7,1.82,6], duplicates:[5.1,0.83,8.7],
  review:[9.2,0.62,3.4], rejected:[9.2,0.74,8.82], accepted:[9.2,1.1,11.3], publish:[12,0.51,11.3],
});
const routeName = { accepted:'Kabul',review:'İnceleme',rejected:'Ret' };

export function buildIntakeView(scene,d) {
  const root=new THREE.Group();
  root.position.set(-52,0,0);
  root.name='Veri alımı / O01–O03';
  scene.add(root);
  d.box(root,[0,-0.68,3],[26.6,0.23,25],color.graphite);
  d.box(root,[0,-0.53,3],[26.4,0.12,24.8],color.stone);
  d.box(root,[0,-0.44,3],[25.9,0.07,24.3],color.paper);
  d.box(root,[0,0.42,-8.86],[24,0.18,1.95],color.paper);
  d.box(root,[-12,0.53,-8.62],[0.08,0.06,1.8],color.data);
  d.inscription(root,[-4.8,0.55,-8.86],14,1.45,{ text:'Veri kökeni ve kalite',font:'700 94px Arial',align:'left' });
  d.segmented(root,[[-12,-0.38,-6.7],[12,-0.38,-6.7]],color.rail);
  d.segmented(root,[[-12,-0.38,3.9],[12,-0.38,3.9]],color.rail);
  const sourceNote=d.inscription(root,[4.8,0.55,-8.71],12.4,1.04,{ ink:'#5c4b40',font:'700 60px Arial' });
  const archiveLabel=d.inscription(root,[-6.2,-0.39,3.05],11.5,0.88,{ ink:'#5c4b40',font:'700 64px Arial',align:'left' });
  const constraintLabel=d.inscription(root,[6.8,-0.39,3.05],10.5,0.9,{ ink:'#5c4b40',font:'700 61px Arial',align:'left' });

  const archive=new THREE.Group();
  root.add(archive);
  const strips=new THREE.InstancedMesh(d.boxGeometry,d.solid(0xffffff),1000);
  const heads=new THREE.InstancedMesh(d.boxGeometry,d.solid(0xffffff),100);
  archive.add(strips,heads);
  strips.frustumCulled=heads.frustumCulled=false;
  const headHit=[];
  const groupPoint=new Map();
  const bridges=new THREE.InstancedMesh(d.boxGeometry,d.solid(color.weight),120);
  bridges.frustumCulled=false;
  archive.add(bridges);
  bridges.count=0;
  const selectedBox=d.box(archive,[0,0,0],[0.72,0.10,0.66],color.ink);
  const groupSign=d.inscription(root,[-3.2,-0.38,2.9],12,0.77,{ ink:'#4e3d32',font:'700 65px Consolas, monospace' });

  for (let id=0;id<rows.length;id++) {
    d.box(archive,[-1.1,-0.36,rows[id]],[19.4,0.10,2.40],color.stone);
    d.inscription(root,[-10.8,-0.30,rows[id]],3.8,0.73,{text:id+' · '+classNames[id],ink:classInk[id],font:'700 63px Arial',align:'left'});
  }

  const gates=new THREE.Group();
  root.add(gates);
  const createGate=(key,label,ink,w=1.55)=>{
    const [x,y,z]=nodes[key];
    d.box(gates,[x,y/2-0.35,z],[w,y+0.32,w],color.graphite);
    d.box(gates,[x,y-0.17,z],[w+0.12,0.15,w+0.12],ink);
    const isRoute=Object.hasOwn(routeName,key);
    d.inscription(gates,isRoute?[x+1.93,-0.36,z+0.15]:[x,-0.36,z+1.42],isRoute?2.24:3.25,0.64,{text:label,font:'700 73px Arial'});
  };
  createGate('task','Görev · O01',color.data);
  createGate('origin','Manifest · O02',warm);
  createGate('quality','Kalite · O03',0xb99469);
  createGate('votes','İki etiketçi',color.weight);
  createGate('adjudication','Hakem',color.weightPale,1.05);
  createGate('duplicates','Tam kopya',0x9b8172,1.05);
  createGate('review','İnceleme',0xc68a43);
  createGate('rejected','Ret',0x894548);
  createGate('accepted','Kabul',color.result);

  const ballot=new THREE.Group();
  gates.add(ballot);
  const ballots=[-0.58,0.58].map((dz)=>{
    d.box(ballot,[4,1.51,6+dz],[1.16,0.37,0.59],0xc2acd9);
    return d.inscription(ballot,[4,1.71,6+dz],1.12,0.52,{font:'700 77px Consolas, monospace'});
  });
  const ruling=d.inscription(gates,[7.7,2.01,5.48],1.1,0.6,{font:'700 79px Consolas, monospace'});
  const verdict=d.inscription(gates,[9.2,1.15,11.28],1.36,0.7,{font:'700 72px Consolas, monospace',ink:'#faf6e8'});
  const routeLabels=Object.entries(routeName).map(([status,name])=>{
    const [x,,z]=nodes[status];
    const plane=d.inscription(root,[x-0.07,-0.37,z-1.35],3.7,0.58,{font:'700 70px Arial'});
    return { status,name,plane };
  });

  const vector=(p)=>new THREE.Vector3(...p);
  const links=[
    ['task','origin'],['origin','quality'],['quality','votes'],['votes','adjudication'],
    ['task','review'],['quality','rejected'],['quality','review'],
    ['votes','review'],['votes','accepted'],['adjudication','accepted'],['adjudication','review'],['accepted','publish'],
  ];
  for (const [a,b] of links) {
    const av=nodes[a], bv=nodes[b];
    d.segmented(root,[[av[0],-0.36,av[2]],[bv[0],-0.36,bv[2]]],color.rail,false);
  }
  const inputPort=d.inscription(root,[-7.8,-0.37,13.55],8.4,0.7,{text:'L001 · ÇEKİM PLANI   /   L002 · SINIF HARİTASI',font:'700 63px Arial',align:'left'});
  const outPort=d.inscription(root,[8.1,-0.36,13.55],8.3,0.72,{text:'L004 / L005 → O04 · BÖLME',font:'700 63px Arial'});
  const activeNote=d.inscription(root,[0.0,-0.37,12.15],13.5,0.78,{ink:'#473329',font:'700 68px Arial'});
  const rod=d.beam(root,color.data,0.11);
  const slip=d.box(root,[-8,0.8,6],[0.43,0.39,0.43],warm);
  const slipTop=d.inscription(root,[-8,1.03,6],0.43,0.43,{font:'700 76px Arial'});
  slipTop.setText('ID');
  const motionFrom=vector(nodes.ready), motionTo=vector(nodes.ready);
  let lastSnapshot;
  let lastLocation='ready';
  let lastArchive='';
  let detail=false;
  let enabled=false;
  let detailFrame=null;
  const pos=new THREE.Vector3();
  const mat=new THREE.Matrix4();
  const shade=new THREE.Color();

  const probe=new THREE.Group();
  root.add(probe);
  d.box(probe,[6,-0.23,1.31],[2.05,0.28,0.89],color.weightPale);
  d.box(probe,[10,-0.23,1.31],[2.05,0.28,0.89],color.weightPale);
  d.inscription(probe,[6,-0.07,1.31],1.7,0.72,{text:'P07',font:'700 78px Arial'});
  d.inscription(probe,[10,-0.07,1.31],1.7,0.72,{text:'P12',font:'700 78px Arial'});
  const probeBridge=d.beam(probe,color.weight,0.09);
  probeBridge.join(vector([6.9,-0.06,1.31]),vector([9.08,-0.06,1.31]));
  const probeHit=d.box(probe,[8,-0.02,1.31],[1.55,0.16,0.4],color.weight);
  probeHit.userData.intakePick={ kind:'probe' };

  const start=new THREE.Vector3(), end=new THREE.Vector3(), center=new THREE.Vector3(), vectorUp=new THREE.Vector3(0,1,0);
  const rotation=new THREE.Quaternion(), bridgeScale=new THREE.Vector3();
  function drawArchive(groups,selection,visible,edges) {
    const key=JSON.stringify([groups.map(({ id,samples })=>[id,samples.length]),edges.map((edge)=>[edge.from,edge.to])]);
    if (key!==lastArchive) {
      lastArchive=key;
      headHit.length=0;
      groupPoint.clear();
      const counts=[0,0,0,0];
      let tile=0;
      const painted=groups.slice(0,100);
      for (const [index,group] of painted.entries()) {
        const c=group.truth ?? 3;
        const slot=counts[c]++;
        const px=-8.65+(slot%24)*0.73;
        const pz=(rows[c]??2.55)+(Math.floor(slot/24)-0.6)*0.72;
        const size=Math.min(group.samples.length,10,1000-tile);
        for (let i=0;i<size;i++) {
          mat.makeScale(0.59,0.14,0.51).setPosition(px,-0.225+i*0.16,pz);
          strips.setMatrixAt(tile,mat);
          strips.setColorAt(tile++,shade.setHex(hues[c]??color.muted));
        }
        mat.makeScale(0.64,0.16,0.56).setPosition(px,-0.225+size*0.16,pz);
        heads.setMatrixAt(index,mat);
        heads.setColorAt(index,shade.setHex(hues[c]??color.muted));
        headHit.push(group.id);
        groupPoint.set(group.id,[px,-0.09+size*0.16,pz]);
      }
      let edgeIndex=0;
      for (const { physical_part_ids:[left,right] } of edges) {
        if (edgeIndex===120) break;
        if (left===right || !groupPoint.has(left) || !groupPoint.has(right)) continue;
        start.set(...groupPoint.get(left));
        end.set(...groupPoint.get(right));
        center.copy(start).lerp(end,0.5);
        end.sub(start);
        bridgeScale.set(0.052,end.length(),0.052);
        rotation.setFromUnitVectors(vectorUp,end.normalize());
        mat.compose(center,rotation,bridgeScale);
        bridges.setMatrixAt(edgeIndex++,mat);
      }
      bridges.count=edgeIndex;
      bridges.instanceMatrix.needsUpdate=true;
      heads.count=headHit.length;
      strips.count=tile;
      heads.boundingSphere=strips.boundingSphere=null;
      for (const mesh of [strips,heads]) {
        mesh.instanceMatrix.needsUpdate=true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
      }
    }
    archive.visible=visible;
    if (selection && groupPoint.has(selection)) selectedBox.position.set(...groupPoint.get(selection));
    selectedBox.visible=!!selection && groupPoint.has(selection);
    groupSign.setText(selection?'Fiziksel grup '+selection:'');
  }

  function paint(frame, visibleGroups) {
    const { snapshot,data,selected }=frame;
    const local=data.provenance==='local_manifest';
    detailFrame={ showData:local?snapshot.state==='Q08':snapshot.index>=2,final:snapshot.state==='Q08',ballots:false };
    const { type,case_id,check }=snapshot;
    const caseRecord=data.cases.find(({ sample_id })=>sample_id===case_id);
    const showData=local?snapshot.state==='Q08':snapshot.index>=2;
    drawArchive(visibleGroups ?? data.groups,selected?.kind==='group'?selected.id:null,showData,data.product.near_edges);
    sourceNote.setText((local?'YEREL MANİFEST':'S01 · TEMSİLİ KAYIT')+'   /   '+data.version);
    const groupCount=(visibleGroups??data.groups).length;
    archiveLabel.setText(groupCount+' fiziksel grup  /  '+(groupCount>100?'ilk 100 kolon':local?'yerel kabul':'kaynak kota reçetesi'));
    constraintLabel.setText(local?data.product.near_edges.length+' kabul edilen yakın çift':'Ayrı yakın kopya probu');
    probe.visible=showData && !!data.probe;
    groupSign.mesh.visible=detail && showData;
    routeLabels.forEach(({ status,plane })=>{
      const count=data.cases.filter((sample)=>sample.decision.status===status).length;
      plane.setText(snapshot.state==='Q08'?String(count):'');
      plane.mesh.visible=detail && snapshot.state==='Q08';
    });
    if (snapshot.snapshot_id!==lastSnapshot?.snapshot_id) {
      const location=type==='route'?check.state:nodes[type]?type:'ready';
      const contiguous=lastSnapshot?.branch_id===snapshot.branch_id && lastSnapshot.index+1===snapshot.index;
      const previous=lastSnapshot?.case_id!==case_id && case_id?'manifest':lastLocation;
      motionFrom.copy(vector(nodes[contiguous?previous:location]));
      motionTo.copy(vector(nodes[location]));
      lastSnapshot=snapshot;
      lastLocation=location;
    }
    const showVotes=type==='votes' || type==='adjudication' || type==='route';
    const votes=caseRecord?.raw.ratings ?? caseRecord?.raw.labels_from_reviewers ?? [];
    for (const [i,plate] of ballots.entries()) plate.setText(showVotes && votes[i]!=null?String(votes[i]):'');
    detailFrame.ballots=showVotes && votes.length>0;
    ballot.visible=detail && detailFrame.ballots;
    ruling.setText(type==='adjudication' && check.state==='passed'?check.note:'');
    verdict.setText(type==='route' && check.state==='accepted'?String(caseRecord.decision.truth):'');
    activeNote.setText(case_id?case_id+'   /   '+casePhaseLabel(snapshot):type==='publish'?'O03 → O04 · Kabul kayıtları ve kopya bağı portu':'');
    activeNote.mesh.visible=detail;
    inputPort.mesh.visible=outPort.mesh.visible=detail;
    slip.visible=slipTop.mesh.visible=enabled && snapshot.index>0;
    animate(0);
  }

  function animate(fraction) {
    const t=1-Math.pow(1-Math.max(0,Math.min(1,fraction)),2);
    pos.lerpVectors(motionFrom,motionTo,t);
    pos.y+=0.28*Math.sin(Math.PI*t);
    slip.position.copy(pos);
    slipTop.mesh.position.copy(pos);
    slipTop.mesh.position.y+=0.207;
    rod.join(motionFrom,motionTo,t);
    if (!slip.visible) rod.mesh.visible=false;
  }

  function detailAt(visible) {
    if (detail===visible) return;
    detail=visible;
    if (!detailFrame) return;
    groupSign.mesh.visible=detail && detailFrame.showData;
    ballot.visible=detail && detailFrame.ballots;
    routeLabels.forEach(({ plane })=>{ plane.mesh.visible=detail && detailFrame.final; });
    activeNote.mesh.visible=inputPort.mesh.visible=outPort.mesh.visible=detail;
  }
  return {
    paint,animate,detailAt,
    enable(value){
      enabled=value;
      if(value)return;
      slip.visible=slipTop.mesh.visible=rod.mesh.visible=false;
    },
    targets:()=>[...(headHit.length && archive.visible?[heads]:[]),...(probe.visible?[probeHit]:[])],
    hit(hit) {
      if (hit.object===heads && hit.instanceId!=null) return {kind:'group',id:headHit[hit.instanceId]};
      return hit.object.userData.intakePick;
    },
    dispose:()=>{ strips.dispose(); heads.dispose(); bridges.dispose(); },
  };
}

export const casePhaseLabel = ({ type }) => ({
  ready:'Hazır',task:'Görev kapısı',manifest:'Kaynak manifesti',origin:'Köken denetimi',
  quality:'Kalite kontrolü',votes:'Etiketçi oyları',adjudication:'Hakem kararı',
  route:'Karar çıkışı',duplicates:'Tam kopya kontrolü',publish:'Manifest yayımlandı',
})[type];
