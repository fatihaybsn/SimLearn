import scenarios from '../assets/scenarios.json' with {type:'json'};
import { bootstrapGroups, collectionDraft, ErrorAnalysisInputError, joinErrorCell, sliceValue, summarizeSlice,
  sliceFields } from '../engine/error-analysis.js';

const freeze=Object.freeze;
const bootstrap=scenarios.scenarios.find(row=>row.id==='S13').example_data.bootstrap;
export const errorDefaults=freeze({field:'all',value:'all',minConfidence:0,metric:'accuracy',bootstrap:true});

export function createErrorRun(getRows=()=>null,getCell=()=>null){
  const archive=[];
  let active,view,cursor=null,selection=null;
  const current=()=>view.history[cursor??view.latest];
  function follow(){view=active;cursor=null;selection=null;}
  function fork(values,event,existing=null,capture=null){
    const config=freeze({...errorDefaults,...values}),id='ERR-'+String(archive.length+1).padStart(3,'0');
    let bound,result,error;
    try{
      const cell=existing?null:getCell();
      bound=existing??joinErrorCell(getRows(cell?.fingerprint),cell);
      const summary=summarizeSlice(bound,config);
      const boot=config.bootstrap&&summary.support?bootstrapGroups(summary.rows,{metric:config.metric,replicates:bootstrap.replicates,seed:bootstrap.seed}):null;
      result=freeze({summary,bootstrap:boot,capture});
    }catch(err){
      if(!(err instanceof ErrorAnalysisInputError))throw err;
      error=err.message;
    }
    const phases=error?['blocked']:capture?['ready','capture','publish']:['ready','cell','slice',...(result.bootstrap?['groups','interval']:[]),'publish'];
    const history=phases.map((type,index)=>freeze({type,index,op_id:type==='capture'?'O01':'O24',
      event_id:index?'E03':event,scenario_id:bound?.scenarioId??'S13',
      state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03',snapshot_id:id+'/'+index,branch_id:id,
      provenance:bound?.provenance??'protocol_fixture'}));
    active={id,config,bound,result,error,history,latest:0};archive.push(active);follow();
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
  function select(item){
    if(!view.result||!item)return false;
    const next={row:0,replicate:0,...selection,...item};
    if(!Number.isInteger(next.row)||next.row<0||next.row>=Math.max(1,view.result.summary.selected.length)||
      !Number.isInteger(next.replicate)||next.replicate<0||next.replicate>=Math.max(1,view.result.bootstrap?.replicates??0))return false;
    selection=freeze(next);return true;
  }
  function frame(){
    const snapshot=current(),historical=view!==active||cursor!==null;
    const fields=Object.fromEntries(sliceFields.map(name=>[name,freeze([...new Set(view.bound?.rows.map(row=>sliceValue(row,name))??[])].sort())]));
    return freeze({snapshot,config:view.config,result:view.result,bound:view.bound,fields:freeze(fields),selection,historical,inspecting:historical,
      error:view.error,totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function newCapture(){
    if(view!==active||cursor!==null||current().state!=='Q08'||!active.result?.summary.finding||active.result.capture)return false;
    const draft=collectionDraft(active.bound,active.result.summary,active.config);
    fork({...active.config,bootstrap:false},'E11',active.bound,draft);
    return true;
  }
  function outputPort(){
    const snapshot=active.history[active.latest];
    if(snapshot.state!=='Q08')return null;
    return freeze({...snapshot,id:active.result.capture?'task.capture_plan':'eval.errors',
      report:active.result,sourceFingerprint:active.bound.fingerprint,splitVersion:active.bound.splitVersion});
  }
  fork(errorDefaults,'E01');
  return freeze({frame,step,seek,select,follow,newCapture,outputPort,configure:values=>fork(values,'E11'),
    reset:()=>fork(active.config,'E15',active.bound,active.result?.capture),branches:()=>archive.map(({id,latest})=>({id,latest}))});
}
