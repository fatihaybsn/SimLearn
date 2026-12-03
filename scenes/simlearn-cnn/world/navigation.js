import * as THREE from 'three';
import { DETAIL_TARGET, OVERVIEW_TARGET } from './design.js';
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

const overviewEye = [27, 100, 114];
const detailEye = [1.3, 37, 37];
const intakeEye = [-52.8,29.5,30.5];
const splitEye = [-28.7,28.5,49.3];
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
  const stageTarget = new THREE.Vector3(...DETAIL_TARGET);
  const intakeTarget = new THREE.Vector3(...INTAKE_TARGET);
  const splitTarget = new THREE.Vector3(...SPLIT_TARGET);
  const rgbTarget = new THREE.Vector3(...RGB_TARGET);
  const neuronTarget = new THREE.Vector3(...NEURON_TARGET);
  const poolingTarget = new THREE.Vector3(...POOL_TARGET);
  const bnTarget = new THREE.Vector3(...BN_TARGET);
  const backboneTarget = new THREE.Vector3(...BACKBONE_TARGET);
  const lossTarget = new THREE.Vector3(...LOSS_TARGET);
  const backwardTarget = new THREE.Vector3(...BACKWARD_TARGET);
  const optimizerTarget = new THREE.Vector3(...OPTIMIZER_TARGET);
  const trainingTarget = new THREE.Vector3(...TRAINING_TARGET);
  const imbalanceTarget = new THREE.Vector3(...IMBALANCE_TARGET);
  const metricTarget = new THREE.Vector3(...METRIC_TARGET);
  const transferTarget=new THREE.Vector3(...TRANSFER_TARGET);
  const liveTarget=new THREE.Vector3(...LIVE_TARGET);
  const errorTarget=new THREE.Vector3(...ERROR_TARGET);
  const inferenceTarget=new THREE.Vector3(...INFERENCE_TARGET);
  const calibrationTarget=new THREE.Vector3(...CALIBRATION_TARGET);
  const checkpointTarget=new THREE.Vector3(...CHECKPOINT_TARGET);
  const validationTarget = new THREE.Vector3(...VALIDATION_TARGET);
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
    const views={intake:[intakeEye,INTAKE_TARGET],convolution:[detailEye,DETAIL_TARGET],split:[splitEye,SPLIT_TARGET],rgb:[RGB_EYE,RGB_TARGET],
      neuron:NEURON_POSES[session.neuronExperiment()]??[NEURON_EYE,NEURON_TARGET],pooling:POOL_POSES[session.poolingExperiment()]??[POOL_EYE,POOL_TARGET],
      bn:[BN_EYE,BN_TARGET],backbone:[BACKBONE_EYE,BACKBONE_TARGET],loss:[LOSS_EYE,LOSS_TARGET],backward:[BACKWARD_EYE,BACKWARD_TARGET],
      optimizer:[OPTIMIZER_EYE,OPTIMIZER_TARGET],training:[TRAINING_EYE,TRAINING_TARGET],imbalance:[IMBALANCE_EYE,IMBALANCE_TARGET],
      metrics:[METRIC_EYE,METRIC_TARGET],validation:[VALIDATION_EYE,VALIDATION_TARGET],checkpoint:[CHECKPOINT_EYE,CHECKPOINT_TARGET],calibration:[CALIBRATION_EYE,CALIBRATION_TARGET],
      inference:[INFERENCE_EYE,INFERENCE_TARGET],errors:[ERROR_EYE,ERROR_TARGET],live:[LIVE_EYE,LIVE_TARGET],transfer:[TRANSFER_EYE,TRANSFER_TARGET]};
    const [eye,target]=mode==='detail'?views[session.mode()]:[overviewEye,OVERVIEW_TARGET];
    goal.set(...eye);
    pivot.set(...target);
    if (mode === 'overview') goal.sub(pivot).multiplyScalar(Math.max(1,1.30 / camera.aspect)).add(pivot);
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
    goal.x = THREE.MathUtils.clamp(goal.x,-115,115);
    goal.y = THREE.MathUtils.clamp(goal.y,0.65,154);
    goal.z = THREE.MathUtils.clamp(goal.z,-112,148);
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height);
    raycaster.setFromCamera(pointer,camera);
    const candidates = session.targets();
    const hit = raycaster.intersectObjects(candidates,false)[0];
    if (hit) {
      pivot.copy(hit.point);
      session.pickHit(hit);
    }
  }

  function listen(target, name, callback, opts = {}) {
    target.addEventListener(name, callback, { ...opts, signal });
  }

  camera.near = 0.15;
  camera.far = 350;
  camera.fov = 39;
  camera.updateProjectionMatrix();
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label','SimLearn 3B çalışma alanı');
  canvas.style.touchAction = 'none';
  pose(session.mode()==='convolution'?'overview':'detail',true);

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
    rotate(Number(keys.has('ArrowRight'))*angle*210-Number(keys.has('ArrowLeft'))*angle*210,
      Number(keys.has('ArrowDown'))*angle*210-Number(keys.has('ArrowUp'))*angle*210,false);
    direction.set(Number(keys.has('KeyD'))-Number(keys.has('KeyA')),0,Number(keys.has('KeyS'))-Number(keys.has('KeyW')));
    if (direction.lengthSq() > 0) goal.addScaledVector(direction.normalize().applyQuaternion(goalRotation), 24*dt);
    goal.y += (Number(keys.has('KeyE'))-Number(keys.has('KeyQ')))*24*dt;
    clampPosition();
    const easing = 1-Math.exp(-7*dt);
    camera.position.lerp(goal,easing);
    camera.quaternion.slerp(goalRotation,easing);
    const convVisible=camera.position.distanceToSquared(stageTarget)<104**2;
    const intakeVisible=camera.position.distanceToSquared(intakeTarget)<70**2;
    const splitVisible=camera.position.distanceToSquared(splitTarget)<65**2;
    const rgbVisible=camera.position.distanceToSquared(rgbTarget)<55**2;
    const neuronVisible=camera.position.distanceToSquared(neuronTarget)<61**2;
    const poolingVisible=camera.position.distanceToSquared(poolingTarget)<57**2;
    const bnVisible=camera.position.distanceToSquared(bnTarget)<48**2;
    const backboneVisible=camera.position.distanceToSquared(backboneTarget)<51**2;
    const lossVisible=camera.position.distanceToSquared(lossTarget)<46**2;
    const backwardVisible=camera.position.distanceToSquared(backwardTarget)<46**2;
    const optimizerVisible=camera.position.distanceToSquared(optimizerTarget)<44**2;
    const trainingVisible=camera.position.distanceToSquared(trainingTarget)<46**2;
    const imbalanceVisible=camera.position.distanceToSquared(imbalanceTarget)<46**2;
    const metricVisible=camera.position.distanceToSquared(metricTarget)<46**2;
    const transferVisible=camera.position.distanceToSquared(transferTarget)<45**2;
    const liveVisible=camera.position.distanceToSquared(liveTarget)<45**2;
    const errorVisible=camera.position.distanceToSquared(errorTarget)<45**2;
    const inferenceVisible=camera.position.distanceToSquared(inferenceTarget)<43**2;
    const calibrationVisible=camera.position.distanceToSquared(calibrationTarget)<43**2;
    const checkpointVisible=camera.position.distanceToSquared(checkpointTarget)<43**2;
    const validationVisible=camera.position.distanceToSquared(validationTarget)<46**2;
    const mode=session.mode();
    const visible={intake:intakeVisible,convolution:convVisible,split:splitVisible,rgb:rgbVisible,neuron:neuronVisible,pooling:poolingVisible,
      bn:bnVisible,backbone:backboneVisible,loss:lossVisible,backward:backwardVisible,optimizer:optimizerVisible,training:trainingVisible,
      imbalance:imbalanceVisible,metrics:metricVisible,validation:validationVisible,checkpoint:checkpointVisible,calibration:calibrationVisible,inference:inferenceVisible,errors:errorVisible,live:liveVisible,transfer:transferVisible}[mode];
    if (canvas.dataset.view !== (visible?'detail':'overview')) canvas.dataset.view = visible?'detail':'overview';
    // Focused tensor stations retain overview geometry at neighboring ports.
    const neighbors=!['bn','backbone','loss','backward','optimizer','training','imbalance','metrics','validation','checkpoint','calibration','inference','errors','live','transfer'].includes(mode);
    session.visibility(convVisible&&neighbors,intakeVisible&&neighbors,splitVisible&&neighbors,
      rgbVisible&&neighbors,neuronVisible&&neighbors,poolingVisible&&neighbors,
      bnVisible&&(neighbors||mode==='bn'),backboneVisible&&(neighbors||mode==='backbone'),
      lossVisible&&(neighbors||mode==='loss'),backwardVisible&&(neighbors||mode==='backward'),optimizerVisible&&(neighbors||mode==='optimizer'),
      trainingVisible&&(neighbors||mode==='training'),imbalanceVisible&&(neighbors||mode==='imbalance'),
      metricVisible&&(neighbors||mode==='metrics'),validationVisible&&(neighbors||mode==='validation'),checkpointVisible&&(neighbors||mode==='checkpoint'),
      calibrationVisible&&(neighbors||mode==='calibration'),inferenceVisible&&(neighbors||mode==='inference'),errorVisible&&(neighbors||mode==='errors'),liveVisible&&(neighbors||mode==='live'),transferVisible&&(neighbors||mode==='transfer'));
  }

  return { update, overview:()=>pose('overview'), focus:()=>pose('detail'), reset };
}
