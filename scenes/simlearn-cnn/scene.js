import * as THREE from 'three';
import { defaults, technicalKeys } from './state/contract.js';
import { createWindowRun } from './state/window-run.js';
import { createIntakeRun } from './state/intake-run.js';
import { splitDefaults, createSplitRun } from './state/split-run.js';
import { rgbDefaults, createRGBRun, eligible, pixelEvidence } from './state/rgb-run.js';
import { neuronDefaults, createNeuronRun, microConvolution } from './state/neuron-run.js';
import { poolingDefaults, createPoolingRun } from './state/pooling-run.js';
import { createBNRun } from './state/bn-run.js';
import { backboneDefaults, createBackboneRun } from './state/backbone-run.js';
import { lossDefaults, createLossRun } from './state/loss-run.js';
import { backwardDefaults, createBackwardRun } from './state/backward-run.js';
import { optimizerDefaults, createOptimizerRun } from './state/optimizer-run.js';
import { trainingDefaults, createTrainingRun } from './state/training-run.js';
import { createImbalanceRun } from './state/imbalance-run.js';
import { createLiveRun,verifyTransferWeights } from './state/live-run.js';
import { createTransferRun } from './state/transfer-run.js';
import { buildTransferView } from './world/transfer-view.js';
import { localLiveInputs } from './state/live-data.js';
import { buildLiveView } from './world/live-view.js';
import { createErrorRun } from './state/error-run.js';
import { buildErrorView } from './world/error-view.js';
import { createInferenceRun } from './state/inference-run.js';
import { buildInferenceView } from './world/inference-view.js';
import { metricProtocol } from './engine/inference.js';
import { sha256 } from './state/local-intake.js';
import { createMetricRun } from './state/metric-run.js';
import { createCalibrationRun } from './state/calibration-run.js';
import { buildCalibrationView } from './world/calibration-view.js';
import { createCheckpointRun } from './state/checkpoint-run.js';
import { buildCheckpointView } from './world/checkpoint-view.js';
import { createValidationRun } from './state/validation-run.js';
import { createTestReports } from './state/test-reports.js';
import { decodeLocalRGB } from './state/local-rgb.js';
import { RGBInputError } from './engine/rgb.js';
import { registerSession, releaseSession } from './state/session.js';
import { makeDesign } from './world/design.js';
import { buildLayout } from './world/layout.js';
import { buildOverviewLabels, placeStation, stationGroup } from './world/navigation.js';
import { flows, flowIdentity } from './state/flow.js';
import { buildCorrelationView } from './world/correlation-view.js';
import { buildIntakeView } from './world/intake-view.js';
import { buildSplitView } from './world/split-view.js';
import { buildRGBView } from './world/rgb-view.js';
import { buildNeuronView } from './world/neuron-view.js';
import { buildPoolingView } from './world/pooling-view.js';
import { buildBNView } from './world/bn-view.js';
import { buildBackboneView } from './world/backbone-view.js';
import { buildLossView } from './world/loss-view.js';
import { buildBackwardView } from './world/backward-view.js';
import { buildOptimizerView } from './world/optimizer-view.js';
import { buildTrainingView } from './world/training-view.js';
import { buildImbalanceView } from './world/imbalance-view.js';
import { buildMetricView } from './world/metric-view.js';
import { buildValidationView } from './world/validation-view.js';

