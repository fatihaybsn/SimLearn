import * as THREE from 'three';
import { color, valueText as val } from './design.js';

export const CHECKPOINT_TARGET=[15,.6,-36.1];
export const CHECKPOINT_EYE=[15,20.5,-20.4];
const names={theta:'θ',adam_m:'Adam m',adam_v:'Adam v',optimizer_step:'Optimizer step',bn_running:'Running BN',
  next_epoch:'Sonraki epoch',observed_batch_ids:'Batch ID',global_step:'Global step',next_rng_draw:'RNG çekilişi',
  sampler:'Sampler imleci',augmentation:'Augmentation RNG'};
const shortNames=['θ','Adam m','Adam v','Opt. step','BN','Epoch','Batch ID','Step','RNG','Sampler','Aug.'];
export const checkpointField=name=>names[name];
export function checkpointValue(name,value){
  if(name==='bn_running')return 'μ '+val(value.scalar.mean[0])+' · σ² '+val(value.scalar.variance[0]);
  if(name==='observed_batch_ids')return value.join(' / ');
  if(name==='sampler')return 'epoch '+value.epoch+' · sıra '+value.position;
  if(name==='augmentation')return 'çekiliş '+value.count+' · state '+value.state;
  return val(value);
}

export function buildCheckpointView(scene,d){
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='O26 · Checkpoint';
  root.position.set(CHECKPOINT_TARGET[0],0,CHECKPOINT_TARGET[2]);
  root.add(detail,overview);scene.add(root);
  const labels=[],edges=[];
  const box=(parent,x,y,z,w,h,l,hex)=>d.box(parent,[x,y,z],[w,h,l],hex);
  function label(parent,x,z,w,h,text='',y=-.33){
    const item=d.inscription(parent,[x,y,z],w,h,{text,font:'740 75px Arial',ink:'#392b20'});
    labels.push(item);return item;
  }
  function edge(points,hex,dashed=false){
    const line=d.segmented(root,points,hex,dashed);edges.push(line);return line;
  }
  box(root,0,-.62,0,19.8,.22,9.65,color.graphite);
  box(root,0,-.48,0,19.58,.09,9.42,color.stone);
  box(root,0,-.40,0,19.42,.067,9.26,color.paper);
  label(root,-5.85,-4.05,7.3,.88,'CNN / Checkpoint');
  const source=label(root,4.48,-4.03,9.52,.65);
  const resume=box(root,-6.9,.19,-.06,3.25,1.05,2.3,color.weight);
  label(root,-6.91,-.06,3,.61,'RESUME',.73).setText('RESUME','#fff9eb');
  const boundary=label(root,-6.91,1.57,4.32,.61);
  const frozen=box(root,-6.9,.15,3.13,3.25,.96,.87,color.graphite);
  label(root,-6.91,3.13,3,.54,'INFERENCE',.65).setText('INFERENCE','#fff9eb');
  const load=edge([[-5.2,-.21,-.06],[-4.75,-.21,-.06],[-4.75,-.21,2.05],[-4.12,-.21,2.05]],color.weight,true);
  const direct=edge([[-5.2,-.21,-.06],[-4.75,-.21,-.06],[-4.75,-.21,-2.05],[-4.12,-.21,-2.05]],color.data);
  const inference=edge([[-6.9,-.21,1.11],[-6.9,-.21,2.67]],color.graphite,true);
  const upperLane=label(root,2.36,-1,12.43,.51);
  const lowerLane=label(root,2.36,3.19,12.43,.53);
  const status=label(root,2.4,4.08,13.91,.62);
  const inspected=label(detail,2.32,0,12.53,.56,'',.07);
  for(const z of [-2.05,2.05])box(overview,2.28,-.01,z,12.49,.53,1.6,z<0?color.dataPale:color.weightPale);
  const fields=shortNames.map((_,i)=>{
    const x=-3.64+i*1.15;
    return [-2.05,2.05].map((z,j)=>{
      const block=box(detail,x,.16,z,1.02,.78,1.57,j?color.weight:color.data);
      block.userData.selection=i;
      const text=label(detail,x,z,.98,.48,'',.56);
      return {block,text};
    });
  });
  const projection=new THREE.Group();
  detail.add(projection);
  const packages=[
    {title:'θ · Ağırlık',hex:color.weight},
    {title:'BN · Eval tamponu',hex:color.data},
    {title:'Karar politikası',hex:color.result},
  ].map(({title,hex},i)=>{
    const x=-2.87+i*4.7;
    box(projection,x,.21,.36,3.83,1.05,2.29,hex);
    const heading=label(projection,x,.36,3.62,.58,'',.75);
    heading.setText(title,'#fff9ed');
    const value=label(projection,x,1.91,4.4,.53);
    return value;
  });
  let near=false,targets=[];
  function paint(frame){
    const {snapshot,config,result,selection,error}=frame;
    const isResume=config.experiment==='resume';
    const phase=snapshot.type,index=snapshot.index;
    const advanced=isResume&&index>=5&&!error;
    resume.material=d.solid(isResume&&index?color.weight:color.rail);
    frozen.material=d.solid(!isResume&&index?color.result:color.graphite);
    load.visible=isResume&&index>=3;direct.visible=isResume&&index>=1;
    inference.visible=!isResume&&index>=1;
    projection.visible=!isResume&&index>=1&&!error;
    if(projection.visible){
      const model=result.bundle.payload;
      packages[0].setText(model.theta.version);
      packages[1].setText(checkpointValue('bn_running',model.bn));
      packages[2].setText('T '+val(model.policy.temperature)+' · τ '+(model.policy.rejectThreshold??'yok'));
    }
    upperLane.setText(isResume?'Kesintisiz · epoch 4':'');
    lowerLane.setText(isResume?'Geri yükleme · L060 → O15 → O17':'Sınıf sırası · 0 / 1 / 2');
    source.setText(isResume?'S14 · Analitik / O26':'S14 · Çıkarım şeması');
    boundary.setText(isResume?'Epoch 3 · step 66':'θ + BN · sabit politika');
    status.setText(error??(isResume?(advanced?(index>=6?(result.match?'Alanlar eşleşti':'Alan farkı var')+' · ':'')+'Epoch 4 · step 67':
      index>=3?'E14 · SHA-256 ve sözleşme doğrulandı':'Epoch sınırı · θ / BN / optimizer / RNG'):
      frame.best?'L058 · O19 seçimi '+frame.best.snapshot.version+' · Test kilitli':'Test kilitli · SHA-256'));
    targets=[];
    fields.forEach((row,i)=>row.forEach(({block,text},j)=>{
      block.visible=advanced;
      text.setText(advanced?shortNames[i]:'','#fff8eb');
      if(!advanced)return;
      block.material=d.solid(i===(selection??0)?0x96652a:index>=6&&!result.fields[i].equal?0x9c2b24:j?color.weight:color.data);
      targets.push(block);
    }));
    const field=advanced&&result.fields[selection??0]?.name;
    inspected.setText(field?names[field]+' · '+checkpointValue(field,result.uninterrupted[field])+
      (result.fields[selection??0].equal?' = ': ' ≠ ')+checkpointValue(field,result.continued[field]):'');
  }
  function detailAt(on){near=on;detail.visible=on;overview.visible=!on;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){ labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      edges.forEach(line=>{line.geometry.dispose();line.material.dispose();});root.removeFromParent(); }};
}
