import scenarios from '../assets/scenarios.json' with {type:'json'};
import { CheckpointInputError, canonicalJSON, createInferenceBundle, restoreCheckpoint, restoredSequence,
  saveCheckpoint, serializeBundle } from '../engine/checkpoint.js';
import { sequence, shuffle } from '../engine/rng.js';
import { commitUpdate, createOptimizerState, proposeUpdate } from '../engine/optimizer.js';

const freeze=Object.freeze;
const byId=Object.fromEntries(scenarios.scenarios.map(row=>[row.id,row]));
const {example_data:source}=byId.S14;
const example=source.resume_state_fixture;
const recipe=byId.S09.example_data.training_config;
export const S14Contract=freeze({dataset:'S14/analytic-order/v1',split:'S14/train/v1',
  recipe:'S14/scalar-probe/v1',architecture:'S14/scalar',environment:'simlearn-js-f64-v1',
  metricProtocol:'S14/resume-match/v1',classOrder:freeze([0,1,2])});
const refs=freeze(Array.from({length:8},(_,i)=>'S14:train:'+i));
export const checkpointDefaults=freeze({experiment:'resume'});

export function referenceCheckpoint(){
  const rng={};
  for(const [i,kind] of ['sampleOrder','augmentation','dropout','init'].entries()){
    const stream=sequence(source.seed,'S14/'+kind);
    for(let draw=0;draw<i+1;draw++)stream.next();
    rng[kind]=stream.record();
  }
  const theta=createOptimizerState([{layer:'scalar',id:'w',shape:[1],values:[example.weight],decay:true}],'S14/theta/'+source.global_step);
  return freeze({boundary:'epoch_end',epoch:source.epoch,globalStep:source.global_step,theta:freeze({
    parameters:theta.parameters,version:theta.version,
  }),bn:freeze({scalar:freeze({mean:freeze([example.bn_running.mean]),variance:freeze([example.bn_running.variance]),
    count:source.global_step,version:'S14/BN/'+source.global_step})}),
    optimizer:freeze({step:example.optimizer_step,consumed:freeze([]),moments:freeze({'scalar/w':freeze({
      method:'adamw',step:example.optimizer_step,m:freeze([example.adam_m]),v:freeze([example.adam_v]),
    })})}),
    optimizerConfig:freeze({method:'adamw',lr:example.lr,beta1:recipe.betas[0],beta2:recipe.betas[1],epsilon:recipe.epsilon,weightDecay:recipe.weight_decay}),
    scheduler:freeze({kind:'constant',unit:'step',lr:example.lr}),scaler:null,
    selection:freeze({bestEpoch:example.best_epoch,bestScore:example.best_score,badEpochs:example.bad_epochs,testLock:true}),
    sampler:freeze({epoch:example.sampler_epoch,nextPosition:example.next_position_in_new_epoch,refs}),
    rng:freeze(rng),contract:S14Contract,provenance:'analytic',
  });
}

export function resumeBatchPlan(payload){
  return freeze({id:'control.resume_batch_plan',connection:'L060',epoch:payload.sampler.epoch+1,
    offset:payload.sampler.nextPosition,refs:payload.sampler.refs,rng:payload.rng.sampleOrder});
}

export function continueEpoch(payload){
  const plan=resumeBatchPlan(payload);
  const sampler=restoredSequence(plan.rng);
  const augment=restoredSequence(payload.rng.augmentation);
  const order=freeze(shuffle(plan.refs,sampler));
  const observed=freeze(order.slice(plan.offset,plan.offset+3));
  const nextRngDraw=augment.next();
  const optimizer=freeze({...payload.theta,...payload.optimizer});
  const gradient=freeze({id:'bwd.grads',snapshot_id:'S14/grad/'+(payload.globalStep+1),weight_version:payload.theta.version,
    gradients:freeze([{layer:'scalar',id:'w',update:{shape:[1],values:[example.probe_gradient_next]}}])});
  const candidate=proposeUpdate(optimizer,gradient,payload.optimizerConfig,'S14/theta/'+(payload.globalStep+1));
  const next=commitUpdate(optimizer,candidate);
  return freeze({theta:next.parameters[0].values[0],adam_m:next.moments['scalar/w'].m[0],
    adam_v:next.moments['scalar/w'].v[0],optimizer_step:next.step,bn_running:payload.bn,next_epoch:plan.epoch,
    observed_batch_ids:observed,global_step:payload.globalStep+1,next_rng_draw:nextRngDraw,
    sampler:freeze({epoch:plan.epoch,position:plan.offset+observed.length,order,state:sampler.record()}),augmentation:augment.record()});
}

const base=referenceCheckpoint();
const resume=await saveCheckpoint(base);
const restored=await restoreCheckpoint(serializeBundle(resume),S14Contract);
const bundle=await createInferenceBundle({theta:base.theta,bn:base.bn,contract:base.contract,
  policy:{temperature:1,rejectThreshold:null},provenance:base.provenance,reference:'S14/epoch/'+base.epoch});

