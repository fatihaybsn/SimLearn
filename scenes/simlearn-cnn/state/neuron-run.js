import scenarios from '../assets/scenarios.json' with {type:'json'};
import mechanisms from '../assets/mechanisms.json' with {type:'json'};
import { correlationFor, defaults as convDefaults, connections } from './contract.js';
import { activationAt, activationKinds, activateTensor, affine, initializeWeights, layerPlan, NeuronInputError,
  symmetryProbe } from '../engine/neuron.js';
import { spatialMeanFeatures } from '../engine/pooling.js';

const {S03,S04,S06,S07}=Object.fromEntries(scenarios.scenarios.map(row=>[row.id,row]));
const source=S03.example_data;
const actSpec=mechanisms.mechanisms.find(({id})=>id==='M08').parameters;
const [domainLow,domainHigh]=actSpec.display_domain;
const freeze=Object.freeze;
export const layers=layerPlan(S06.example_data.architecture);
export const neuronDefaults=freeze({experiment:'neuron',kind:'relu',sample:'affine',z:0,alpha:source.alpha,upstream:1,
  headSource:'fixture',seed:source.seed,initializer:'plan',layer:'conv1',gain:1,weightMode:'scratch'});
const scenariosFor={neuron:'S03',conv:'S04',head:'S07',init:'S06',bn:'S05'};

function sourcePointer(pointer) {
  if (S07.example_data.shared_inputs.scenario_id!==S04.id ||
    !S07.example_data.shared_inputs.paths.includes(pointer)) throw new NeuronInputError('S07 S04 kaynak işaretçisi eksik.');
  return pointer.split('/').slice(1).reduce((node,key)=>node[key],S04);
}

export function microConvolution() {
  const [X,K,b]=['X','K','b'].map(field=>sourcePointer('/example_data/'+field));
  return correlationFor(convDefaults,{X,K,b});
}

function microBefore() {
  const engine=microConvolution();
  return freeze({shape:engine.shape,values:freeze(Array.from(engine.evaluate())),tensor_revision:'S07/S04/X',
    weight_version:'S07/before/K',snapshot_id:'S07/reference/O09',connection:connections.L029.id});
}

export function microActivation() {
  const before=microBefore();
  return freeze({...activateTensor(before,'relu',actSpec.alpha),tensor_revision:'S07/reference/O08',
    weight_version:before.weight_version,snapshot_id:'S07/reference/O08',scenario_id:'S07',sample_id:'S07/sample/0'});
}

function reading(probe,config) {
  return freeze(activationKinds.map(kind=>activationAt(probe,kind,config.alpha,config.upstream)));
}

function tensors(port,kind,alpha) {
  const map=activateTensor(port,kind,alpha);
  return freeze({map,port});
}

