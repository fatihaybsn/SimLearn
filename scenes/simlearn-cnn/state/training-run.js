import scenarios from '../assets/scenarios.json' with {type:'json'};
import { appendMicro, commitWindow, makeEpochPlan, mergeLossStats, openWindow, prepareCommit, regularizeHead,
  trainingState, TrainingInputError } from '../engine/training.js';
import { OptimizerInputError } from '../engine/optimizer.js';
import { ImbalanceInputError } from '../engine/imbalance.js';
import { affine } from '../engine/neuron.js';
import { crossEntropy } from '../engine/cross-entropy.js';
import { dropoutBackward } from '../engine/backward.js';
import { createSplitRun } from './split-run.js';
import { createOptimizerRun } from './optimizer-run.js';

const freeze=Object.freeze;
const {example_data:S09}=scenarios.scenarios.find(({id})=>id==='S09');
const {optimizer:microRecipe}=scenarios.scenarios.find(({id})=>id==='S07').example_data;
const curves=freeze(scenarios.scenarios.find(({id})=>id==='S10').example_data.epoch_records.map(row=>freeze({...row})));
const fixture=S09.demonstration_fixtures,settings=S09.training_config;
const split=createSplitRun();
while(split.step()) {}
const referenceSplit=split.outputPort();
const optimizer=createOptimizerRun();
optimizer.configure({experiment:'micro'});
const referenceStep=optimizer.frame().result;

export const trainingDefaults=freeze({experiment:'epoch',source:'fixture',seed:settings.seed,epoch:1,batchSize:settings.batch_size,
  accumulation:settings.accumulation,dropLast:settings.drop_last,batchIndex:0,sampler:'natural',honorStop:false,mode:'train',
  probability:fixture.dropout.p,smoothing:.1,failFirst:false});

const exampleLoss=freeze(fixture.batch_reduction.loss_means.map((mean,i)=>freeze({
  denominator:fixture.batch_reduction.sizes[i],numerator:fixture.batch_reduction.sizes[i]*mean,mean,
})));

function regularization(config,getBackbone) {
  const linked=config.source==='linked';
  const source=linked?getBackbone():null;
  if (linked&&(source?.id!=='fwd.gap'||source.mode!==config.mode)) {
    throw new TrainingInputError('L034 · Yayımlanan O28 GAP portu aynı model modunda olmalı.');
  }
  const x=source?.gap??freeze({shape:freeze([1,fixture.dropout.x.length]),values:freeze([...fixture.dropout.x])});
  const target=source?source.targets:[1];
  const drop=regularizeHead(x,{mode:config.mode,probability:config.probability,seed:config.seed,domain:(source?.snapshot_id??'S09')+'/O18',
    mask:linked?null:fixture.dropout.mask,targets:target,smoothing:config.smoothing});
  const dx=config.mode==='train'?dropoutBackward(drop.dropout,Array(x.values.length).fill(1)):null;
  const heads=source?freeze(source.head.map((trace,n)=>affine(drop.headInput.values.slice(n*x.shape[1],(n+1)*x.shape[1]),
    trace.rows.map(row=>row.terms.map(term=>term.weight)),trace.rows.map(row=>row.bias),source.weight_version))):null;
  const loss=heads?crossEntropy({id:'fwd.logits',shape:[x.shape[0],3],values:heads.flatMap(row=>row.logits)},
    {targets:drop.targets,train:config.mode==='train'}):null;
  return freeze({x,drop,dx,source,heads,loss});
}

function transaction(config,id) {
  const {initial,gradient}=referenceStep;
  const plan=freeze({id:'S07/reference/O15',windows:freeze([freeze({id:id+'/window/0',micros:freeze([0])})]),epoch:1});
  const model=trainingState(initial,{plan});
  const loss=gradient.loss_port.total;
  const micro=freeze({id:'S07/sample/0',weightVersion:initial.version,batchIndex:0,loss,
    gradients:freeze(gradient.gradients.map(row=>freeze({layer:row.layer,id:row.id,frozen:row.frozen,
      numerator:row.update?freeze({shape:row.update.shape,values:freeze(row.update.values.map(value=>value*loss.denominator))}):null})))});
  const window=appendMicro(openWindow(model),micro);
  const recipe={method:microRecipe.kind.toLowerCase(),lr:microRecipe.lr,weightDecay:microRecipe.weight_decay};
  let failure=null;
  if(config.failFirst){
    try {prepareCommit(window,{...recipe,lr:-1},id+'/theta');}
    catch(error){if(!(error instanceof OptimizerInputError)) throw error;failure=error.message;}
  }
  const draft=prepareCommit(window,recipe,id+'/theta');
  const committed=commitWindow(model,draft);
  return freeze({model,window,draft,committed,failure});
}

