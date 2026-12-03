import scenarios from '../assets/scenarios.json' with {type:'json'};
import { calibratedLogits, calibrationReport, validationPolicyDraft,
  decisionPolicy, CalibrationInputError } from '../engine/calibration.js';
import { LossInputError } from '../engine/cross-entropy.js';

const freeze=Object.freeze;
const {temperature_demo:temperature,reliability_demo:reliability}=scenarios.scenarios.find(row=>row.id==='S13').example_data;
const probe=freeze(reliability.confidence.map((confidence,i)=>freeze({sample_id:'S13:confidence:'+(i+1),
  confidence,correct:reliability.correct[i]===1})));
export const calibrationDefaults=freeze({experiment:'temperature',temperature:temperature.temperatures[1],
  thresholdEnabled:true,threshold:reliability.reject_threshold,fit:true});

export function createCalibrationRun(getValidation=()=>null,getTestRows=()=>null){
  const archive=[];
  let active,view,cursor=null,selection=null;
  const current=()=>view.history[cursor??view.latest];
  function follow(){view=active;cursor=null;selection=null;}
  function fork(values,event){
    const config=freeze({...calibrationDefaults,...values}),id='CAL-'+String(archive.length+1).padStart(3,'0');
    const linked=config.experiment==='val',frozen=config.experiment==='frozen';
    const test=frozen?getTestRows():null;
    let error,result,source;
    try{
      if(!['temperature','reliability','val','frozen'].includes(config.experiment)||!(config.temperature>=.05&&config.temperature<=20)){
        throw new CalibrationInputError('O25 · Geçersiz deney veya temperature aralığı.');
      }
      const policy=decisionPolicy(config.temperature,config.thresholdEnabled?config.threshold:null);
      if(frozen){
        if(!test?.connections?.includes('L066')||!test.audit?.noGrad)throw new CalibrationInputError('L066 · O22 test raporu yayımlanmalı.');
        result=freeze({report:test.calibration,policy:test.policy,fingerprint:test.fingerprint});
      }else if(linked){
        source=getValidation();
        result=validationPolicyDraft(source,{...policy,fit:config.fit});
      }else if(config.experiment==='temperature'){
        result=freeze({before:calibratedLogits(temperature.logits,temperature.temperatures[0]),
          after:calibratedLogits(temperature.logits,policy.temperature)});
      }else{
        result=freeze({report:calibrationReport(probe,reliability.bin_edges,policy.rejectThreshold)});
      }
    }catch(err){
      if(!(err instanceof CalibrationInputError||err instanceof LossInputError))throw err;
      error=err.message;
    }
    const phases=error?['blocked']:frozen?['ready','bins','reject','publish']:linked?['ready','baseline','fit','bins','reject','publish']:
      config.experiment==='temperature'?['ready','logits','scale','softmax','publish']:['ready','samples','bins','reject','publish'];
    const history=phases.map((type,index)=>freeze({type,index,op_id:'O25',scenario_id:test?.scenario_id??(linked?'S09':'S13'),
      branch_id:id,snapshot_id:id+'/'+index,event_id:index===0?event:'E03',test_lock:!frozen,
      state:error?'Q01':index===0?'Q02':type==='publish'?(linked?'Q05':'Q08'):'Q03',
      provenance:test?.provenance??(linked?'val_calibration':'analytic')}));
    active={id,config,result,error,source,history,latest:0};archive.push(active);follow();
  }
  function stale(){return !!active.source&&getValidation()?.snapshot_id!==active.source.snapshot_id;}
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
    const phase=current().type;
    const show=view.config.experiment==='temperature'?['logits','scale','softmax','publish'].includes(phase):
      ['bins','reject','publish'].includes(phase);
    const count=view.result?.report?.bins.length??view.result?.after?.bins?.length??3;
    if(!show||!Number.isInteger(index)||index<0||index>=count)return false;
    selection=index;return true;
  }
  function frame(){
    const snapshot=current(),historical=view!==active||cursor!==null,invalid=!historical&&stale();
    return freeze({snapshot,config:view.config,result:view.result,selection,historical,inspecting:historical,stale:invalid,
      error:invalid?'O30 kalibrasyon girdisi değişti. Yeni O25 dalı açın.':view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function policyPort(){
    const snapshot=active.history[active.latest];
    if(snapshot.state!=='Q05'||stale())return null;
    return freeze({...snapshot,...active.result.draft,report:active.result.after});
  }
  fork(calibrationDefaults,'E01');
  return freeze({frame,step,seek,select,follow,policyPort,configure:values=>fork(values,values.experiment==='val'?'E12':'E11'),
    reset:()=>fork(active.config,'E15'),branches:()=>archive.map(({id,latest})=>({id,latest}))});
}
