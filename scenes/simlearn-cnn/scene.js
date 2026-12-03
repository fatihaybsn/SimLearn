import * as THREE from 'three';
import { defaults, technicalKeys } from './state/contract.js';
import { createWindowRun } from './state/window-run.js';
import { createIntakeRun } from './state/intake-run.js';
import { createSplitRun } from './state/split-run.js';
import { createRGBRun, eligible } from './state/rgb-run.js';
import { createNeuronRun } from './state/neuron-run.js';
import { createPoolingRun } from './state/pooling-run.js';
import { decodeLocalRGB } from './state/local-rgb.js';
import { RGBInputError } from './engine/rgb.js';
import { registerSession, releaseSession } from './state/session.js';
import { makeDesign } from './world/design.js';
import { buildLayout } from './world/layout.js';
import { buildCorrelationView } from './world/correlation-view.js';
import { buildIntakeView } from './world/intake-view.js';
import { buildSplitView } from './world/split-view.js';
import { buildRGBView } from './world/rgb-view.js';
import { buildNeuronView } from './world/neuron-view.js';
import { buildPoolingView } from './world/pooling-view.js';

export const scene = new THREE.Scene();
const design = makeDesign();
const { stage } = buildLayout(scene, design);
const convolution = buildCorrelationView(stage, design);
const intake = buildIntakeView(scene,design);
const convRun = createWindowRun();
const intakeRun = createIntakeRun();
const split = buildSplitView(scene,design);
const splitRun = createSplitRun(intakeRun.outputPort);
const lifetime = new AbortController();
const imageFiles=new Map();
const imageFile=(snapshot,name)=>imageFiles.get(snapshot?.split('/')[0])?.get(name)??null;
const rgb=buildRGBView(scene,design);
const rgbRun=createRGBRun(splitRun.outputPort,(split,ref)=>{
  const file=imageFile(split.source_snapshot_id,ref.rgb_source_id);
  if (!file) throw new RGBInputError(ref.sample_id+' · Kaynak kare dosyası bağlı değil.');
  return decodeLocalRGB(file,ref);
});
const neuronRun=createNeuronRun(convRun.outputPort,undefined,()=>poolRun.outputPort());
const poolRun=createPoolingRun(neuronRun.activationPort);
const neuron=buildNeuronView(scene,design);
const pooling=buildPoolingView(scene,design);
const runs={intake:intakeRun,convolution:convRun,split:splitRun,rgb:rgbRun,neuron:neuronRun,pooling:poolRun};
const worlds={intake,convolution,split,rgb,neuron,pooling};
const preferredMode=new URLSearchParams(globalThis.location?.search).get('mode');
let mode=Object.hasOwn(runs,preferredMode)?preferredMode:'convolution';
let elapsed = 0;
let rate = 1;
let convNear = false;
let frame;
let observer;
let filters = { classId:'all',field:'camera',value:'all' };
const activeRun=()=>runs[mode];
const activeWorld=()=>worlds[mode];

function filteredGroups(data) {
  if (filters.classId==='all' && filters.value==='all') return data.groups;
  return data.groups.filter((group)=>group.samples.some((sample)=>
    (filters.classId==='all' || sample.truth===Number(filters.classId))
    && (filters.value==='all' || (filters.value==='unknown' ? sample[filters.field]==null : sample[filters.field]===filters.value))));
}

function refresh({ render = true } = {}) {
  frame = activeRun().frame();
  const view={ ...frame,mode,filters };
  if (mode==='intake') {
    view.visibleGroups=filteredGroups(frame.data);
    if (render) intake.paint(frame,view.visibleGroups);
  } else if (mode==='split') {
    if (render) split.paint(frame);
  } else if (mode==='rgb') {
    if (render) rgb.paint(frame);
  } else if (mode==='neuron') {
    if (render) neuron.paint(frame);
  } else if (mode==='pooling') {
    if (render) pooling.paint(frame);
  } else if (render) {
    convolution.paint(frame);
    convolution.detail(convNear);
  }
  observer?.(view);
}

