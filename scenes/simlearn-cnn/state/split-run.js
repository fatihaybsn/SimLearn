import mechanisms from '../assets/mechanisms.json' with {type:'json'};
import simulation from '../assets/simulation.json' with {type:'json'};
import { createIntakeRun } from './intake-run.js';
import { runSplit,SplitInputError } from '../engine/group-split.js';

const mechanism=mechanisms.mechanisms.find(({id})=>id==='M04');
const operation=simulation.operations.find(({id})=>id==='O04');
if (mechanism?.operation_ids[0]!==operation?.id) throw new Error('M04 ve O04 kaynak sözleşmesi eksik.');
export const splitDefaults=Object.freeze({
  source:'fixture',strategy:'fixture_quota',seed:mechanism.parameters.seed,weights:Object.freeze([]),
  isolation:'physical',holdoutField:'camera',holdoutValue:'',cutoff:'',calibration:0,k:5,fold:1,
});
const phases=Object.freeze(['ready','components','assign','audit','publish']);

function fixtureSource() {
  const run=createIntakeRun();
  while (run.step()) { /* Complete the upstream S01 reference independently. */ }
  return run.outputPort();
}

export function examineGroupProbe(probe,safe) {
  if (probe?.provenance!=='S01:leakage_probe' || probe.physical_part_ids?.length!==2 ||
    probe.proposed_split?.length!==2) throw new SplitInputError('S01 grup probu eksik.');
  const groups=probe.physical_part_ids;
  const lanes=safe?groups.map(()=>probe.proposed_split[1]):[...probe.proposed_split];
  const disjoint=new Set(lanes).size===1;
  return Object.freeze({groups, lanes:Object.freeze(lanes), disjoint, component_id:groups.slice().sort()[0]});
}

export function createSplitRun(getActivePort=()=>null) {
  const fixture=fixtureSource();
  const sessionId=globalThis.crypto.randomUUID();
  const branches=[];
  let active;
  let view;
  let cursor=null;
  let selected=null;
  function follow() {
    view=active;
    cursor=null;
    selected=null;
  }
  function fork(request,event_id) {
    const config=Object.freeze({...request,weights:Object.freeze([...request.weights])});
    const id='O04-'+String(branches.length+1).padStart(3,'0');
    const port=config.source==='intake'?getActivePort():fixture;
    let result=null,probe=null,error=null;
    try {
      if (config.strategy==='probe_unsafe' || config.strategy==='probe_safe') {
        if (config.source!=='fixture') throw new SplitInputError('P07 ↔ P12, S01 kaynak probuna aittir.');
        probe=examineGroupProbe(fixture.group_probe,config.strategy==='probe_safe');
      } else {
        result=runSplit(port,config,sessionId+'/'+id);
      }
    } catch (err) {
      if (!(err instanceof SplitInputError)) throw err;
      error=Object.freeze({message:err.message,ids:Object.freeze(err.ids.filter(Boolean))});
    }
    const history=(error?['blocked']:phases).map((type,index)=>Object.freeze({
      op_id:'O04',scenario_id:'S01',branch_id:id,dataset_version:port?.dataset_version??null,
      snapshot_id:id+'/'+index,index,type,event_id:index?'E03':event_id,
      state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03',
    }));
    active={id,config,result,probe,error,history,latest:0,port};
    branches.push(active);
    follow();
  }
  function step(expected) {
    if (expected!=null && active.history[active.latest].snapshot_id!==expected ||
      active.latest+1===active.history.length) return false;
    active.latest++;
    return true;
  }
  function seek(index,id=view.id) {
    const branch=branches.find((item)=>item.id===id);
    if (!branch || !Number.isInteger(index) || index<0 || index>branch.latest) return false;
    view=branch;
    cursor=index;
    selected=null;
    return true;
  }
  function select(item) {
    if (view.probe?.groups.includes(item) || view.result?.units.some((unit)=>unit.id===item)) {
      selected=item;
      return true;
    }
    return false;
  }
  function frame() {
    return Object.freeze({
      snapshot:view.history[cursor??view.latest], totalSteps:view.history.length-1,latestIndex:view.latest,
      config:view.config,result:view.result,probe:view.probe,error:view.error, selected,
      historical:view!==active || cursor!==null, inspecting:view!==active || cursor!==null || selected!==null,
      activeBranch:active.id, inputCount:view.port?.accepted.length??0,
    });
  }
  const published=branch=>branch.history[branch.latest].type==='publish'?branch.result?.output??null:null;
  function publishedSplit(version){
    const branch=branches.find(item=>item.result?.output?.split.split_version===version);
    return branch?published(branch)?.split??null:null;
  }
  fork(splitDefaults,'E01');
  return Object.freeze({
    frame,step,seek,select,follow,branches:()=>branches.map(({id,latest})=>({id,latest})),
    configure:(config)=>fork(config,'E11'),reset:()=>fork(active.config,'E15'),
    outputPort:()=>published(active),publishedSplit,
  });
}
