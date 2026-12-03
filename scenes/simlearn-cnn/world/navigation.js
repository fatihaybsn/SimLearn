import * as THREE from 'three';
import { flowCorridors, stationCenters } from './station-layout.js';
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

const overviewEye = [8, 195, 178];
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

export function stationOffset(mode){
  const [,from]=original[mode];
  const [x,z]=stationCenters[mode];
  return [x-from[0],0,z-from[2]];
}
function placed(mode,point){
  return point.map((value,index)=>value+stationOffset(mode)[index]);
}
const stations=Object.fromEntries(Object.keys(original).map(mode=>{
  const [title,target,eye,radius]=original[mode];
  return [mode,[title,placed(mode,target),placed(mode,eye),radius]];
}));
export function stationGroup(scene,mode){
  const group=new THREE.Group();
  group.position.set(...stationOffset(mode));
  scene.add(group);
  return group;
}

export function buildOverviewLabels(scene){
  const group=new THREE.Group();
  group.name='Bölüm işaretleri';
  scene.add(group);
  const arrow=new THREE.ArrowHelper(new THREE.Vector3(1,0,0),new THREE.Vector3(),1,color.data);
  arrow.visible=false;
  const parcel=new THREE.Mesh(new THREE.BoxGeometry(1.25,.60,1.25),
    new THREE.MeshBasicMaterial({color:color.data,depthTest:false,toneMapped:false}));
  parcel.renderOrder=8;
  parcel.visible=false;
  scene.add(arrow,parcel);
  const fromPoint=new THREE.Vector3(),toPoint=new THREE.Vector3();
  let travel=null;
  function showLink(edge) {
    arrow.visible=!!edge&&edge.from!==edge.to;
    if(!arrow.visible)return;
    const [,from]=stations[edge.from], [,to]=stations[edge.to];
    fromPoint.set(from[0],4.25,from[2]);
    toPoint.set(to[0],4.25,to[2]);
    const delta=new THREE.Vector3().subVectors(toPoint,fromPoint);
    arrow.position.copy(fromPoint);
    arrow.setLength(delta.length(),2,.9);
    arrow.setDirection(delta.normalize());
    arrow.setColor(new THREE.Color(edge.id>='L058'?color.result:edge.id>='L039'?color.weight:color.data));
  }
  const targets=[];
  function badge(title,[x,y,z],width,{tone='#fff9ec',ink='#302720',outline='#9b806d',height=3.44}={}){
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=88;
    const context=canvas.getContext('2d');
    context.fillStyle=tone;
    context.fillRect(0,0,512,88);
    context.strokeStyle=outline;context.lineWidth=5;
    context.strokeRect(2.5,2.5,507,83);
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
  const corridorInk=['#7a3b25','#594277','#4c5f35','#5d5245'];
  for(const [i,row] of flowCorridors.entries()){
    badge(row.name,[-55,5,row.z],48,{tone:corridorInk[i],ink:'#fffaf0',outline:corridorInk[i],height:3.9});
  }
  for(const [mode,[title,[x,,z]]] of Object.entries(stations)){
    const sprite=badge(title,[x,5.5,z],17.4);
    sprite.userData.station=mode;
    targets.push(sprite);
  }
  return {
    show(value){group.visible=value;},
    link(edge){travel=null;parcel.visible=false;showLink(edge);},
    transfer(edge){
      showLink(edge);
      if(!arrow.visible)return;
      travel=0;
      parcel.visible=true;
      parcel.position.copy(fromPoint);
    },
    animate(dt){
      if(travel===null)return;
      travel=Math.min(1,travel+dt/1.1);
      parcel.position.lerpVectors(fromPoint,toPoint,travel);
      parcel.position.y+=Math.sin(travel*Math.PI)*4;
      if(travel===1){
        parcel.visible=false;
        arrow.visible=false;
        travel=null;
      }
    },
    targets:()=>group.visible?targets:[],
    dispose(){
      for(const label of group.children){
        label.material.map.dispose();
        label.material.dispose();
      }
      group.removeFromParent();
      arrow.removeFromParent();
      arrow.dispose();
      parcel.geometry.dispose();parcel.material.dispose();parcel.removeFromParent();
    },
  };
}
const movement = new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']);
const focusField = (target) => target instanceof HTMLElement
  && (target.matches('input,select,textarea,button') || target.isContentEditable);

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
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const keys = new Set();
  const pointers = new Map();
  let gesture;
  let samples = [];
  let previousFrame = 0;
  let requestedPose = 'overview';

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
    if(mode==='overview')goal.sub(pivot).multiplyScalar(THREE.MathUtils.clamp(1.49/camera.aspect,1,2)).add(pivot);
    else if(camera.aspect<1.12){
      const scale=Math.min(1.12/camera.aspect,.96*radius/goal.distanceTo(pivot));
      if(scale>1)goal.sub(pivot).multiplyScalar(scale).add(pivot);
    }
    aim();
    if (immediate) {
      camera.position.copy(goal);
      camera.quaternion.copy(goalRotation);
    }
  }

  function aim() {
    matrix.lookAt(goal,pivot,up);
    goalRotation.setFromRotationMatrix(matrix);
    look.setFromQuaternion(goalRotation);
  }

  function rotate(dx,dy,orbit) {
    const radius = goal.distanceTo(pivot);
    look.y -= dx * 0.004;
    look.x = THREE.MathUtils.clamp(look.x-dy*0.004,-1.53,1.53);
    goalRotation.setFromEuler(look);
    if (orbit) goal.copy(pivot).add(direction.set(0,0,radius).applyQuaternion(goalRotation));
  }

  function zoom(delta) {
    const gap = goal.distanceTo(pivot);
    goal.add(direction.set(0,0,Math.max(-25,Math.min(25,delta*gap*0.0018))).applyQuaternion(goalRotation));
    clampPosition();
  }

  function clampPosition() {
    goal.x = THREE.MathUtils.clamp(goal.x,-160,160);
    goal.y = THREE.MathUtils.clamp(goal.y,0.65,410);
    goal.z = THREE.MathUtils.clamp(goal.z,-160,390);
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
      pivot.copy(hit.point);
      session.pickHit(hit);
    }
  }

  function listen(target, name, callback, opts = {}) {
    target.addEventListener(name, callback, { ...opts, signal });
  }

  camera.near = 0.15;
  camera.far = 700;
  camera.fov = 39;
  camera.updateProjectionMatrix();
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label','SimLearn 3B çalışma alanı');
  canvas.style.touchAction = 'none';
  const deepLink=new URLSearchParams(globalThis.location?.search).has('mode');
  pose(deepLink?'detail':'overview',true);

  listen(canvas,'pointerdown',(event) => {
    if (event.button !== 0 && event.button !== 2) return;
    canvas.focus({ preventScroll:true });
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x:event.clientX, y:event.clientY });
    gesture = { moved:pointers.size > 1, orbit:event.button === 2 || event.altKey, primary:event.button === 0 };
  });
  listen(canvas,'pointermove',(event) => {
    const previous = pointers.get(event.pointerId);
    if (!previous || !gesture) return;
    const dx = event.clientX-previous.x;
    const dy = event.clientY-previous.y;
    pointers.set(event.pointerId, { x:event.clientX, y:event.clientY });
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
      const before = Math.hypot(previous.x-other.x,previous.y-other.y);
      const after = Math.hypot(event.clientX-other.x,event.clientY-other.y);
      zoom((before-after)*4);
      gesture.moved = true;
      return;
    }
    if (!gesture.moved && Math.hypot(dx,dy) < 2) return;
    gesture.moved = true;
    rotate(dx,dy,gesture.orbit);
  });
  listen(canvas,'pointerup',(event) => {
    if (pointers.size === 1 && gesture?.primary && !gesture.moved) pick(event);
    pointers.delete(event.pointerId);
    if (!pointers.size) gesture = undefined;
  });
  for (const type of ['pointercancel','lostpointercapture']) listen(canvas,type,(event) => {
    pointers.delete(event.pointerId);
    gesture = undefined;
  });
  listen(canvas,'contextmenu',(event) => event.preventDefault());
  listen(canvas,'wheel',(event) => {
    event.preventDefault();
    zoom(event.deltaY);
  }, { passive:false });

  function reset() {
    keys.clear();
    pose('overview');
  }

  listen(window,'keydown',(event) => {
    if (event.ctrlKey || event.metaKey || focusField(event.target)) return;
    const actions = { KeyG:()=>pose('overview'), KeyF:()=>pose('detail'), Home:reset, KeyN:session.step };
    if (movement.has(event.code)) {
      keys.add(event.code);
      event.preventDefault();
    } else if (!event.repeat && actions[event.code]) {
      actions[event.code]();
      event.preventDefault();
    }
  });
  listen(window,'keyup',(event) => keys.delete(event.code));
  listen(window,'blur',() => keys.clear());
  listen(window,'focusin',(event) => { if (focusField(event.target)) keys.clear(); });

  function update(dt) {
    session.animateFlow(dt);
    const now = performance.now();
    if (previousFrame && document.visibilityState === 'visible') samples.push(now-previousFrame);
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
    const angle = 1.1 * dt;
    const turnX=Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));
    const turnY=Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'));
    if(turnX||turnY)rotate(turnX*angle*210,turnY*angle*210,false);
    direction.set(Number(keys.has('KeyD'))-Number(keys.has('KeyA')),0,Number(keys.has('KeyS'))-Number(keys.has('KeyW')));
    if (direction.lengthSq() > 0) goal.addScaledVector(direction.normalize().applyQuaternion(goalRotation), 24*dt);
    goal.y += (Number(keys.has('KeyE'))-Number(keys.has('KeyQ')))*24*dt;
    clampPosition();
    const easing = 1-Math.exp(-7*dt);
    camera.position.lerp(goal,easing);
    camera.quaternion.slerp(goalRotation,easing);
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
    update,overview:()=>pose('overview'),reset,
    focus(){session.link(null);pose('detail');},
    followFlow(edge){session.transferFlow(edge);pose('detail');},
    showLink(edge){session.link(edge);pose('overview');},
    clearLink(){session.link(null);},
  };
}