const session = {
  signal:lifetime.signal,
  observe(callback) {
    observer=callback;
    refresh({ render:false });
  },
  mode:()=>mode,
  neuronExperiment:()=>neuronRun.frame().config.experiment,
  poolingExperiment:()=>poolRun.frame().config.experiment,
  switchMode(next) {
    if (next!==mode && Object.hasOwn(runs,next)) {
      mode=next;
      elapsed=0;
      intake.enable(mode==='intake');
      if (mode!=='intake') intake.paint(intakeRun.frame(),filteredGroups(intakeRun.frame().data));
      refresh();
      activeWorld().animate(1);
    }
  },
  visibility(convVisible,intakeVisible,splitVisible,rgbVisible,neuronVisible,poolingVisible) {
    if (convVisible!==convNear) {
      convNear=convVisible;
      convolution.detail(convNear);
    }
    intake.detailAt(intakeVisible);
    split.detailAt(splitVisible);
    rgb.detailAt(rgbVisible);
    neuron.detailAt(neuronVisible);
    pooling.detailAt(poolingVisible);
  },
  targets() {
    if (mode==='intake') return intake.targets();
    if (mode==='split') return split.targets();
    if (mode==='rgb') return rgb.targets();
    if (mode==='neuron') return neuron.targets();
    if (mode==='pooling') return pooling.targets();
    return convNear && frame.engine?convolution.hitTargets:[];
  },
  pickHit(hit) {
    const item=mode==='convolution'?(hit.instanceId===undefined?null:hit.object.userData.outputOffset+hit.instanceId):activeWorld().hit(hit);
    session.select(item);
  },
  select(item) {
    if (activeRun().select(item)) {
      refresh();
      activeWorld().animate(1);
    }
  },
  filters(next) {
    filters=next;
    refresh();
    activeWorld().animate(1);
  },
  imageFile,
  loadManifest(source,expectedBranch,images) {
    if (mode!=='intake' || expectedBranch!==frame.activeBranch) return false;
    intakeRun.configure(source);
    imageFiles.set(intakeRun.frame().activeBranch,new Map(images.map(file=>[file.name,file])));
    filters={ classId:'all',field:'camera',value:'all' };
    elapsed=0;
    refresh();
    return true;
  },
  step() {
    const run=activeRun();
    if (frame.inspecting) run.follow();
    const changed=run.step(run.frame().snapshot.snapshot_id);
    elapsed=0;
    refresh();
    if (changed) activeWorld().animate(1);
  },
  restart() {
    const pending=activeRun().reset();
    if (mode==='convolution') neuron.paint(neuronRun.frame());
    if (mode==='convolution'||mode==='neuron') pooling.paint(poolRun.frame());
    pending?.then?.(()=>{if (mode==='rgb' && !lifetime.signal.aborted) refresh();});
    if (mode==='intake') filters={ classId:'all',field:'camera',value:'all' };
    elapsed=0;
    refresh();
  },
  follow() {
    activeRun().follow();
    elapsed=0;
    refresh();
    activeWorld().animate(1);
  },
  seek(index,branch) {
    if (activeRun().seek(index,branch)) {
      if (mode==='intake' && branch!==frame.snapshot.branch_id) filters={ classId:'all',field:'camera',value:'all' };
      refresh();
      activeWorld().animate(1);
    }
  },
  branches:()=>activeRun().branches(),
  rgbEligible:purpose=>eligible(splitRun.outputPort(),purpose),
  configurePooling(config) {
    poolRun.configure(config);
    elapsed=0;
    refresh();
    neuron.paint(neuronRun.frame());
  },
  configureNeuron(config) {
    neuronRun.configure(config);
    pooling.paint(poolRun.frame());
    elapsed=0;
    refresh();
  },
  configureRGB(config) {
    const pending=rgbRun.configure(config);
    elapsed=0;
    refresh();
    pending?.then(()=>{if (mode==='rgb' && !lifetime.signal.aborted) refresh();});
  },
  configureSplit(config) {
    splitRun.configure(config);
    elapsed=0;
    refresh();
  },
  configure(config) {
    applyParams(config,{ key:'window' });
  },
  speed(value) {
    rate=value;
  },
};
registerSession(session);
intake.enable(mode==='intake');
intake.paint(intakeRun.frame());
split.paint(splitRun.frame());
rgb.paint(rgbRun.frame());
neuron.paint(neuronRun.frame());
pooling.paint(poolRun.frame());
convolution.paint(convRun.frame());
convolution.detail(false);

export function applyParams(values, change) {
  const config=Object.fromEntries(technicalKeys.map((key)=>[key,values[key] ?? defaults[key]]));
  if (change.key!=='' && technicalKeys.some((key)=>!Object.is(config[key],convRun.frame().config[key]))) {
    convRun.configure(config);
    neuron.paint(neuronRun.frame());
    pooling.paint(poolRun.frame());
    if (mode==='convolution') elapsed=0;
  }
  refresh();
}

export function update(_time,dt) {
  if (!(dt>0) || mode==='convolution'&&!frame.engine || frame.historical || frame.stale || ['Q01','Q08'].includes(frame.snapshot.state)) return;
  const interval={intake:0.62,convolution:0.23,split:0.85,rgb:0.98,neuron:frame.config.experiment==='conv'?0.54:0.92,pooling:0.88}[mode];
  elapsed+=dt*rate;
  while (elapsed>=interval) {
    elapsed-=interval;
    if (!activeRun().step(frame.snapshot.snapshot_id)) {
      elapsed=0;
      break;
    }
    refresh();
  }
  activeWorld().animate(frame.snapshot.state==='Q08'?1:elapsed/interval);
}

export function dispose() {
  lifetime.abort();
  convolution.dispose();
  intake.dispose();
  split.dispose();
  rgb.dispose();
  neuron.dispose();
  pooling.dispose();
  rgbRun.dispose();
  imageFiles.clear();
  releaseSession(session);
}

applyParams(typeof params==='undefined'?defaults:params,{ key:'' });
