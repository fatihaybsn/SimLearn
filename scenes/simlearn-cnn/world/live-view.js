import * as THREE from 'three';
import { color,valueText as val } from './design.js';

export const LIVE_TARGET=[-56.3,.62,24.6];
export const LIVE_EYE=[-56.3,22.5,41.9];
const olive=0x626e43,plum=0x6c4f8b,amber=0xae7133;

export function buildLiveView(scene,d){
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='S09 · PyTorch CPU';
  root.position.set(LIVE_TARGET[0],0,LIVE_TARGET[2]);
  root.add(overview,detail);scene.add(root);
  const labels=[],lines=[];
  const box=(g,x,y,z,w,h,l,hex)=>d.box(g,[x,y,z],[w,h,l],hex);
  function label(g,x,z,w,h,text='',y=-.33){
    const item=d.inscription(g,[x,y,z],w,h,{text,font:'740 76px Arial',ink:'#382b22'});
    labels.push(item);return item;
  }
  box(root,0,-.62,0,21.46,.22,10.61,color.graphite);
  box(root,0,-.48,0,21.25,.09,10.34,color.stone);
  box(root,0,-.40,0,21.09,.067,10.21,color.paper);
  label(root,-5.28,-4.5,10.21,.92,'CNN / Canlı eğitim');
  const scope=label(root,5.15,-4.5,9.60,.66);
  const status=label(root,0,4.55,20.28,.56);
  const train=label(detail,-4.94,2.55,9.82,.60);
  const layerText=label(detail,-4.92,1.56,10.04,.64);
  const operand=label(detail,5.22,1.56,8.85,.64);
  const change=label(detail,5.22,2.57,8.9,.61);
  const substrate=label(detail,0,3.53,19.99,.54);
  const layers=Array.from({length:4},(_,i)=>{
    const x=-8.27+i*3.33;
    const mesh=box(detail,x,.33,-1.85,2.77,1.37,2.51,olive);
    mesh.userData.selection=i;
    if(i<3)box(overview,x,.2,-1.85,2.77,1.11,2.51,olive);
    const name=label(detail,x,-1.85,2.67,.63,'',1.03);
    if(i<3)lines.push(d.segmented(root,[[x+1.38,-.22,-1.85],[x+1.9,-.22,-1.85]],plum,true));
    return {mesh,name};
  });
  const channels=Array.from({length:3},(_,i)=>{
    const x=1.84+i*3.27;
    return Array.from({length:9},(_,j)=>{
      const l=x+(j%3-1)*.63,z=-1.78+(Math.floor(j/3)-1)*.63;
      const mesh=box(detail,l,.10,z,.58,.52,.58,plum);
      const value=label(detail,l,z,.55,.47,'',.369);
      return {mesh,value};
    });
  });
  box(overview,5.11,.17,-.97,8.1,1.08,3.35,color.weightPale);
  let near=false,targets=[];
  function paint(frame){
    const {snapshot,config,report,error,prepared,busy,progress}=frame;
    const data=snapshot.data,trace=data?.trace,chosen=frame.selection??0,conv=trace?.layers?.[chosen];
    const transfer=config.model==='transfer';
    scope.setText((transfer?'S11 · ResNet18 / Faz '+(data?.transferPhase??1):'S09 · Scratch CNN')+
      (config.source==='analytic'?' · Analitik QA':' · Yerel veri'));
    status.setText(error?'Q01 · '+error:busy?'PyTorch CPU · işlem bekleniyor':prepared?'O29 · Aday hazır · Sonraki adımda commit':
      report?'E09 · Accuracy '+val(report.metrics.accuracy)+' · 0 test güncellemesi':
      data?'Epoch '+data.epoch+' · Step '+data.globalStep+' · '+(data.testLock?'Test kilitli':'Test erişimi açık'):'O31 · Görüntü ve split bekliyor');
    train.setText(conv?'NCHW '+trace.shape.join('×')+' · CE '+val(trace.loss):trace?.valCE!=null?
      'O30 · Val CE '+val(trace.valCE)+' · Macro F1 '+val(trace.macroF1):data?
      'Train '+data.splitCounts.train+' · Val '+data.splitCounts.val+' · Test '+data.splitCounts.test:'');
    layerText.setText(conv?'z '+val(conv.z)+' · BN '+val(conv.normalized)+' · μ '+val(conv.runningMean)+' · σ² '+val(conv.runningVariance):
      data?.best?'O19 · En iyi epoch '+data.best.epoch:'');
    operand.setText(conv?'O16 · ∂L/∂W '+val(trace.gradient):'');
    change.setText(conv?'AdamW · θ '+trace.weight.map(val).join(' → '):'');
    substrate.setText(report?'Digest eşit · Eval / no-grad':data?.fingerprint?data.fingerprint.slice(0,30)+'…':trace?.frame?
      trace.frame.sample_id+' · O31 / O05 / O27 → O28':'');
    targets=[];
    layers.forEach(({mesh,name},i)=>{
      const layer=trace?.layers?.[i];
      mesh.visible=transfer||i<3;
      mesh.position.x=transfer?-8.2+i*2.5:-8.27+i*3.33;
      mesh.scale.x=transfer?2.23:2.77;
      name.mesh.position.x=mesh.position.x;
      name.mesh.scale.x=transfer?2.16:2.67;
      mesh.material=d.solid(layer?(i===chosen?amber:olive):color.rail);
      name.setText(!mesh.visible?'':layer?layer.layer_id+' · '+layer.shape.slice(1).join('×'):'Blok '+(i+1),'#fff9ed');
      if(layer)targets.push(mesh);
    });
    const first=trace?.layers?.[0]?.inputs?trace.layers[0]:null;
    channels.forEach((cells,i)=>cells.forEach(({mesh,value},j)=>{
      const index=i*9+j;
      mesh.visible=!!first;
      value.setText(first?val(first.inputs[index]):'','#fff8ed');
      if(first)mesh.material=d.solid(first.filter[index]<0?plum:olive);
    }));
    if(!data&&progress)substrate.setText('O31 · '+progress.loaded+'/'+progress.total+' kare');
  }
  function detailAt(on){near=on;detail.visible=on;overview.visible=!on;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      lines.forEach(({geometry,material})=>{geometry.dispose();material.dispose();});root.removeFromParent();}};
}