export const scene = new THREE.Scene();
const design = makeDesign();
const campus=buildLayout(scene,design);
const stage=placeStation(campus.stage,'convolution');
const overviewLabels=buildOverviewLabels(scene);
const convolution = buildCorrelationView(stage, design);
const intake = buildIntakeView(stationGroup(scene,'intake'),design);
const convRun = createWindowRun();
const microConv=createWindowRun({microEngine:microConvolution()});
const microActivation=createNeuronRun(microConv.outputPort,undefined,undefined,undefined,'S07-ACT');
const microPool=createPoolingRun(microActivation.activationPort,'S07-POOL');
const variants={microConv,microActivation,microPool};
const intakeRun = createIntakeRun();
const split = buildSplitView(stationGroup(scene,'split'),design);
const splitRun = createSplitRun(intakeRun.outputPort);
const imbalanceRun=createImbalanceRun(splitRun.outputPort);
const lifetime = new AbortController();
const imageFiles=new Map();
const imageFile=(snapshot,name)=>imageFiles.get(snapshot?.split('/')[0])?.get(name)??null;
const rgb=buildRGBView(stationGroup(scene,'rgb'),design);
const rgbRun=createRGBRun(splitRun.outputPort,(split,ref)=>{
  const file=imageFile(split.source_snapshot_id,ref.rgb_source_id);
  if (!file) throw new RGBInputError(ref.sample_id+' · Kaynak kare dosyası bağlı değil.');
  return decodeLocalRGB(file,ref);
},()=>trainingRun.batchPort());
const bnRun=createBNRun(convRun.outputPort);
const neuronRun=createNeuronRun(convRun.outputPort,bnRun.outputPort,()=>poolRun.outputPort(),microPool.outputPort);
const poolRun=createPoolingRun(neuronRun.activationPort);
const neuron=buildNeuronView(stationGroup(scene,'neuron'),design);
const pooling=buildPoolingView(stationGroup(scene,'pooling'),design);
const bn=buildBNView(stationGroup(scene,'bn'),design);
const backboneRun=createBackboneRun(rgbRun.outputPort,neuronRun.outputPort);
const backbone=buildBackboneView(stationGroup(scene,'backbone'),design,rgbRun.preview);
const lossRun=createLossRun(()=> {
  const port=neuronRun.outputPort();
  return port?.id==='fwd.logits'?port:null;
},backboneRun.logitsPort,imbalanceRun.weightsPort);
const loss=buildLossView(stationGroup(scene,'loss'),design,rgbRun.preview);
const backwardRun=createBackwardRun(lossRun.gradientPort);
const backward=buildBackwardView(stationGroup(scene,'backward'),design);
const optimizerRun=createOptimizerRun(backwardRun.outputPort,()=>validationRun.outputPort());
const optimizer=buildOptimizerView(stationGroup(scene,'optimizer'),design);
const trainingRun=createTrainingRun(splitRun.outputPort,backboneRun.outputPort,imbalanceRun.samplerPort,()=>validationRun.stopPort());
const training=buildTrainingView(stationGroup(scene,'training'),design);
const imbalance=buildImbalanceView(stationGroup(scene,'imbalance'),design);
const reports=createTestReports();
const testRows=reports.read;
const metricRun=createMetricRun(testRows);
const metrics=buildMetricView(stationGroup(scene,'metrics'),design);
const validationRun=createValidationRun(backboneRun.validationInputs,splitRun.outputPort);
const validation=buildValidationView(stationGroup(scene,'validation'),design);
const calibrationRun=createCalibrationRun(validationRun.outputPort,testRows);
const calibration=buildCalibrationView(stationGroup(scene,'calibration'),design);
const checkpointRun=createCheckpointRun(validationRun.outputPort);
const checkpoint=buildCheckpointView(stationGroup(scene,'checkpoint'),design);
const inferenceRun=createInferenceRun({
  getSelection:validationRun.outputPort,getLive:liveTestInputs,publishReport:reports.publish,
});
const inference=buildInferenceView(stationGroup(scene,'inference'),design);
const errorRun=createErrorRun(testRows,metricRun.cellPort);
const errors=buildErrorView(stationGroup(scene,'errors'),design);
const liveRun=createLiveRun({
  getLocal:()=>localLiveInputs(splitRun.outputPort(),imageFile),
  notify:()=>{if(mode==='live'&&!lifetime.signal.aborted)refresh();},
  publishReport:reports.publish,
});
const live=buildLiveView(stationGroup(scene,'live'),design);
const transferRun=createTransferRun();
const transfer=buildTransferView(stationGroup(scene,'transfer'),design);

