import * as THREE from 'three';
import { flowCorridors, stationCenters, stationCorridors, stationScale, campusRoutes, routePoints } from './station-layout.js';
import { buildActiveTransport } from './transport.js';
import { color, DETAIL_TARGET, OVERVIEW_TARGET } from './design.js';
import { INTAKE_TARGET } from './intake-view.js';
import { SPLIT_TARGET } from './split-view.js';
import { RGB_EYE, RGB_TARGET } from './rgb-view.js';
import { NEURON_EYE, NEURON_TARGET, NEURON_POSES } from './neuron-view.js';
import { POOL_EYE, POOL_TARGET, POOL_POSES } from './pooling-view.js';
import { BN_EYE, BN_TARGET } from './bn-view.js';
import { BACKBONE_EYE, BACKBONE_TARGET } from './backbone-view.js';
import { LOSS_EYE, LOSS_TARGET } from './loss-view.js';
import { BACKWARD_EYE, BACKWARD_TARGET } from './backward-view.js';
import { OPTIMIZER_EYE, OPTIMIZER_TARGET } from './optimizer-view.js';
import { TRAINING_EYE, TRAINING_TARGET } from './training-view.js';
import { IMBALANCE_EYE, IMBALANCE_TARGET } from './imbalance-view.js';
import { METRIC_EYE, METRIC_TARGET } from './metric-view.js';
import { TRANSFER_EYE,TRANSFER_TARGET } from './transfer-view.js';
import { LIVE_EYE,LIVE_TARGET } from './live-view.js';
import { ERROR_EYE,ERROR_TARGET } from './error-view.js';
import { INFERENCE_EYE,INFERENCE_TARGET } from './inference-view.js';
import { CALIBRATION_EYE,CALIBRATION_TARGET } from './calibration-view.js';
import { CHECKPOINT_EYE,CHECKPOINT_TARGET } from './checkpoint-view.js';
import { VALIDATION_EYE, VALIDATION_TARGET } from './validation-view.js';

const overviewEye = [7, 249, 239];
const opticalStations=new Set(['rgb','backbone','loss']);
const original = {
  intake:['Veri kökeni', INTAKE_TARGET, [-52.8,29.5,30.5], 49],
  split:['Gruplu bölme', SPLIT_TARGET, [-28.7,28.5,49.3], 46],
  rgb:['RGB ve tensör', RGB_TARGET, RGB_EYE, 45],
  convolution:['Konvolüsyon', DETAIL_TARGET, [1.3,37,37], 68],
  bn:['BatchNorm', BN_TARGET, BN_EYE, 48],
  neuron:['Aktivasyon', NEURON_TARGET, NEURON_EYE, 61],
  pooling:['Pooling', POOL_TARGET, POOL_EYE, 57],
  backbone:['CNN topolojisi', BACKBONE_TARGET, BACKBONE_EYE, 51],
  loss:['Karar ve kayıp', LOSS_TARGET, LOSS_EYE, 46],
  backward:['Geri yayılım', BACKWARD_TARGET, BACKWARD_EYE, 46],
  optimizer:['Optimizer', OPTIMIZER_TARGET, OPTIMIZER_EYE, 44],
  training:['Mini-batch', TRAINING_TARGET, TRAINING_EYE, 46],
  imbalance:['Sınıf dengesi', IMBALANCE_TARGET, IMBALANCE_EYE, 46],
  metrics:['Metrikler', METRIC_TARGET, METRIC_EYE, 46],
  validation:['Doğrulama', VALIDATION_TARGET, VALIDATION_EYE, 46],
  checkpoint:['Checkpoint', CHECKPOINT_TARGET, CHECKPOINT_EYE, 43],
  calibration:['Kalibrasyon', CALIBRATION_TARGET, CALIBRATION_EYE, 43],
  inference:['Kilitli test', INFERENCE_TARGET, INFERENCE_EYE, 43],
  errors:['Hata dilimleri', ERROR_TARGET, ERROR_EYE, 45],
  live:['Canlı CNN', LIVE_TARGET, LIVE_EYE, 45],
  transfer:['ResNet18', TRANSFER_TARGET, TRANSFER_EYE, 45],
};