export function createTrainingRun(getSplit=()=>null,getBackbone=()=>null,getSampler=()=>null,getStop=()=>null){
  const archive=[];
  let active,view,cursor=null,selection=null;
  const current=()=>view.history[cursor??view.latest];
  function follow(){view=active;cursor=null;selection=null;}
  function fork(values,event_id){
    const config=freeze({...trainingDefaults,...values}),id='TRAIN-'+String(archive.length+1).padStart(3,'0');
    let result,error;
    const steps=[['O15','ready']];
    try{
      if(!['epoch','dropout','transaction','curves'].includes(config.experiment)||!['fixture','linked'].includes(config.source)) {
        throw new TrainingInputError('Eğitim deney ayarı geçersiz.');
      }
      if(config.experiment==='epoch'){
        const source=config.source==='linked'?getSplit():referenceSplit;
        const control=config.honorStop?getStop():null;
        if(config.honorStop&&(!control||control.splitVersion!==source?.split?.split_version)) {
          throw new TrainingInputError('L054 · Aynı split için O19 seçim sinyali bekleniyor.');
        }
        if(control?.stop)throw new TrainingInputError('L054 · O19 durdurdu. Yeni epoch açılmadı.');
        const sampler=config.sampler==='o21'?getSampler():null;
        if(config.sampler==='o21'&&!sampler) throw new TrainingInputError('L057 · O21 replacement planı yayımlanmalı.');
        const plan=makeEpochPlan(source,{...config,sampler});
        if(!plan.batches[config.batchIndex]) throw new TrainingInputError('Yayımlanacak batch numarası plan dışında.');
        result=freeze({plan,source,control,exampleLoss,total:mergeLossStats(exampleLoss)});
        steps.push(['O15','order'],['O15','batch'],['O15','micro'],['O29','reduce'],['O15','publish']);
      } else if(config.experiment==='dropout'){
        result=regularization(config,getBackbone);
        steps[0]=['O18','ready'];
        steps.push(['O18','mask'],['O18','target'],...(result.dx?[['O16','drop-backward']]:[]),
          ...(result.heads?[['O07','head']]:[]),['O18','publish']);
      } else if(config.experiment==='curves') {
        result=freeze({curves});
        steps[0]=['O18','ready'];
        steps.push(...curves.map((_,i)=>['O18','epoch-loss',i]),['O18','publish']);
      } else {
        result=transaction(config,id);
        steps[0]=['O29','ready'];
        steps.push(['O29','contribute'],...(result.failure?[['O17','retry']]:[]),['O17','draft'],['O29','commit'],['O29','publish']);
      }
    }catch(err){
      if(!(err instanceof TrainingInputError||err instanceof OptimizerInputError||err instanceof ImbalanceInputError)) throw err;
      error=err.message;
    }
    const history=(error?[[steps[0][0],'blocked']]:steps).map(([op_id,type,operand],index)=>{
      const committed=!!result?.committed&&['commit','publish'].includes(type);
      return freeze({
        op_id,type,index,operand,scenario_id:config.experiment==='transaction'?'S07':config.experiment==='curves'?'S10':'S09',branch_id:id,snapshot_id:id+'/'+index,
        event_id:type==='commit'?'E04':index?'E03':event_id,state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03',
        weight_version:(committed?result.committed:result?.model)?.theta.version??null,
        gradient_id:committed?result.draft.candidate.gradient_id:null,
        update_id:committed?result.window.window.id:null,
        provenance:config.experiment==='epoch'?'O04 train üyeliği':config.experiment==='transaction'?'S07 analitik commit':
          config.experiment==='curves'?'Temsili epoch kaydı':result?.source?.provenance??'S09 dropout probu',
      });
    });
    active={id,config,result,error,history,latest:0};archive.push(active);follow();
  }
  function stale(){
    const {config,result}=active;
    if(config.source!=='linked'||!result) return false;
    if(config.experiment==='epoch') return getSplit()?.split?.split_version!==result.plan.splitVersion||
      !!result.plan.samplerSnapshot&&getSampler()?.snapshot_id!==result.plan.samplerSnapshot||
      !!result.control&&getStop()?.snapshot_id!==result.control.snapshot_id;
    if(config.experiment==='dropout') return getBackbone()?.snapshot_id!==result.source?.snapshot_id;
    return false;
  }
  function step(expected){
    if(stale()||active.latest+1===active.history.length||
      expected!=null&&expected!==active.history[active.latest].snapshot_id) return false;
    active.latest++;return true;
  }
  function seek(index,id=view.id){
    const branch=archive.find(row=>row.id===id);
    if(!branch||!Number.isInteger(index)||index<0||index>branch.latest) return false;
    view=branch;cursor=index;selection=null;return true;
  }
  function select(item){
    const {result}=view;
    const count=result?.plan?.batches.length??result?.x?.shape[0]??(result?.curves?seenEpochs(result,current()):0);
    if(!Number.isInteger(item)||item<0||item>=count) return false;
    selection=item;return true;
  }
  function frame(){
    const snapshot=current(),historical=cursor!==null||view!==active,invalid=!historical&&stale();
    return freeze({snapshot,result:view.result,config:view.config,selection,historical,inspecting:historical,stale:invalid,
      error:invalid?'Kaynak O04 veya O28 revizyonu değişti. Güncel girişle yeni dal açın.':view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function batchPort(){
    const snapshot=active.history[active.latest],plan=active.result?.plan;
    if(!plan||snapshot.state!=='Q08'||stale()) return null;
    const batch=plan.batches[active.config.batchIndex];
    return freeze({...snapshot,id:'batch.sample_refs',planId:plan.id,splitVersion:plan.splitVersion,epoch:plan.epoch,seed:plan.seed,
      samplerSnapshot:plan.samplerSnapshot,batch});
  }
  function regularizationPort(){
    const snapshot=active.history[active.latest],result=active.result;
    if(!result?.drop||snapshot.state!=='Q08'||stale()) return null;
    return freeze({...snapshot,id:'fwd.head_input',connection:'L035',...result.drop,source_snapshot_id:result.source?.snapshot_id??null});
  }
  function transactionPort(){
    const snapshot=active.history.find(row=>row.type==='commit');
    if(!snapshot||active.latest<snapshot.index) return null;
    return freeze({...snapshot,id:'batch.epoch_summary',state:active.result.committed});
  }
  fork(trainingDefaults,'E01');
  return freeze({frame,step,seek,select,follow,batchPort,regularizationPort,transactionPort,
    configure:values=>fork(values,'E11'),reset:()=>fork(active.config,'E15'),
    branches:()=>archive.map(({id,latest})=>({id,latest}))});
}

export function seenEpochs(result,snapshot){
  return snapshot.type==='publish'?result.curves.length:(snapshot.operand??-1)+1;
}