function liveTestInputs(){
  const split=splitRun.outputPort()?.split,rgbPort=rgbRun.outputPort();
  if(!split?.disjoint_verified||!split.test_locked||split.scope!=='holdout'||rgbPort?.split_version!==split.split_version)return null;
  const selected=validationRun.selectedModel(split.split_version,rgbPort.recipe_id);
  const members=split.members.test;
  if(!selected||!members.length||members.some(row=>!imageFile(split.source_snapshot_id,row.rgb_source_id)))return null;
  const {weights,plan,recipeId}=selected.snapshot;
  const draft=calibrationRun.policyPort();
  const policyDraft=draft?.weightsVersion===weights.version&&draft.splitVersion===split.split_version&&draft.recipeId===recipeId?draft:null;
  const scope={provenance:'live',protocolId:split.split_version+'/O22/v1',weightsVersion:weights.version,
    datasetVersion:split.dataset_version,splitVersion:split.split_version,recipeId,classOrder:[0,1,2],
    metricProtocol:metricProtocol(policyDraft?.binEdges),selectedEpoch:selected.epoch};
  const records=new Map(members.map(row=>[row.sample_id,row]));
  return {scope,members,policyDraft,model:{weights,plan,recipe:rgbPort.recipe,stats:rgbPort.stats},
    mutableState:{weights},async resolve(ref){
      const input=await decodeLocalRGB(imageFile(split.source_snapshot_id,ref.rgb_source_id),ref);
      const row=records.get(ref.sample_id);
      return {...input,slices:{camera:row.camera??null,light:row.lighting??null,background:row.background??null}};
    }};
}
const runs={intake:intakeRun,convolution:convRun,split:splitRun,rgb:rgbRun,neuron:neuronRun,pooling:poolRun,bn:bnRun,
  backbone:backboneRun,loss:lossRun,backward:backwardRun,optimizer:optimizerRun,training:trainingRun,imbalance:imbalanceRun,metrics:metricRun,
  validation:validationRun,checkpoint:checkpointRun,calibration:calibrationRun,inference:inferenceRun,errors:errorRun,live:liveRun,transfer:transferRun};
const worlds={intake,convolution,split,rgb,neuron,pooling,bn,backbone,loss,backward,optimizer,training,imbalance,metrics,validation,checkpoint,calibration,inference,errors,live,transfer};
const preferredMode=new URLSearchParams(globalThis.location?.search).get('mode');
let mode=Object.hasOwn(runs,preferredMode)?preferredMode:'intake';
let elapsed = 0;
let manualMotion=null;
let focusFog=0;
const opticalModes=new Set(['rgb','backbone','loss']);
let rate = 1;
let visibleStation=null;
let frame;
let observer;
let journey;
const published={
  intake:intakeRun.outputPort,split:splitRun.outputPort,training:trainingRun.batchPort,
  rgb:rgbRun.outputPort,backbone:backboneRun.logitsPort,loss:lossRun.outputPort,
  pooling:poolRun.outputPort,neuron:neuronRun.outputPort,backward:backwardRun.outputPort,
  optimizer:optimizerRun.outputPort,validation:validationRun.outputPort,inference:inferenceRun.outputPort,
  metrics:metricRun.cellPort,errors:errorRun.outputPort,
};

function journeyView(){
  const spec=journey&&flows[journey.id];
  const step=flowStage();
  if(step?.mode!==mode||journey.branch!==frame.activeBranch)return null;
  const next=spec.steps[journey.index+1];
  const ready=!frame.historical&&!frame.error&&['Q08','Q05'].includes(frame.snapshot.state)&&!!journeyPort();
  const split=next?.requiresFiles?splitRun.outputPort()?.split:null;
  const needsFiles=!!next?.requiresFiles&&(!split?.members.train.length||
    split.members.train.some(row=>!imageFile(split.source_snapshot_id,row.rgb_source_id)));
  return {id:journey.id,index:journey.index,count:spec.steps.length,step,next,ready,needsFiles,
    input:journey.input,selection:frame.selection??null};
}

function journeyPort(){
  const alternate=variants[flowStage()?.variant];
  return alternate?alternate.outputPort():published[mode]?.();
}