function stationOffset(mode){
  const [,from]=original[mode];
  const [x,z]=stationCenters[mode];
  return [x-from[0]*stationScale,stationCorridors[mode].height,z-from[2]*stationScale];
}
function placed(mode,point){
  const offset=stationOffset(mode);
  return point.map((value,index)=>value*stationScale+offset[index]);
}
const stations=Object.fromEntries(Object.keys(original).map(mode=>{
  const [title,target,eye,radius]=original[mode];
  return [mode,[title,placed(mode,target),placed(mode,eye),radius*stationScale]];
}));
export function placeStation(object,mode){
  object.position.set(...stationOffset(mode));
  object.scale.setScalar(stationScale);
  return object;
}
export function stationGroup(scene,mode){
  const group=placeStation(new THREE.Group(),mode);
  scene.add(group);
  return group;
}

export function buildOverviewLabels(scene){
  const group=new THREE.Group();
  group.name='Bölüm işaretleri';
  scene.add(group);
  const transport=buildActiveTransport(scene);
  function highlight(edge,animate=false){
    if(!edge||edge.from===edge.to){transport.hide();return;}
    const route=campusRoutes.find(item=>item.id===edge.id&&item.from===edge.from&&item.to===edge.to);
    const points=routePoints(route??edge);
    const tone=route?.tone??(edge.id>='L058'?'result':edge.id>='L039'?'weight':edge.id<='L016'?'data':'inference');
    transport.show(points,color[tone],animate,edge.payload);
  }
  const targets=[];
  function badge(title,[x,y,z],width,{tone='#242326',ink='#f6f3f6',outline='#a5a2a9',height=4.15}={}){
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=88;
    const context=canvas.getContext('2d');
    const sheen=context.createLinearGradient(0,0,0,88);
    sheen.addColorStop(0,tone);
    sheen.addColorStop(1,'#131215');
    context.fillStyle=sheen;
    context.fillRect(0,0,512,88);
    context.strokeStyle=outline;context.lineWidth=5;
    context.strokeRect(2.5,2.5,507,83);
    context.fillStyle=outline;
    context.fillRect(8,12,5,64);
    context.fillStyle=ink;
    context.font='bold 58px system-ui';
    context.textAlign='center';context.textBaseline='middle';
    context.fillText(title,256,45,470);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,depthTest:false,toneMapped:false,fog:false}));
    sprite.position.set(x,y,z);
    sprite.scale.set(width,height,1);
    sprite.renderOrder=5;
    group.add(sprite);
    return sprite;
  }
  for(const row of flowCorridors){
    const [first]=row.modes;
    const [x]=stationCenters[first];
    badge(row.name,[x+17,row.height+3.1,row.z],46,{
      tone:'#353237',outline:'#'+color[row.tone].toString(16).padStart(6,'0'),height:4.9,
    });
  }
  for(const [mode,[title,[x,,z]]] of Object.entries(stations)){
    const corridor=stationCorridors[mode];
    const sprite=badge(title,[x,corridor.height+5.85,z],23.2,{
      outline:'#'+color[corridor.tone].toString(16).padStart(6,'0'),
    });
    sprite.userData.station=mode;
    targets.push(sprite);
  }
  return {
    show(value){group.visible=value;},
    link:highlight,
    transfer:edge=>highlight(edge,true),
    animate:transport.update,
    targets:()=>group.visible?targets:[],
    dispose(){
      for(const label of group.children){
        label.material.map.dispose();
        label.material.dispose();
      }
      group.removeFromParent();
      transport.dispose();
    },
  };
}
const motionKeys = {
  KeyW:'forward',KeyS:'back',KeyA:'left',KeyD:'right',KeyQ:'down',KeyE:'up',
  ArrowLeft:'turnLeft',ArrowRight:'turnRight',ArrowUp:'lookUp',ArrowDown:'lookDown',
};
const zoomKeys={Equal:-1,Minus:1,NumpadAdd:-1,NumpadSubtract:1};
const minDistance=1.8;
const maxPitch=Math.PI/2-.08;
const orbitThreshold=4;

function blocksCameraKey(target,code){
  if(!(target instanceof Element))return false;
  if(target.closest('input,select,textarea,[contenteditable]:not([contenteditable="false"])'))return true;
  return code.startsWith('Arrow')&&Boolean(target.closest('[role="combobox"],[role="listbox"],[role="slider"],[role="tablist"],[role="menu"],summary'));
}

