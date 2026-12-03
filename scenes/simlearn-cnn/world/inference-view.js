import * as THREE from 'three';
import { color,valueText as val } from './design.js';
import { classNames } from '../engine/curation.js';

export const INFERENCE_TARGET=[55.2,.61,-11.4];
export const INFERENCE_EYE=[55.2,21.0,4.6];
const olive=0x637146,plum=0x705087,amber=0xc17c41;

export function buildInferenceView(scene,d){
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='O26 → O22 · Dondurulmuş çıkarım';
  root.position.set(INFERENCE_TARGET[0],0,INFERENCE_TARGET[2]);
  root.add(overview,detail);scene.add(root);
  const labels=[],edges=[];
  const box=(g,x,y,z,w,h,l,hex)=>d.box(g,[x,y,z],[w,h,l],hex);
  function label(g,x,z,w,h,text='',y=-.325){
    const item=d.inscription(g,[x,y,z],w,h,{text,font:'740 74px Arial',ink:'#382c23'});
    labels.push(item);return item;
  }
  function edge(points,hex,dashed=false){
    const item=d.segmented(root,points,hex,dashed);edges.push(item);return item;
  }
  box(root,0,-.62,0,21.53,.22,10.94,color.graphite);
  box(root,0,-.48,0,21.30,.09,10.7,color.stone);
  box(root,0,-.40,0,21.14,.067,10.56,color.paper);
  label(root,-5.1,-4.68,10.42,.88,'CNN / Dondurulmuş çıkarım');
  const scope=label(root,5.44,-4.62,9.48,.65);
  const status=label(root,0,4.66,20.19,.57);
  const snapshotName=label(detail,-7.08,-2.77,5.84,.53);
  const digest=label(detail,0,3.88,20.06,.51);
  const checkpoint=box(root,-7.17,.27,-1.21,3.62,1.10,2.07,plum);
  const lock=box(root,-3.91,.255,-1.21,1.32,1.08,2.07,color.graphite);
  const lockText=label(detail,-4,-1.21,1.26,.56,'',.802);
  const wire=edge([[-5.33,-.24,-1.21],[-4.59,-.24,-1.21],[-3.92,-.24,-1.21],[-2.16,-.24,-1.21]],plum,true);
  const output=edge([[8.55,-.21,-2.71],[8.55,-.21,-4.09],[8.55,-.21,-8.1]],olive,true);
  const checkpointText=label(detail,-7.18,-1.21,3.43,.54,'',.826);
  const stage=label(detail,3.89,-2.91,11.43,.62);
  const record=label(detail,3.91,1.63,11.47,.61);
  const truth=label(detail,3.91,2.42,11.47,.62);
  const trace=label(detail,0,3.12,20.04,.53);
  const recordNames=[-8.14,-5.63,-3.12].map((x,i)=>{
    const block=box(detail,x,.01,2.18,2.35,.62,1.16,i===1?olive:color.stone);
    const name=label(detail,x,2.18,2.31,.51,'',.332);
    return {block,name};
  });
  const classBars=classNames.map((text,i)=>{
    const x=.6+i*3.26;
    box(detail,x,-.20,-.64,2.84,.21,2.73,color.stone);
    const volume=box(detail,x,.2,-.64,2.06,1,1.55,olive);
    const value=label(detail,x,-.64,2,.63,'',.61);
    const name=label(detail,x,1.01,2.2,.49,text);
    return {volume,value,name,text};
  });
  box(overview,3.89,.17,-.27,12.1,1,4.0,color.resultPale);
  const pixelsMaterial=new THREE.MeshBasicMaterial({color:0xffffff});
  const pixels=new THREE.InstancedMesh(d.boxGeometry,pixelsMaterial,64);
  const tile=new THREE.Matrix4(),tint=new THREE.Color();
  for(let i=0;i<64;i++){
    tile.makeScale(.486,.09,.486);
    tile.setPosition(-7.14+(i%8-3.5)*.495,.028,.15+(Math.floor(i/8)-3.5)*.495);
    pixels.setMatrixAt(i,tile);
  }
  detail.add(pixels);
  let near=false,targets=[],preview;
  function paint(frame){
    const {row,single,config,snapshot,envelope,error}=frame;
    targets=[];
    const mono=config.source==='single',origin=mono?'Tek kare / etiketsiz':config.source==='live'?'Yerel eval':'Temsili protokol';
    const phase=snapshot.type,visibleSingle=mono&&snapshot.index>=1&&!!single;
    const released=!!envelope&&!snapshot.test_lock;
    const possible=mono?visibleSingle&&snapshot.index>=3:!!row&&['decision','truth','publish'].includes(phase);
    const prediction=possible?(mono?single.decision:row):null;
    scope.setText(origin+' · '+(mono?'O31 → O14':'O26 → O22'));
    checkpoint.visible=!mono;
    checkpointText.setText(mono?'':config.source==='live'?'O26 / θ + BN':'O26 / Fixture','#fff9eb');
    lock.visible=!mono;
    lock.material=d.solid(released?olive:color.graphite);
    lockText.setText(mono?'':released?'AÇIK':'KİLİT','#fff9ee');
    snapshotName.setText(mono?single?.input.sourceId??'S02 kaynak geometrisi':frame.scope?.weightsVersion??'');
    wire.visible=released;output.visible=!!frame.metrics;
    status.setText(error?'Q01 · Yetkili girdi bekliyor':mono?'Analitik model · Eval / no-grad':
      frame.audit?'E09 · '+frame.audit.support+' kayıt · '+frame.audit.updates+' güncelleme · L064 / L066':
      released?'Q'+snapshot.state.slice(1)+' · Yalnız dondurulmuş protokol':'Test kilitli · Model ve ölçüm fingerprint’i');
    digest.setText(envelope?envelope.fingerprint.slice(0,27)+'…':'');
    stage.setText(mono?(visibleSingle?'O31 → O05 → O27 → O28 → O18 → O07 → O14':'Tek kare girişi'):
      prediction?'O14 · Argmax / confidence':row?'O22 · Kayıt adresi':'O22 · Test sonucu bölümü');
    record.setText(mono?(visibleSingle?'CHW '+single.input.inputShape.join(' × ')+' · '+single.input.rawSize.join(' × ')+' RGB':''):
      row?row.sample_id+' · '+row.group_id:'');
    truth.setText(mono?(prediction?'Argmax '+classNames[prediction.y_pred]+' · Güven '+val(prediction.confidence):''):
      row?.y_true!=null?'Gerçek '+classNames[row.y_true]+' · Karar '+classNames[row.y_pred]:
      prediction?'Karar '+classNames[prediction.y_pred]+' · Güven '+val(prediction.confidence):'');
    trace.setText(mono&&visibleSingle?'Eval · Gradient kapalı · Etiket portu yok':
      row?(row.provenance==='protocol_fixture'?'S01 · '+row.sample_id+' · Kare bağlı değil':row.sourceId??''):'');
    pixels.visible=visibleSingle;
    if(visibleSingle&&preview!==single.input.preview){
      preview=single.input.preview;
      preview.forEach(([r,g,b],i)=>pixels.setColorAt(i,tint.setRGB(r/255,g/255,b/255,THREE.SRGBColorSpace)));
      pixels.instanceColor.needsUpdate=true;
    }
    const chart=mono?snapshot.index>=4:['truth','publish'].includes(phase);
    classBars.forEach(({volume,value,name,text},i)=>{
      volume.visible=!!prediction;
      const number=prediction?(chart?prediction.p[i]:prediction.logits[i]):null;
      value.setText(prediction?val(number):'','#fff9ef');
      name.setText(prediction?text:'');
      if(!prediction)return;
      const height=.14+Math.min(2.13,Math.abs(number)*(chart?2.32:1.16));
      volume.scale.y=height;volume.position.y=height/2-.06;value.mesh.position.y=height-.043;
      volume.material=d.solid(prediction.y_pred===i?amber:number<0?plum:olive);
    });
    recordNames.forEach(({block,name},i)=>{
      const index=(frame.selection??0)+i-1,id=frame.recordIds[index];
      block.visible=!!id;
      name.setText(id?id.slice(-8):'',i===1?'#fff9ef':'#372a20');
      if(id){block.userData.selection=index;targets.push(block);}
    });
  }
  function detailAt(on){near=on;detail.visible=on;overview.visible=!on;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      edges.forEach(({geometry,material})=>{geometry.dispose();material.dispose();});pixels.dispose();pixelsMaterial.dispose();root.removeFromParent();}};
}