function compare(saved,inference){
  const uninterrupted=continueEpoch(base),continued=continueEpoch(saved.payload);
  const fields=freeze(Object.keys(uninterrupted).map(name=>freeze({name,
    equal:canonicalJSON(uninterrupted[name])===canonicalJSON(continued[name])})));
  return freeze({resume:saved,bundle:inference,uninterrupted,continued,fields,match:fields.every(row=>row.equal)});
}

export function createCheckpointRun(getSelection=()=>null){
  const archive=[];
  let active,view,cursor=null,selection=null;
  const current=()=>view.history[cursor??view.latest];
  function follow(){view=active;cursor=null;selection=null;}
  function fork(values,event_id,saved=restored,inference=bundle){
    const config=freeze({...checkpointDefaults,...values}),id='CP-'+String(archive.length+1).padStart(3,'0');
    const selected=getSelection();
    const best=selected?.id==='selection.best'?selected.best:null;
    const error=['resume','inference'].includes(config.experiment)?null:'Checkpoint deney ayarı geçersiz.';
    const result=error?null:compare(saved,inference);
    const phases=error?['blocked']:config.experiment==='resume'?['ready','capture','serialize','restore','sampler','advance','compare','publish']:
      ['ready','project','fingerprint','publish'];
    const history=phases.map((type,index)=>freeze({type,index,op_id:type==='sampler'?'O15':type==='advance'?'O17':'O26',
      scenario_id:'S14',provenance:'analytic',branch_id:id,snapshot_id:id+'/'+index,event_id:index===0?event_id:type==='restore'?'E14':'E03',
      state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03'}));
    active={id,config,result,error,history,latest:0,saved,inference,best};archive.push(active);follow();
  }
  function step(expected){
    if(active.latest+1===active.history.length||expected!=null&&expected!==active.history[active.latest].snapshot_id)return false;
    active.latest++;return true;
  }
  function seek(index,id=view.id){
    const branch=archive.find(row=>row.id===id);
    if(!branch||!Number.isInteger(index)||index<0||index>branch.latest)return false;
    view=branch;cursor=index;selection=null;return true;
  }
  function select(index){
    if(view.config.experiment!=='resume'||current().index<5||!view.result||!Number.isInteger(index)||index<0||index>=view.result.fields.length)return false;
    selection=index;return true;
  }
  function frame(){
    const snapshot=current(),historical=view!==active||cursor!==null;
    return freeze({snapshot,config:view.config,result:view.result,best:view.best,selection,historical,inspecting:historical,error:view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function file(){
    const {config,result}=active;
    if(!result||!['serialize','restore','sampler','advance','compare','fingerprint','publish'].includes(active.history[active.latest].type))return null;
    return config.experiment==='resume'?result.resume:result.bundle;
  }
  async function importFile(text,branch,signal){
    const start=active;
    const item=await restoreCheckpoint(text,S14Contract);
    const {payload}=item,parameter=payload.theta.parameters[0];
    if(payload.epoch!==base.epoch||payload.globalStep!==base.globalStep||payload.theta.parameters.length!==1||
      parameter.layer!=='scalar'||parameter.id!=='w'||parameter.shape.join()!=='1'||
      canonicalJSON(payload.sampler.refs)!==canonicalJSON(refs)||payload.optimizerConfig.method!=='adamw'||
      payload.optimizer.moments['scalar/w']?.method!=='adamw'||!payload.bn.scalar){
      throw new CheckpointInputError('S14 analitik planı, scalar parametre veya sınır durumuyla uyumsuz.');
    }
    const inference=await createInferenceBundle({theta:payload.theta,bn:payload.bn,contract:payload.contract,
      policy:bundle.payload.policy,provenance:payload.provenance,reference:'S14/epoch/'+payload.epoch});
    if(signal?.aborted||start!==active||branch!==active.id)return false;
    fork({experiment:'resume'},'E14',item,inference);
    return true;
  }
  function outputPort(){
    const snapshot=active.history[active.latest];
    if(snapshot.state!=='Q08')return null;
    return freeze({...snapshot,id:active.config.experiment==='resume'?'bundle.resume':'bundle.frozen',
      envelope:file(),resume:active.config.experiment==='resume'?active.result.continued:null,
      batchPlan:active.config.experiment==='resume'?resumeBatchPlan(active.saved.payload):null});
  }
  fork(checkpointDefaults,'E01',resume);
  return freeze({frame,step,seek,select,follow,file,importFile,outputPort,
    configure:values=>fork(values,'E11',active.saved,active.inference),reset:()=>fork(active.config,'E15',active.saved,active.inference),
    branches:()=>archive.map(({id,latest})=>({id,latest}))});
}