function resultFor(config,getConv,getBN,getPool,branchId) {
  if (!Object.hasOwn(scenariosFor,config.experiment) || !activationKinds.includes(config.kind) ||
      !['affine','custom'].includes(config.sample) || !Number.isFinite(config.z) ||
      !Number.isFinite(config.upstream) || !Number.isFinite(config.alpha) || config.alpha<=0 || config.alpha>=1) {
    throw new NeuronInputError('Etkinleştirme ayarları geçersiz.');
  }
  if (config.experiment==='neuron') {
    const dense=affine(source.x,[source.w],[source.b],'S03/hand/W');
    const z=config.sample==='affine'?dense.logits[0]:config.z;
    return freeze({dense,at:reading(z,config),probes:freeze(source.z_probe.map(z=>reading(z,config))),origin:'S03 · Elle verilen nöron'});
  }
  if (config.experiment==='head') {
    const micro=tensors(microBefore(),'relu',actSpec.alpha);
    const linked=['pool','flow'].includes(config.headSource);
    const head=linked?getPool():null;
    if (linked && (head?.scenario_id!==S07.id || head.headInput?.shape.join()!=='1,2')) {
      throw new NeuronInputError('L033 · Pooling alanında S07 mikro GAP çıkışını yayımlayın.');
    }
    const reduced=linked?head.headTrace:spatialMeanFeatures(micro.map);
    const {W,c}=S07.example_data;
    const features=linked?head.headInput.values:reduced.map(item=>item.mean);
    const dense=affine(features,W,c,'S07/before/W');
    return freeze({dense,reduced,...micro,head,origin:linked?'S07 · O10 → O07':'S07 · İleri geçiş / başlangıç sürümü'});
  }
  if (config.experiment==='init') {
    const spec=layers.find(layer=>layer.id===config.layer);
    if (!spec) throw new NeuronInputError('Başlatılacak katman seçilmeli.');
    const weights=initializeWeights(layers,{seed:config.seed,mode:config.weightMode,method:config.initializer,
      layerId:config.layer,gain:config.gain,version:branchId+'/theta'});
    const layer=weights.layers.find(layer=>layer.id===spec.id);
    const symmetry=symmetryProbe(layer,source.x,config.kind,config.alpha);
    return freeze({weights,layer,symmetry,origin:'S06 katman planı · S03 fan ve simetri probu'});
  }
  const conv=config.experiment==='conv';
  const port=conv?getConv():getBN();
  if (!port) throw new NeuronInputError(conv?'O09 çıkışı bekleniyor. Konvolüsyonu son adıma kadar oynatın.':
    'L028 · BatchNorm deneyini son adıma kadar oynatın.');
  return freeze({...tensors(port,config.kind,config.alpha),origin:conv?port.scenario_id+' · Yayımlanan O09 konvolüsyonu':port.scenario_id+' · O11 normalizasyon çıkışı'});
}

export function curveSegments(kind,alpha,component) {
  const fn=z=>activationAt(z,kind,alpha)[component];
  const points=Array.from({length:121},(_,i)=>{
    const z=domainLow+(domainHigh-domainLow)*i/120;
    return freeze([z,fn(z)]);
  });
  if (component==='slope' && ['relu','leaky_relu'].includes(kind)) {
    return freeze([freeze([points[0],points[60]]),freeze([freeze([0,1]),points.at(-1)])]);
  }
  return freeze([freeze(points)]);
}

export function cellAddress(shape,index) {
  const address=[];
  for (let axis=shape.length-1;axis>=0;axis--) {
    address.unshift(index%shape[axis]);
    index=Math.floor(index/shape[axis]);
  }
  return freeze(address);
}

const denseSteps=result=>[
  ['O07','operands'], ...result.dense.features.map((_,i)=>['O07','multiply',i]), ['O07','accumulate'],['O07','bias'],
];
function stepsFor(config,result) {
  switch (config.experiment) {
    case 'neuron': return [...denseSteps(result),['O08','forward'],['O08','slope'],['O08','publish']];
    case 'head': return [['O08','head-mask'],['O07','features'],...denseSteps(result),['O07','publish']];
    case 'init': return [['O13','fans'],['O13','draw'],['O13','buffers'],['O13','symmetry'],['O13','publish']];
    default: return [['O08','map-input'],...result.map.cells.map((_,i)=>['O08','map-cell',i]),['O08','publish']];
  }
}

