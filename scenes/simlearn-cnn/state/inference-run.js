import scenarios from '../assets/scenarios.json' with {type:'json'};
import { createIntakeRun } from './intake-run.js';
import { splitDefaults } from './split-run.js';
import { runSplit } from '../engine/group-split.js';
import { deepSnapshot } from '../engine/validation.js';
import { executeLockedTest, inferRGB, InferenceInputError, lockTestProtocol, metricProtocol } from '../engine/inference.js';
import { decisionPolicy } from '../engine/calibration.js';
import { makeAnalyticFrame } from '../engine/rgb.js';
import { topology } from '../engine/backbone.js';
import { initializeWeights } from '../engine/neuron.js';

const freeze=Object.freeze;
const byId=Object.fromEntries(scenarios.scenarios.map(row=>[row.id,row]));
const s10=byId.S10.example_data,s13=byId.S13.example_data;
const intake=createIntakeRun();
while(intake.step()){}
const fixtureSplit=runSplit(intake.outputPort(),splitDefaults,'S01/S13-test-v1').output.split;
const fixtureMembers=fixtureSplit.members.test;
const byMember=new Map(fixtureMembers.map(row=>[row.sample_id,row]));
const fixtureRows=deepSnapshot(s13.test_records.map(({y_true,labelPhase,...row})=>{
  const member=byMember.get(row.sample_id);
  if(member?.truth!==y_true||member?.group_id!==row.group_id)throw new Error('S13 · S01 test üyeliği tutarsız.');
  return row;
}));
const fixtureScope=freeze({provenance:'protocol_fixture',protocolId:s10.bundle.protocol_id,weightsVersion:s10.bundle.weights_version,
  datasetVersion:fixtureSplit.dataset_version,splitVersion:fixtureSplit.split_version,recipeId:'S10/protocol-fixture/v1',
  classOrder:freeze([...s10.bundle.class_order]),metricProtocol:metricProtocol(),selectedEpoch:3,
  reference:freeze({...s10.test_predictions_ref})});
const defaultFixture={scope:fixtureScope,members:fixtureMembers,fixtureRows,policy:decisionPolicy(s10.bundle.T,s10.bundle.reject_threshold)};
const s02=byId.S02.initial_conditions.preprocess;
const recipe=freeze({id:'S02/analytic-inference/v1',size:s02.longest_edge,mode:'fit',
  padRGB:freeze([...s02.pad_rgb]),divisor:s02.scale_divisor,floor:s02.std_floor});
const singlePlan=topology(byId.S06.example_data.architecture,{resolution:recipe.size});
const analyticImage=makeAnalyticFrame(byId.S02.example_data.procedural_rgb_fixture);
const analyticInput=freeze({image:analyticImage,sample_id:'S02:procedural_rgb_fixture',sourceId:'S02/geometry',provenance:'analytic'});
const singleModel=freeze({plan:singlePlan,weights:initializeWeights(singlePlan.weights,{seed:17,version:'O22/analytic-seed17'}),
  recipe,stats:freeze({recipeId:recipe.id,mean:freeze([...s02.mean]),std:freeze([...s02.std]),origin:'S02:stats_fixture'})});
export const inferenceDefaults=freeze({source:'s13'});
const knownSources=['s13','s10','single','live'];