export function bindNavigation(canvas, camera, session, signal) {
  const goal = new THREE.Vector3();
  const goalRotation = new THREE.Quaternion();
  const look = new THREE.Euler(0,0,0,'YXZ');
  const matrix = new THREE.Matrix4();
  const up = new THREE.Vector3(0,1,0);
  const pivot = new THREE.Vector3();
  const details=Object.entries(stations).map(([id,[,target,,radius]])=>({
    id,target:new THREE.Vector3(...target),radiusSquared:radius**2,
  }));
  let visibleStation;
  const direction = new THREE.Vector3();
  const sideways = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const previousPosition = new THREE.Vector3();
  const cameraBack = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const keys = new Set();
  const pointers = new Map();
  let samples = [];
  let previousFrame = 0;
  let requestedPose = 'overview';
  let transition = false;

  function pose(mode, immediate = false) {
    requestedPose = mode;
    samples = [];
    previousFrame = 0;
    canvas.dataset.frameProfile = '';
    const id=session.mode();
    const [,target,eye,radius]=stations[id];
    const special=id==='neuron'?NEURON_POSES[session.neuronExperiment()]:
      id==='pooling'?POOL_POSES[session.poolingExperiment()]:null;
    const [position,center]=mode==='detail'?(special?special.map(point=>placed(id,point)):[eye,target]):[overviewEye,OVERVIEW_TARGET];
    goal.set(...position);
    pivot.set(...center);
    if(mode==='overview')goal.sub(pivot).multiplyScalar(THREE.MathUtils.clamp(1.40/camera.aspect,1,2)).add(pivot);
    else if(camera.aspect<1.12){
      const scale=Math.min(1.12/camera.aspect,.96*radius/goal.distanceTo(pivot));
      if(scale>1)goal.sub(pivot).multiplyScalar(scale).add(pivot);
      if(opticalStations.has(id)){
        const panelSpace=.14*THREE.MathUtils.clamp((1.12-camera.aspect)/.24,0,1);
        const offset=2*goal.distanceTo(pivot)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*panelSpace;
        goal.y-=offset;
        pivot.y-=offset;
      }
    }
    aim();
    transition=!immediate;
    if(immediate)syncCamera();
  }

  function aim() {
    matrix.lookAt(goal,pivot,up);
    goalRotation.setFromRotationMatrix(matrix);
    look.setFromQuaternion(goalRotation);
  }

  function syncCamera(){
    camera.position.copy(goal);
    camera.quaternion.copy(goalRotation);
    camera.updateMatrixWorld();
  }

  function beginManual(){
    if(!transition)return;
    const distance=Math.max(minDistance,camera.position.distanceTo(pivot));
    transition=false;
    goal.copy(camera.position);
    goalRotation.copy(camera.quaternion);
    look.setFromQuaternion(goalRotation);
    pivot.copy(goal).addScaledVector(cameraBack.set(0,0,1).applyQuaternion(goalRotation),-distance);
  }

  function clampPosition() {
    goal.x = THREE.MathUtils.clamp(goal.x,-194,181);
    goal.y = THREE.MathUtils.clamp(goal.y,.65,545);
    goal.z = THREE.MathUtils.clamp(goal.z,-195,495);
  }

  function translate(delta){
    previousPosition.copy(goal);
    goal.add(delta);
    clampPosition();
    pivot.add(delta.subVectors(goal,previousPosition));
  }

  function rotate(yaw,pitch,orbit){
    const radius=goal.distanceTo(pivot);
    look.y+=yaw;
    look.x=THREE.MathUtils.clamp(look.x+pitch,-maxPitch,maxPitch);
    goalRotation.setFromEuler(look);
    cameraBack.set(0,0,1).applyQuaternion(goalRotation);
    if(orbit){
      goal.copy(pivot).addScaledVector(cameraBack,radius);
      clampPosition();
      aim();
    }else{
      pivot.copy(goal).addScaledVector(cameraBack,-radius);
    }
  }

  function pan(dx,dy){
    const units=2*goal.distanceTo(pivot)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/canvas.clientHeight;
    translate(offset.set(-dx*units,dy*units,0).applyQuaternion(goalRotation));
  }

  function zoom(amount){
    const radius=goal.distanceTo(pivot);
    const next=THREE.MathUtils.clamp(radius*Math.exp(amount),minDistance,580);
    goal.copy(pivot).addScaledVector(cameraBack.set(0,0,1).applyQuaternion(goalRotation),next);
    clampPosition();
    aim();
  }

  function move(active,dt,fast=false){
    const axis=(positive,negative)=>Number(active.has(positive))-Number(active.has(negative));
    const yaw=axis('turnLeft','turnRight');
    const pitch=axis('lookUp','lookDown');
    const strafe=axis('right','left');
    const forward=axis('forward','back');
    const lift=axis('up','down');
    if(!(yaw||pitch||strafe||forward||lift))return;
    beginManual();
    if(yaw||pitch)rotate(yaw*1.55*dt,pitch*1.35*dt,false);
    if(strafe||forward||lift){
      direction.set(-Math.sin(look.y),0,-Math.cos(look.y));
      sideways.set(Math.cos(look.y),0,-Math.sin(look.y));
      const speed=THREE.MathUtils.clamp(goal.distanceTo(pivot)*.94,10,125)*(fast?2:1);
      offset.copy(direction).multiplyScalar(forward).addScaledVector(sideways,strafe);
      offset.y=lift;
      translate(offset.normalize().multiplyScalar(speed*dt));
    }
    syncCamera();
  }

  function nudge(action){
    if(action==='zoomIn'||action==='zoomOut'){
      beginManual();
      zoom(action==='zoomIn'?-.16:.16);
      syncCamera();
    }else{
      move(new Set([action]),.13);
    }
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height);
    raycaster.setFromCamera(pointer,camera);
    const candidates = session.targets();
    const hit = raycaster.intersectObjects(candidates,false)[0];
    if (!hit) return;
    const station=hit.object.userData.station;
    if(station){
      session.switchMode(station);
      session.link(null);
      pose('detail');
    }else{
      session.pickHit(hit);
      if(!transition){
        cameraBack.set(0,0,1).applyQuaternion(goalRotation);
        const depth=Math.max(minDistance,offset.subVectors(goal,hit.point).dot(cameraBack));
        pivot.copy(goal).addScaledVector(cameraBack,-depth);
      }
    }
  }

  function listen(target, name, callback, opts = {}) {
    target.addEventListener(name, callback, { ...opts, signal });
  }

  camera.near = 0.15;
  camera.far = 1000;
  camera.fov = 39;
  camera.updateProjectionMatrix();
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label','SimLearn 3B çalışma alanı');
  canvas.style.touchAction = 'none';
  canvas.style.cursor = 'grab';
  const deepLink=new URLSearchParams(globalThis.location?.search).has('mode');
  pose(deepLink?'detail':'overview',true);

  listen(canvas,'pointerdown',(event) => {
    if(![0,1,2].includes(event.button)||pointers.size>=2)return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    const mode=event.button!==0||event.shiftKey?'pan':event.altKey?'look':'orbit';
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,
      mode,primary:event.button===0&&!event.shiftKey&&!event.altKey,moved:false});
    if(pointers.size===2)for(const pointer of pointers.values())pointer.moved=true;
  });
  listen(canvas,'pointermove',(event) => {
    const current=pointers.get(event.pointerId);
    if(!current)return;
    const x=event.clientX,y=event.clientY;
    if(!current.moved&&Math.hypot(x-current.startX,y-current.startY)<orbitThreshold)return;
    const dx=x-current.x,dy=y-current.y;
    beginManual();
    current.moved=true;
    if(pointers.size===2){
      const other=[...pointers.values()].find(value=>value!==current);
      const before=Math.hypot(current.x-other.x,current.y-other.y);
      const after=Math.hypot(x-other.x,y-other.y);
      pan(dx/2,dy/2);
      if(before>4&&after>4)zoom(Math.log(before/after));
    }else if(current.mode==='pan'){
      pan(dx,dy);
    }else{
      const radians=Math.PI/canvas.clientHeight;
      rotate(-dx*radians,-dy*radians,current.mode==='orbit');
    }
    current.x=x;
    current.y=y;
    canvas.style.cursor='grabbing';
    syncCamera();
  });
  function endPointer(event){
    pointers.delete(event.pointerId);
    if(!pointers.size)canvas.style.cursor='grab';
  }
  listen(canvas,'pointerup',(event)=>{
    const current=pointers.get(event.pointerId);
    if(current?.primary&&!current.moved&&Math.hypot(event.clientX-current.startX,event.clientY-current.startY)<orbitThreshold)pick(event);
    endPointer(event);
  });
  listen(canvas,'pointercancel',endPointer);
  listen(canvas,'lostpointercapture',endPointer);
  listen(canvas,'contextmenu',(event)=>event.preventDefault());
  listen(canvas,'wheel',(event)=>{
    if(event.ctrlKey||event.metaKey)return;
    event.preventDefault();
    beginManual();
    const units=event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1;
    zoom(THREE.MathUtils.clamp(event.deltaY*units*.0018,-.58,.58));
    syncCamera();
  },{passive:false});

  function reset(){
    keys.clear();
    pose('overview');
  }

  const commands={KeyG:()=>pose('overview'),KeyF:()=>pose('detail'),Home:reset,KeyN:session.step};
  listen(window,'keydown',(event)=>{
    const {code}=event;
    if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||blocksCameraKey(event.target,code))return;
    if(code==='ShiftLeft'||code==='ShiftRight'){
      keys.add(code);
      return;
    }
    if(Object.hasOwn(motionKeys,code)){
      event.preventDefault();
      if(!keys.has(code))move(new Set([motionKeys[code]]),.067,event.shiftKey);
      keys.add(code);
    }else if(Object.hasOwn(zoomKeys,code)){
      event.preventDefault();
      nudge(zoomKeys[code]<0?'zoomIn':'zoomOut');
    }else if(!event.repeat&&Object.hasOwn(commands,code)){
      event.preventDefault();
      commands[code]();
    }
  });
  listen(window,'keyup',(event)=>keys.delete(event.code));
  listen(window,'blur',()=>{
    keys.clear();
    for(const id of pointers.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    pointers.clear();
    canvas.style.cursor='grab';
  });
  listen(window,'focusin',(event)=>{
    if(blocksCameraKey(event.target,'ArrowLeft'))keys.clear();
  });

  function update(dt) {
    session.animateFlow(dt);
    const now = performance.now();
    const frameMs=previousFrame?now-previousFrame:0;
    if(frameMs&&document.visibilityState==='visible')samples.push(frameMs);
    previousFrame = now;
    if (samples.length >= 120) {
      const ordered = samples.sort((a,b)=>a-b);
      const mean = ordered.reduce((sum,value)=>sum+value,0)/ordered.length;
      canvas.dataset.frameProfile = JSON.stringify({
        view:requestedPose, width:canvas.clientWidth,height:canvas.clientHeight, frames:ordered.length,
        meanMs:Number(mean.toFixed(2)), p95Ms:Number(ordered[Math.ceil(.95*ordered.length)-1].toFixed(2)),
        fps:Number((1000/mean).toFixed(1)),
      });
      samples = [];
    }
    const wallDt=Math.min(frameMs/1000||dt,.18);
    if(keys.size){
      const active=new Set([...keys].map(code=>motionKeys[code]));
      move(active,wallDt,keys.has('ShiftLeft')||keys.has('ShiftRight'));
    }
    if(transition){
      const easing=1-Math.exp(-14*wallDt);
      camera.position.lerp(goal,easing);
      camera.quaternion.slerp(goalRotation,easing);
      if(camera.position.distanceToSquared(goal)<.0025&&camera.quaternion.angleTo(goalRotation)<.002){
        transition=false;
        syncCamera();
      }
    }
    const mode=session.mode();
    const active=details.find(station=>station.id===mode);
    let visible=camera.position.distanceToSquared(active.target)<active.radiusSquared?mode:null;
    if(requestedPose==='overview'){
      let best=Infinity;
      for(const station of details){
        const distance=camera.position.distanceToSquared(station.target);
        if(distance<station.radiusSquared*.45&&distance<best){
          visible=station.id;
          best=distance;
        }
      }
    }
    if(visible!==visibleStation){
      visibleStation=visible;
      canvas.dataset.view=visible?'detail':'overview';
      canvas.dataset.detailStation=visible??'';
      session.visibility(visible);
    }
  }

  return {
    update,nudge,overview:()=>pose('overview'),reset,
    focus(){session.link(null);pose('detail');},
    followFlow(edge){session.transferFlow(edge);pose('detail');},
    showLink(edge){session.link(edge);pose('overview');},
    clearLink(){session.link(null);},
  };
}
