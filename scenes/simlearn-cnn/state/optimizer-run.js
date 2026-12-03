import scenarios from '../assets/scenarios.json' with {type:'json'};
import { commitUpdate, createOptimizerState, OptimizerInputError, optimizerKinds, plateauRate, proposeUpdate, scheduledRate } from '../engine/optimizer.js';
import { createCorrelation } from '../engine/correlation.js';
import { activateTensor, affine } from '../engine/neuron.js';
import { spatialMeanFeatures } from '../engine/pooling.js';
import { crossEntropy } from '../engine/cross-entropy.js';
import { createBackwardRun } from './backward-run.js';
import { microConvolution } from './neuron-run.js';

const freeze=Object.freeze;
const {S07,S08,S10}=Object.fromEntries(scenarios.scenarios.map(row=>[row.id,row]));
const data=S08.example_data;
const source=createBackwardRun();
while(source.step()) {}
const ground=freeze({...source.outputPort(),snapshot_id:'S07/reference/O16'});
export const optimizerDefaults=freeze({experiment:'moments',source:'reference',method:'sgd',lr:data.lr,
  weightDecay:S07.example_data.optimizer.weight_decay,scheduler:'linear_cosine',unit:'step',valSource:'s10'});
const options={momentum:data.momentum,beta1:data.betas[0],beta2:data.betas[1],epsilon:data.epsilon};

function scalarUpdate(sequence,method,lr,weightDecay=0) {
  let state=createOptimizerState([{layer:'scalar',id:'w',shape:[1],values:[data.initial_weight],decay:true}],'scalar/0');
  return freeze(sequence.map((g,i)=>{
    const grad=typeof g==='function'?g(state.parameters[0].values[0]):g;
    const derivative={id:'bwd.grads',weight_version:state.version,snapshot_id:'scalar/gradient/'+i,gradients:[
      {layer:'scalar',id:'w',update:{shape:[1],values:[grad]}},
    ]};
    const candidate=proposeUpdate(state,derivative,{...options,method,lr,weightDecay},'scalar/'+(i+1));
    state=commitUpdate(state,candidate);
    return candidate.traces[0].records[0];
  }));
}

function schedules(config,logs) {
  if (config.scheduler==='plateau') {
    let state=null;
    return freeze((logs??S10.example_data.epoch_records).map(row=>{
      state=plateauRate(state,{epoch:row.epoch,value:row.val_ce},{base:config.lr,patience:1,factor:.5});
      return state;
    }));
  }
  return freeze(Array.from({length:7},(_,index)=>scheduledRate({kind:config.scheduler,unit:config.unit,
    base:config.lr,index,warmup:2,total:6,minimum:config.lr*.1})));
}

function addressTensor(shape,get) {
  const values=[];
  for(let a=0;a<shape[0];a++) for(let b=0;b<shape[1];b++) {
    for(let h=0;h<shape[2];h++) for(let w=0;w<shape[3];w++) values.push(get(a,b,h,w));
  }
  return {shape,values};
}

function microStep(gradient,config,id) {
  const port=gradient?.loss_port;
  const old=port?.forward;
  const dense=old?.affine_trace;
  if (gradient?.id!=='bwd.grads'||port?.scenario_id!=='S07'||!dense||old.weight_version!==gradient.weight_version) {
    throw new OptimizerInputError('L043 · Yayımlanan S07 gradyanları ve aynı O07/O09 θ sürümü gerekli.');
  }
  const engine=microConvolution();
  const input=addressTensor(engine.inputShape,engine.inputAt);
  const kernel=addressTensor(engine.kernelShape,engine.weightAt);
  const initial=createOptimizerState([
    {layer:'head',id:'W',shape:[3,2],values:dense.rows.flatMap(row=>row.terms.map(term=>term.weight)),decay:true},
    {layer:'head',id:'c',shape:[3],values:dense.rows.map(row=>row.bias),decay:false},
    {layer:'conv1',id:'K',...kernel,decay:true},
    {layer:'conv1',id:'b',shape:[2],values:[0,1].map(f=>engine.window([0,f,0,0]).bias),decay:false},
  ],gradient.weight_version);
  const candidate=proposeUpdate(initial,gradient,{...options,...config},id+'/theta');
  const next=commitUpdate(initial,candidate);
  const params=Object.fromEntries(next.parameters.map(row=>[row.id,row]));
  const conv=createCorrelation({X:input,K:params.K,bias:params.b.values});
  const Z=freeze(Array.from(conv.evaluate()));
  const activation=activateTensor({shape:conv.shape,values:Z},'relu');
  const h=freeze(spatialMeanFeatures(activation).map(row=>row.mean));
  const updated=affine(h,[0,2,4].map(start=>params.W.values.slice(start,start+2)),params.c.values,next.version);
  const reduced=port.total.reduction;
  const original=port.rows[0];
  const hard=original.hardTarget!==null;
  const target={kind:hard?'hard':'soft',values:[hard?original.hardTarget:original.target]};
  const weights=reduced==='weighted'?[0,1,2].map(k=>k===original.hardTarget?port.total.sampleWeights[0]:1):null;
  const loss=crossEntropy({id:'fwd.logits',shape:[1,3],values:updated.logits},{targets:target,weights,reduction:reduced});
  return freeze({gradient,initial,candidate,next,h,Z,activation,updated,loss,original,params:freeze(params)});
}