export function createNeuronRun(getConv=()=>null,getBN=()=>null,getPool=()=>null,getFlowPool=()=>null,branchPrefix='ACT') {
  const archive=[];
  let active,view,cursor=null,selection=null;
  function follow() { view=active;cursor=null;selection=null; }
  const headPort=config=>config.headSource==='flow'?getFlowPool:getPool;
  function fork(values,event_id) {
    const config=freeze({...neuronDefaults,...values});
    const id=branchPrefix+'-'+String(archive.length+1).padStart(3,'0');
    let result=null,error=null;
    try { result=resultFor(config,getConv,getBN,headPort(config),id); }
    catch (failure) {
      if (!(failure instanceof NeuronInputError)) throw failure;
      error=failure.message;
    }
    const steps=result?stepsFor(config,result):[];
    const op=steps[0]?.[0]??'O08';
    const scenario_id=result?.port?.scenario_id??scenariosFor[config.experiment]??'S03';
    const history=[[op,result?'ready':'blocked'],...steps].map(([op_id,type,operand],index)=>freeze({
      branch_id:id,scenario_id,provenance:'analytic',op_id,type,operand,index,snapshot_id:id+'/'+index,
      event_id:index===0?event_id:'E03',state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03',
      source_snapshot_id:result?.head?.snapshot_id??result?.port?.snapshot_id??null,
    }));
    active={id,config,result,error,history,latest:0};
    archive.push(active);follow();
  }
  function stale() {
    const {config,result}=active;
    if (!result) return false;
    if (config.experiment==='conv') return getConv()?.snapshot_id!==result.port.snapshot_id;
    if (config.experiment==='head' && result.head) return headPort(config)()?.snapshot_id!==result.head.snapshot_id;
    if (config.experiment==='bn') return getBN()?.snapshot_id!==result.port.snapshot_id;
    return false;
  }
  function step(expected) {
    if (stale() || !active.result || active.latest+1>=active.history.length ||
      expected!=null && active.history[active.latest].snapshot_id!==expected) return false;
    active.latest++;
    return true;
  }
  function seek(index,id=view.id) {
    const branch=archive.find(row=>row.id===id);
    if (!branch || !Number.isInteger(index) || index<0 || index>branch.latest) return false;
    view=branch;cursor=index;selection=null;
    return true;
  }
  function select(item) {
    if (!Number.isInteger(item?.i)||item.i<0||!view.result) return false;
    const {dense,map,layer}=view.result;
    const limit={row:dense?.rows.length,cell:map?.cells.length,bin:layer?.binning.length,curve:activationKinds.length}[item.type];
    if (limit==null || item.i>=limit || item.type==='curve' && view.config.experiment!=='neuron') return false;
    selection=freeze({...item});
    return true;
  }
  function frame() {
    const snapshot=view.history[cursor??view.latest];
    const old=view!==active||cursor!==null;
    const invalid=stale()&&!old;
    return freeze({config:view.config,result:view.result,snapshot,selection,stale:invalid,
      error:invalid?'Kaynak tensör sürümü değişti. Güncel girdiyle yeni dal açın.':view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id,historical:old,inspecting:old});
  }
  function outputPort() {
    const {result,config}=active;
    const snapshot=active.history[active.latest];
    if (snapshot.state!=='Q08'||stale()) return null;
    const address={snapshot_id:snapshot.snapshot_id,scenario_id:snapshot.scenario_id,source_snapshot_id:snapshot.source_snapshot_id,
      sample_id:result.head?.sample_id??result.port?.sample_id??null};
    if (config.experiment==='init') return freeze({...address,op_id:'O13',weight_version:result.weights.version,weights:result.weights});
    if (config.experiment==='head') return freeze({...address,id:'fwd.logits',op_id:'O07',weight_version:result.dense.weightVersion,
      shape:freeze([1,result.dense.logits.length]),values:result.dense.logits,targets:freeze([S07.example_data.target]),
      logits:result.dense.logits,affine_trace:result.dense,
      ...(result.head?.micro_cache?{micro_cache:result.head.micro_cache}:{})});
    if (result.map) return freeze({...address,op_id:'O08',id:'fwd.activation',connection:connections.L031.id,
      tensor_revision:snapshot.snapshot_id,source_tensor_revision:result.port.tensor_revision,
      weight_version:result.port.weight_version,...result.map,
      ...(result.port.micro_engine?{micro_engine:result.port.micro_engine}:{})});
    const i=activationKinds.indexOf(config.kind);
    return freeze({...address,op_id:'O08',activation:result.at[i],affine_trace:result.dense,weight_version:result.dense.weightVersion});
  }
  fork(neuronDefaults,'E01');
  return freeze({frame,step,seek,select,follow,outputPort,
    activationPort:()=>['conv','bn'].includes(active.config.experiment)?outputPort():null,
    branches:()=>archive.map(({id,latest})=>({id,latest})),
    configure:values=>fork(values,'E11'),reset:()=>fork(active.config,'E15')});
}