function enterJourney(id,index,input,selection=null){
  const {mode:destination,variant}=flows[id].steps[index];
  journey={id,index,input};
  const options={
    split:{...splitDefaults,source:'intake'},
    training:{...trainingDefaults,source:'linked'},
    rgb:id==='data'?{...rgbDefaults,source:'local',batchSource:'o15',policy:'seeded'}:rgbDefaults,
    backbone:{...backboneDefaults,experiment:'forward',weights:'scratch',mode:id==='data'?'train':'eval'},
    loss:{...lossDefaults,source:id==='train'?'head':'backbone',target:id==='image'?'none':'hard',mode:id==='image'?'eval':'train'},
    pooling:{...poolingDefaults,source:'linked',kind:'gap'},
    neuron:variant==='microActivation'?{...neuronDefaults,experiment:'conv'}:
      {...neuronDefaults,experiment:'head',headSource:'flow'},
    backward:{...backwardDefaults,source:'linked'},
    optimizer:{...optimizerDefaults,experiment:'micro',source:'linked'},
    validation:{source:'s10'},inference:{source:'s10'},metrics:{experiment:'frozen'},errors:{},
  }[destination];
  const run=variants[variant]??runs[destination];
  if(destination==='split'){
    options.strategy=intakeRun.frame().data.manifest?'group_holdout':'fixture_quota';
    if(options.strategy==='group_holdout')options.weights=[70,20,10];
  }
  const pending=options?run.configure(options):variant==='microConv'?run.reset():run.follow();
  journey.branch=run.frame().activeBranch;
  if(destination==='backbone'&&selection)run.select(selection.surface==='output'?
    {n:selection.n,block:0,h:Math.floor(selection.y/2),w:Math.floor(selection.x/2)}:{n:selection.n});
  if(destination==='loss'&&selection?.sample!==undefined)run.select({sample:selection.sample});
  session.switchMode(destination,true);
  refresh();
  pending?.then?.(()=>{if(journey?.id===id&&journey.index===index&&mode===destination&&!lifetime.signal.aborted)refresh();});
}
let filters = { classId:'all',field:'camera',value:'all' };
const flowStage=()=>journey&&flows[journey.id].steps[journey.index];
const activeRun=()=>{
  const stage=flowStage();
  return (stage?.mode===mode?variants[stage.variant]:null)??runs[mode];
};
const activeWorld=()=>worlds[mode];

function filteredGroups(data) {
  if (filters.classId==='all' && filters.value==='all') return data.groups;
  return data.groups.filter((group)=>group.samples.some((sample)=>
    (filters.classId==='all' || sample.truth===Number(filters.classId))
    && (filters.value==='all' || (filters.value==='unknown' ? sample[filters.field]==null : sample[filters.field]===filters.value))));
}