export function createOptimizerRun(getBackward=()=>null,getSelection=()=>null) {
  const archive=[];
  let active,view,cursor=null,selection=null;
  const current=()=>view.history[cursor??view.latest];
  function follow(){view=active;cursor=null;selection=null;}
  function fork(values,event_id) {
    const config=freeze({...optimizerDefaults,...values});
    const id='OPT-'+String(archive.length+1).padStart(3,'0');
    const steps=[['ready']];
    let result,error;
    try {
      if (!['moments','quadratic','schedule','micro'].includes(config.experiment)||!['reference','linked'].includes(config.source)) {
        throw new OptimizerInputError('Optimizer deney ayarı geçersiz.');
      }
      if (config.experiment==='moments') {
        result=freeze({moments:freeze(Object.fromEntries(optimizerKinds.map(method=>[method,scalarUpdate(data.gradient_sequence,
          method,data.lr,method==='adamw'?data.adamw_decay:0)])))});
        steps.push(['gradient',0],['moments',0],['delta',0],['delta',1]);
      } else if (config.experiment==='quadratic') {
        result=freeze({quadratic:freeze(data.quadratic_lrs.map(lr=>freeze({lr,
          steps:scalarUpdate(Array.from({length:data.steps},()=>w=>w),'sgd',lr)})))});
        steps.push(...Array.from({length:data.steps},(_,i)=>['quadratic',i]));
      } else if (config.experiment==='schedule') {
        const selection=config.scheduler==='plateau'&&config.valSource==='o19'?getSelection():null;
        if(config.scheduler==='plateau'&&config.valSource==='o19'&&!selection?.logs?.length) {
          throw new OptimizerInputError('L055 · O19 val ölçüm kaydı yayımlanmalı.');
        }
        result=freeze({schedule:schedules(config,selection?.logs),valSnapshot:selection?.snapshot_id??null});
        steps.push(...result.schedule.map((_,i)=>['schedule',i]));
      } else {
        result=microStep(config.source==='linked'?getBackward():ground,config,id);
        steps.push(['gradient'],['draft'],['commit'],['forward'],['loss']);
      }
    } catch (failure) {
      if (!(failure instanceof OptimizerInputError)) throw failure;
      error=failure.message;
    }
    const rows=(error?[['blocked']]:[...steps,['publish']]).map(([type,operand],index)=>{
      const committed=!!result?.next&&['commit','forward','loss','publish'].includes(type);
      return freeze({
        type,index,operand,op_id:'O17',scenario_id:config.experiment==='micro'?'S07':config.scheduler==='plateau'&&config.experiment==='schedule'?'S10':'S08',
        branch_id:id,snapshot_id:id+'/'+index,event_id:type==='commit'?'E04':index?'E03':event_id,
        source_snapshot_id:result?.gradient?.snapshot_id??null,
        weight_version:(committed?result.next:result?.initial)?.version??null,
        gradient_id:committed?result.candidate.gradient_id:null,
        update_id:committed?result.next.version:null,
        state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03',
      });
    });
    active={id,result,config,error,history:rows,latest:0};archive.push(active);follow();
  }
  function stale() {return active.config.experiment==='micro'&&active.config.source==='linked'&&
    !!active.result&&getBackward()?.snapshot_id!==active.result.gradient.snapshot_id||
    !!active.result?.valSnapshot&&getSelection()?.snapshot_id!==active.result.valSnapshot;}
  function step(expected) {
    if(stale()||active.latest+1===active.history.length||
      expected!=null&&expected!==active.history[active.latest].snapshot_id) return false;
    active.latest++;return true;
  }
  function seek(index,id=view.id){
    const branch=archive.find(row=>row.id===id);
    if(!branch||!Number.isInteger(index)||index<0||index>branch.latest) return false;
    view=branch;cursor=index;selection=null;return true;
  }
  function select(item) {
    const result=view.result;
    if (!item||!result) return false;
    if (result.moments&&!optimizerKinds.includes(item.method)) return false;
    if (result.quadratic&&(!Number.isInteger(item.index)||item.index<0||item.index>=result.quadratic.length)) return false;
    if (result.next) {
      const row=result.candidate.traces.find(row=>row.id===item.param);
      if (!row||!Number.isInteger(item.index)||item.index<0||item.index>=result.params[item.param].values.length) return false;
    }
    if (result.schedule) return false;
    selection=freeze({...item});return true;
  }
  function frame(){
    const snapshot=current(),historical=cursor!==null||view!==active,invalid=!historical&&stale();
    return freeze({snapshot,config:view.config,result:view.result,selection,historical,inspecting:historical,stale:invalid,
      error:invalid?(view.result.valSnapshot?'L055 · Val kaydı değişti. Yeni dal açın.':
        'L043 · Gradyan sürümü değişti. Yeni dal açın.'):view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function outputPort(){
    const {result}=active;
    const snapshot=active.history.find(row=>row.type==='commit');
    if(!result?.next||!snapshot||active.latest<snapshot.index||stale()) return null;
    return freeze({...snapshot,id:'weights.theta',connection:'L045',weights:result.next});
  }
  fork(optimizerDefaults,'E01');
  return freeze({frame,step,seek,select,follow,outputPort,
    configure:values=>fork(values,'E11'),reset:()=>fork(active.config,'E15'),
    branches:()=>archive.map(({id,latest})=>({id,latest}))});
}