export function createInferenceRun({getSelection=()=>null,getLive=()=>null,publishReport=()=>{}}={}){
  const archive=[];
  let active,view,cursor=null,selection=null;
  const current=()=>view.history[cursor??view.latest];
  function follow(){view=active;cursor=null;selection=null;}
  function append(branch,type,state,event_id,op_id='O22'){
    const index=branch.history.length;
    branch.latest=index;
    branch.history.push(freeze({type,index,state,event_id,op_id,scenario_id:branch.scenario,
      snapshot_id:branch.id+'/'+index,branch_id:branch.id,provenance:branch.provenance,
      test_lock:branch.envelope?false:true}));
  }
  function fork(values,event,input=analyticInput){
    const config=freeze({...inferenceDefaults,...values}),id='INF-'+String(archive.length+1).padStart(3,'0');
    const selected=config.source==='s10'?getSelection():null;
    const live=config.source==='live'?getLive():null;
    const error=!knownSources.includes(config.source)?'O22 · Kaynak seçimi geçersiz.':
      config.source==='s10'&&!(selected?.id==='selection.best'&&selected.best.epoch===fixtureScope.selectedEpoch&&
        selected.best.snapshot.version===fixtureScope.weightsVersion)?'L058 · S10 / O19 epoch 3 seçimini yayımlayın.':
      config.source==='live'&&!live?'L058 · Aynı split ve reçeteye ait val seçimi, dondurulabilir model ve yerel test dosyaları gerekli.':null;
    const scenario={s13:'S13',s10:'S10',single:'S02',live:'S09'}[config.source];
    const provenance=config.source==='single'?input.provenance:config.source==='live'?'live':'protocol_fixture';
    active={id,config,error,scenario,provenance,selected,history:[],data:live??defaultFixture,input,
      latest:0,envelope:null,result:null,busy:false};
    append(active,error?'blocked':'ready',error?'Q01':'Q02',event,config.source==='single'?'O31':'O26');
    archive.push(active);follow();
  }
  const snapshot=()=>active.history[active.latest];
  const currentBranch=(branch,signal)=>branch===active&&!signal?.aborted;
  function step(expected){
    if(active.error||active.busy||expected!=null&&expected!==snapshot().snapshot_id)return false;
    const {source}=active.config,{type,state}=snapshot();
    if(source==='single'){
      const phases=[['O31','ready'],['O31','source'],['O05','prep'],['O28','forward'],['O14','decision'],['O22','publish']];
      const next=phases[active.latest+1];
      if(!next)return false;
      if(!active.result)active.result=inferRGB(active.input,singleModel,decisionPolicy());
      append(active,next[1],next[1]==='publish'?'Q08':'Q03','E03',next[0]);
      return true;
    }
    if(type==='ready'){append(active,'selection','Q05',source==='live'?'E03':'E10','O26');return true;}
    if(state!=='Q07')return false;
    const next={test:'record',record:'decision',decision:'truth',truth:'publish'}[type];
    append(active,next,next==='publish'?'Q08':'Q07',next==='publish'?'E09':'E03',next==='publish'?'O23':'O22');
    if(next==='publish')publishReport(outputPort());
    return true;
  }
  async function perform(branch,signal,work,commit){
    branch.busy=true;
    try{
      const result=await work();
      if(!currentBranch(branch,signal))return false;
      commit(result);return true;
    }finally{branch.busy=false;}
  }
  async function freezeTest(signal){
    if(cursor!==null||view!==active||snapshot().state!=='Q05'||active.busy)return false;
    const branch=active;
    const {scope,members,fixtureRows:fixtures,model,policy,policyDraft}=branch.data;
    if(branch.config.source==='s10'&&getSelection()?.snapshot_id!==branch.selected?.snapshot_id){
      throw new InferenceInputError('O19 seçimi değişti. Yeni çıkarım dalı açın.');
    }
    return perform(branch,signal,()=>lockTestProtocol(scope,members,{fixtureRows:fixtures,model,policy,policyDraft}),envelope=>{
      branch.envelope=envelope;
      append(branch,'sealed','Q06','E07','O26');
    });
  }
  async function startTest(signal){
    if(cursor!==null||view!==active||snapshot().state!=='Q06'||active.busy)return false;
    const branch=active,{scope,members,fixtureRows:fixtures,mutableState,resolve}=branch.data;
    return perform(branch,signal,()=>executeLockedTest(branch.envelope,{expectedFingerprint:branch.envelope.fingerprint,scope,
      members,fixtureRows:fixtures,mutableState,resolve:resolve?ref=>{
        if(!currentBranch(branch,signal))throw new InferenceInputError('O22 · Önceki test dalı kapandı.');
        return resolve(ref);
      }:null}),result=>{
      branch.result=freeze({...result,recordIds:freeze(result.rows.map(row=>row.sample_id))});
      append(branch,'test','Q07','E08');
    });
  }
  function seek(index,id=view.id){
    const branch=archive.find(row=>row.id===id);
    if(!branch||!Number.isInteger(index)||index<0||index>branch.latest)return false;
    view=branch;cursor=index;selection=null;return true;
  }
  function select(index){
    if(!['record','decision','truth','publish'].includes(current().type)||!Number.isInteger(index)||index<0||
      index>=(view.result?.rows?.length??0))return false;
    selection=index;return true;
  }
  function frame(){
    const snapshot=current(),historical=view!==active||cursor!==null,single=view.config.source==='single';
    const selectedRecord=single?null:view.result?.rows[selection??0]??null;
    const visibleRecord=['record','decision','truth','publish'].includes(snapshot.type)&&selectedRecord;
    const labelsVisible=['truth','publish'].includes(snapshot.type);
    let row=null;
    if(visibleRecord){
      const {y_true,correct,labelPhase,...predicted}=visibleRecord;
      row=freeze(labelsVisible?{...predicted,y_true,correct,labelPhase}:predicted);
    }
    return freeze({snapshot,config:view.config,row,selection,historical,inspecting:historical,busy:active.busy,
      envelope:snapshot.index>=2?view.envelope:null,scope:view.error?null:view.data.scope,error:view.error,
      recordIds:visibleRecord?view.result.recordIds:freeze([]),metrics:snapshot.state==='Q08'?view.result?.metrics:null,
      single:single&&snapshot.index>0?view.result:null,audit:snapshot.state==='Q08'?view.result?.audit:null,
      totalSteps:view.error?0:single?5:7,latestIndex:view.latest,activeBranch:active.id});
  }
  function outputPort(){
    if(snapshot().state!=='Q08'||!active.result?.rows)return null;
    return freeze({...snapshot(),...active.result,id:'eval.test_rows',connections:freeze(['L064','L065','L066'])});
  }
  function load(input,branch){
    if(branch!==active.id)return false;
    fork({source:'single'},'E11',input);return true;
  }
  fork(inferenceDefaults,'E01');
  return freeze({frame,step,freezeTest,startTest,seek,select,follow,outputPort,load,
    configure:values=>fork(values,'E11'),reset:()=>fork(active.config,'E15',active.input),
    branches:()=>archive.map(({id,latest})=>({id,latest}))});
}