function refresh({ render = true } = {}) {
  if(render)manualMotion=null;
  frame = activeRun().frame();
  const view={ ...frame,mode,filters,journey:journeyView() };
  if (mode==='intake') {
    view.visibleGroups=filteredGroups(frame.data);
    if (render) intake.paint(frame,view.visibleGroups);
  } else if (render) {
    activeWorld().paint(frame);
    if (mode==='convolution') convolution.detail(visibleStation==='convolution');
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
  neuronExperiment:()=>activeRun().frame().config?.experiment,
  poolingExperiment:()=>activeRun().frame().config?.experiment,
  beginFlow(id){
    if(!Object.hasOwn(flows,id))return false;
    enterJourney(id,0,null);
    return true;
  },
  continueFlow(){
    const state=journeyView();
    if(!state?.next||!state.ready||state.needsFiles)return null;
    const producer=journeyPort();
    let selection=state.selection;
    if(mode==='rgb'){
      const evidence=pixelEvidence(frame.result,frame.result.items[frame.n],selection);
      const followsPixel=selection?.surface==='output'||evidence.dest&&evidence.trace.terms.some(tap=>
        tap.xy[0]===evidence.dest[0]&&tap.xy[1]===evidence.dest[1]);
      const [x,y]=evidence.trace.xy;
      selection=followsPixel?{surface:'output',x,y,n:frame.n}:{n:frame.n};
    }
    if(mode==='backbone')selection={sample:frame.selection?.n??0};
    const n=frame.n??frame.selection?.n??frame.selection?.sample??0;
    const identity=flowIdentity(producer,n);
    const id=state.next.link;
    const payload=id==='L017'?{tensor:producer.batch.X,n}:
      id==='L038'&&producer.shape?.[1]===3?{logits:producer.values.slice(n*3,n*3+3)}:null;
    const transport={from:mode,to:state.next.mode,id,payload};
    enterJourney(state.id,state.index+1,identity,selection);
    return frame.error?null:transport;
  },
  leaveFlow(){
    if(!journey)return;
    journey=null;
    refresh();
  },
  switchMode(next,keepJourney=false) {
    if(Object.hasOwn(runs,next)&&(next!==mode||journey&&!keepJourney)){
      if(!keepJourney)journey=null;
      mode=next;
      overviewLabels.show(visibleStation!==mode);
      elapsed=0;
      intake.enable(mode==='intake');
      refresh();
      activeWorld().animate(1);
    }
  },
  link:overviewLabels.link,
  transferFlow:overviewLabels.transfer,
  animateFlow(dt){
    overviewLabels.animate(dt);
    const focus=Number(opticalModes.has(visibleStation));
    focusFog=THREE.MathUtils.lerp(focusFog,focus,1-Math.exp(-5*Math.max(0,dt)));
    scene.fog.near=THREE.MathUtils.lerp(305,31,focusFog);
    scene.fog.far=THREE.MathUtils.lerp(760,59,focusFog);
    campus.showRoutes(focusFog<.73);
    if(!manualMotion)return;
    manualMotion.progress=Math.min(1,manualMotion.progress+Math.max(0,dt)/.8);
    activeWorld().animate(manualMotion.progress);
    if(manualMotion.progress===1)manualMotion=null;
  },
  visibility(next) {
    function detail(id,on){
      if(id==='convolution')convolution.detail(on);
      else worlds[id]?.detailAt(on);
    }
    detail(visibleStation,false);
    detail(next,true);
    visibleStation=next;
    overviewLabels.show(next===null||next!==mode);
  },
  targets() {
    if(visibleStation!==mode)return overviewLabels.targets();
    if(mode!=='convolution')return activeWorld().targets();
    return frame.engine?convolution.hitTargets:[];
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
    if(journey?.id==='data'&&journey.index===0)journey.branch=intakeRun.frame().activeBranch;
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
    if(changed&&(opticalModes.has(mode)||mode==='neuron')){
      manualMotion={progress:0};
      activeWorld().animate(0);
    }else if(changed)activeWorld().animate(1);
  },
  restart() {
    const pending=activeRun().reset();
    if(journeyView())journey.branch=activeRun().frame().activeBranch;
    if (['rgb','split','intake','neuron'].includes(mode)) backbone.paint(backboneRun.frame());
    if (['rgb','split','intake','neuron','backbone','pooling'].includes(mode)) loss.paint(lossRun.frame());
    if (['rgb','split','intake','neuron','backbone','pooling','loss'].includes(mode)) backward.paint(backwardRun.frame());
    if (mode!=='optimizer') optimizer.paint(optimizerRun.frame());
    if (mode!=='training') training.paint(trainingRun.frame());
    if (mode==='split') imbalance.paint(imbalanceRun.frame());
    if (mode==='convolution') bn.paint(bnRun.frame());
    if (mode==='convolution'||mode==='bn') neuron.paint(neuronRun.frame());
    if (mode==='convolution'||mode==='bn'||mode==='neuron') pooling.paint(poolRun.frame());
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
    activeRun().configure(config);
    elapsed=0;
    refresh();
    neuron.paint(neuronRun.frame());
    loss.paint(lossRun.frame());
    backward.paint(backwardRun.frame());
  },
  configureNeuron(config) {
    activeRun().configure(config);
    pooling.paint(poolRun.frame());
    backbone.paint(backboneRun.frame());
    loss.paint(lossRun.frame());
    backward.paint(backwardRun.frame());
    elapsed=0;
    refresh();
  },
  configureBN(config) {
    bnRun.configure(config);
    neuron.paint(neuronRun.frame());
    pooling.paint(poolRun.frame());
    elapsed=0;
    refresh();
  },
  configureBackbone(config) {
    backboneRun.configure(config);
    loss.paint(lossRun.frame());
    backward.paint(backwardRun.frame());
    elapsed=0;
    refresh();
  },
  configureLoss(config) {
    lossRun.configure(config);
    backward.paint(backwardRun.frame());
    elapsed=0;
    refresh();
  },
  configureBackward(config) {
    backwardRun.configure(config);
    optimizer.paint(optimizerRun.frame());
    elapsed=0;
    refresh();
  },
  configureOptimizer(config) {
    optimizerRun.configure(config);
    elapsed=0;
    refresh();
  },
  configureTraining(config) {
    trainingRun.configure(config);
    rgb.paint(rgbRun.frame());
    backbone.paint(backboneRun.frame());
    elapsed=0;
    refresh();
  },
  configureImbalance(config) {
    imbalanceRun.configure(config);
    training.paint(trainingRun.frame());
    loss.paint(lossRun.frame());
    elapsed=0;
    refresh();
  },
  configureMetrics(config) {
    metricRun.configure(config);
    elapsed=0;
    refresh();
  },
  configureValidation(config) {
    validationRun.configure(config);
    calibration.paint(calibrationRun.frame());
    optimizer.paint(optimizerRun.frame());
    training.paint(trainingRun.frame());
    elapsed=0;
    refresh();
  },
  configureTransfer(config) {
    transferRun.configure(config);
    elapsed=0;
    refresh();
  },
  checkTransferWeights:()=>verifyTransferWeights(lifetime.signal),
  startTransfer(source) {
    session.switchMode('live');
    return session.startLive({source,model:'transfer'});
  },
  phaseTwoLive:()=>liveRun.phaseTwo(),
  startLive(config) {
    elapsed=0;
    return liveRun.start(config);
  },
  sealLive:()=>liveRun.seal(),
  testLive:()=>liveRun.test(),
  saveLive:()=>liveRun.save(),
  restoreLive:envelope=>liveRun.restore(envelope),
  configureErrors(config) {
    errorRun.configure(config);
    elapsed=0;
    refresh();
  },
  captureErrorDraft() {
    if(mode==='errors'&&errorRun.newCapture()){elapsed=0;refresh();}
  },
  errorImageFile(row,splitVersion) {
    if(row.provenance!=='live')return null;
    const split=splitRun.publishedSplit(splitVersion);
    return split?imageFile(split.source_snapshot_id,row.sourceId):null;
  },
  configureInference(config) {
    inferenceRun.configure(config);
    elapsed=0;
    refresh();
  },
  async freezeInference(expectedBranch) {
    if(mode!=='inference'||expectedBranch!==frame.activeBranch)return false;
    const pending=inferenceRun.freezeTest(lifetime.signal);
    refresh();
    try{return await pending;}finally{
      if(mode==='inference'&&!lifetime.signal.aborted)refresh();
    }
  },
  async startInferenceTest(expectedBranch) {
    if(mode!=='inference'||expectedBranch!==frame.activeBranch)return false;
    const pending=inferenceRun.startTest(lifetime.signal);
    refresh();
    try{return await pending;}finally{
      if(mode==='inference'&&!lifetime.signal.aborted){elapsed=0;refresh();}
    }
  },
  async loadInferenceImage(file,expectedBranch) {
    if(mode!=='inference'||expectedBranch!==frame.activeBranch)return false;
    const hash=await sha256(await file.arrayBuffer());
    if(lifetime.signal.aborted||mode!=='inference'||expectedBranch!==frame.activeBranch)return false;
    const sample_id='O31:'+hash.slice(0,16);
    const input=await decodeLocalRGB(file,{sample_id,rgb_source_id:file.name,content_hash:hash});
    if(lifetime.signal.aborted||mode!=='inference'||!inferenceRun.load({...input,sample_id,provenance:'analytic_local'},expectedBranch))return false;
    elapsed=0;
    refresh();
    return true;
  },
  configureCalibration(config) {
    calibrationRun.configure(config);
    elapsed=0;
    refresh();
  },
  configureCheckpoint(config) {
    checkpointRun.configure(config);
    elapsed=0;
    refresh();
  },
  checkpointFile() {
    if(mode!=='checkpoint'||frame.historical)return null;
    return checkpointRun.file();
  },
  async loadCheckpoint(text,branch) {
    if(mode!=='checkpoint'||branch!==frame.activeBranch)return false;
    const accepted=await checkpointRun.importFile(text,branch,lifetime.signal);
    if(accepted&&mode==='checkpoint'){
      elapsed=0;
      refresh();
    }
    return accepted;
  },
  configureRGB(config) {
    const pending=rgbRun.configure(config);
    backbone.paint(backboneRun.frame());
    loss.paint(lossRun.frame());
    backward.paint(backwardRun.frame());
    elapsed=0;
    refresh();
    pending?.then(()=>{if (mode==='rgb' && !lifetime.signal.aborted) refresh();});
  },
  configureSplit(config) {
    splitRun.configure(config);
    backbone.paint(backboneRun.frame());
    loss.paint(lossRun.frame());
    backward.paint(backwardRun.frame());
    imbalance.paint(imbalanceRun.frame());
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
bn.paint(bnRun.frame());
backbone.paint(backboneRun.frame());
loss.paint(lossRun.frame());
backward.paint(backwardRun.frame());
optimizer.paint(optimizerRun.frame());
training.paint(trainingRun.frame());
imbalance.paint(imbalanceRun.frame());
metrics.paint(metricRun.frame());
validation.paint(validationRun.frame());
checkpoint.paint(checkpointRun.frame());
calibration.paint(calibrationRun.frame());
inference.paint(inferenceRun.frame());
errors.paint(errorRun.frame());
live.paint(liveRun.frame());
transfer.paint(transferRun.frame());
convolution.paint(convRun.frame());
convolution.detail(false);

export function applyParams(values, change) {
  if(change.key==='section')return;
  const config=Object.fromEntries(technicalKeys.map((key)=>[key,values[key] ?? defaults[key]]));
  if (change.key!=='' && technicalKeys.some((key)=>!Object.is(config[key],convRun.frame().config[key]))) {
    convRun.configure(config);
    bn.paint(bnRun.frame());
    neuron.paint(neuronRun.frame());
    pooling.paint(poolRun.frame());
    if (mode==='convolution') elapsed=0;
  }
  refresh();
}

export function update(_time,dt) {
  const waiting=frame.snapshot.state==='Q05'&&!(mode==='live'&&frame.snapshot.data?.phase==='boundary');
  if (!(dt>0) || mode==='convolution'&&!frame.engine || frame.historical || frame.stale || mode==='live'&&frame.error ||
    waiting || ['Q01','Q08'].includes(frame.snapshot.state)) return;
  const interval={intake:0.62,convolution:0.23,split:0.85,rgb:0.98,neuron:mode==='neuron'&&frame.config.experiment==='conv'?0.54:0.92,
    pooling:0.88,bn:0.88,backbone:1,loss:0.88,backward:0.90,optimizer:0.90,training:0.93,imbalance:0.90,metrics:0.92,validation:0.95,checkpoint:0.93,calibration:.90,inference:.94,errors:.94,live:.72,transfer:.83}[mode];
  elapsed+=dt*rate;
  while (elapsed>=interval) {
    elapsed-=interval;
    if (!activeRun().step(frame.snapshot.snapshot_id)) {
      elapsed=0;
      break;
    }
    refresh();
  }
  if(!manualMotion)activeWorld().animate(frame.snapshot.state==='Q08'?1:elapsed/interval);
}

export function dispose() {
  lifetime.abort();
  overviewLabels.dispose();
  convolution.dispose();
  campus.dispose();
  intake.dispose();
  split.dispose();
  rgb.dispose();
  neuron.dispose();
  pooling.dispose();
  bn.dispose();
  backbone.dispose();
  loss.dispose();
  backward.dispose();
  optimizer.dispose();
  training.dispose();
  imbalance.dispose();
  metrics.dispose();
  validation.dispose();
  checkpoint.dispose();
  calibration.dispose();
  inference.dispose();
  errors.dispose();
  live.dispose();
  transfer.dispose();
  liveRun.dispose();
  rgbRun.dispose();
  imageFiles.clear();
  releaseSession(session);
}

applyParams(typeof params==='undefined'?defaults:params,{ key:'' });
