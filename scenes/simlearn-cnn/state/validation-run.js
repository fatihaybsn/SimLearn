import scenarios from '../assets/scenarios.json' with {type:'json'};
import { evaluateValidation, selectEpoch, ValidationInputError } from '../engine/validation.js';
import { BackboneInputError } from '../engine/backbone.js';
import { plateauRate } from '../engine/optimizer.js';

const freeze=Object.freeze;
const {example_data:example,initial_conditions:settings}=scenarios.scenarios.find(({id})=>id==='S10');
export const validationDefaults=freeze({source:'s10',purpose:'selection',epoch:1,minDelta:settings.min_delta,patience:settings.patience,continuation:false});

function replay(config){
  let previous=null,lr=null;
  const epochs=[];
  for(const row of example.epoch_records){
    if(previous?.stop)break;
    const snapshot=freeze({version:'fixture-epoch-'+row.epoch,epoch:row.epoch,provenance:'S10 protocol_fixture'});
    const report=freeze({...row,snapshot,purpose:'selection',readOnly:true});
    previous=selectEpoch(previous,report,config);
    lr=plateauRate(lr,{epoch:row.epoch,value:row.val_ce},{base:.1,patience:1,factor:.5});
    epochs.push(freeze({report,selection:previous,lr}));
  }
  return freeze({epochs:freeze(epochs),selection:previous,provenance:'protocol_fixture'});
}

function linked(config,getBackbone,getSplit,previous){
  const input=getBackbone(),split=getSplit();
  if(!input||input.splitVersion!==split?.split?.split_version||input.purpose!==config.purpose) {
    throw new ValidationInputError('O30 · O04 val ve O27/O28 aynı split ve seçim/kalibrasyon amacında yayımlanmalı.');
  }
  const report=evaluateValidation({...input,splitPort:split,epoch:config.epoch,purpose:config.purpose});
  if(config.continuation&&(config.purpose!=='selection'||!previous?.selection||previous.splitVersion!==input.splitVersion||
    previous.selection.minDelta!==config.minDelta||previous.selection.patience!==config.patience)) {
    throw new ValidationInputError('Önceki yayımlanan val seçimi, split ve seçim reçetesi devam etmeli.');
  }
  const selection=config.purpose==='selection'?selectEpoch(config.continuation?previous.selection:null,report,config):null;
  const lr=config.purpose==='selection'?plateauRate(config.continuation?previous.epochs.at(-1).lr:null,
    {epoch:report.epoch,value:report.val_ce},{base:.1}):null;
  return freeze({epochs:freeze([freeze({report,selection,lr})]),selection,provenance:'eval_no_grad',
    sourceId:input.sourceId,splitVersion:input.splitVersion});
}

export function createValidationRun(getBackbone=()=>null,getSplit=()=>null){
  const archive=[];
  let active,view,cursor=null,selection=null;
  const current=()=>view.history[cursor??view.latest];
  function follow(){view=active;cursor=null;selection=null;}
  function fork(values,event_id){
    const config=freeze({...validationDefaults,...values});
    const id='VAL-'+String(archive.length+1).padStart(3,'0');
    let result,error;
    try{
      if(!['s10','linked'].includes(config.source)||!['selection','calibration'].includes(config.purpose)||
        config.source==='s10'&&config.purpose!=='selection') throw new ValidationInputError('O30 kaynak veya val amacı geçersiz.');
      const previous=active?.history[active.latest].state==='Q05'?active.result:null;
      result=config.source==='s10'?replay(config):linked(config,getBackbone,getSplit,previous);
    }catch(err){if(!(err instanceof ValidationInputError||err instanceof BackboneInputError))throw err;error=err.message;}
    const steps=error?[['O30','blocked']]:[['O30','ready'],
      ...result.epochs.flatMap((row,i)=>row.selection?[['O30','val',i],['O19','select',i]]:[['O30','calibration',i]]),
      [result.selection?'O19':'O30','publish',result.epochs.length-1]];
    const history=steps.map(([op_id,type,operand],index)=>freeze({
      op_id,type,operand,index,scenario_id:config.source==='s10'?'S10':'S09',branch_id:id,snapshot_id:id+'/'+index,
      event_id:index===0?event_id:
        (type==='select'&&operand<result.epochs.length-1||type==='publish'&&result.selection)?'E06':
          config.source==='s10'&&index===1?'E10':'E03',
      state:error?'Q01':index===0?'Q02':type==='publish'?'Q05':'Q04',test_lock:true,provenance:result?.provenance??config.source,
    }));
    active={id,config,result,error,history,latest:0};archive.push(active);follow();
  }
  function stale(){
    return !!active.result?.sourceId&&(getBackbone()?.sourceId!==active.result.sourceId||
      getSplit()?.split?.split_version!==active.result.splitVersion);
  }
  function step(expected){
    if(stale()||active.latest+1===active.history.length||expected!=null&&expected!==active.history[active.latest].snapshot_id)return false;
    active.latest++;return true;
  }
  function seek(index,id=view.id){
    const branch=archive.find(row=>row.id===id);
    if(!branch||!Number.isInteger(index)||index<0||index>branch.latest)return false;
    view=branch;cursor=index;selection=null;return true;
  }
  function select(index){
    const available=current().operand;
    if(!Number.isInteger(index)||index<0||available==null||index>available)return false;
    selection=index;return true;
  }
  function frame(){
    const snapshot=current(),historical=cursor!==null||view!==active,invalid=!historical&&stale();
    return freeze({snapshot,config:view.config,result:view.result,selection,historical,inspecting:historical,stale:invalid,
      error:invalid?'Val split veya ağırlık snapshot’ı değişti. Yeni dal açın.':view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function outputPort(){
    const snapshot=active.history[active.latest],result=active.result;
    if(snapshot.state!=='Q05'||stale())return null;
    const {report,lr}=result.epochs.at(-1);
    if(!result.selection)return freeze({...snapshot,id:'selection.calibration_rows',connection:'L053',rows:report.rows,
      splitVersion:report.snapshot.splitVersion,recipeId:report.snapshot.recipeId,weightsVersion:report.snapshot.version,
      testLock:report.testLock});
    return freeze({...snapshot,id:'selection.best',best:result.selection.best,logs:result.selection.logs,
      stop:result.selection.stop,badEpochs:result.selection.badEpochs,valRows:report.rows??null,
      splitVersion:result.splitVersion??null,baseline:report.baseline??null,lr,test_lock:true});
  }
  function stopPort(){
    const out=outputPort();
    return out?.id==='selection.best'&&out.splitVersion?freeze({id:'control.stop',splitVersion:out.splitVersion,
      stop:out.stop,snapshot_id:out.snapshot_id}):null;
  }
  function selectedModel(splitVersion,recipeId){
    const branch=archive.findLast(row=>{
      const best=row.result?.selection?.best?.snapshot;
      return row.history[row.latest].state==='Q05'&&best?.splitVersion===splitVersion&&best?.recipeId===recipeId&&best?.weights;
    });
    return branch?.result.selection.best??null;
  }
  fork(validationDefaults,'E01');
  return freeze({frame,step,seek,select,follow,outputPort,stopPort,selectedModel,
    configure:values=>fork(values,'E11'),reset:()=>fork({...active.config,continuation:false},'E15'),
    branches:()=>archive.map(({id,latest})=>({id,latest}))});
}
