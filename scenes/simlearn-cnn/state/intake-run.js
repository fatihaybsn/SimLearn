import { prepareIntake } from './curation-contract.js';

export function createIntakeRun() {
  const runs=[];
  let active;
  let viewed;
  let cursor=null;
  let selected=null;
  const sessionId = globalThis.crypto.randomUUID();

  function fork(source,event_id='E11') {
    if (source && runs.some(({ data })=>data.version===source.dataset_version)) throw new Error('Yeni kayıt için benzersiz dataset_version gerekli.');
    const data=prepareIntake(source);
    const branch_id='S01-'+String(runs.length+1).padStart(3,'0');
    const base={ session_id:sessionId,branch_id,scenario_id:'S01',dataset_version:data.version,provenance:data.provenance };
    const operationSteps=[
      { op_id:'O01',type:'task',state:'Q03' },
      { op_id:'O02',type:'manifest',state:'Q03' },
    ];
    for (const sample of data.cases) {
      for (const item of sample.decision.trace) {
        operationSteps.push({ op_id:'O03',type:item.gate,case_id:sample.sample_id,check:item,state:'Q03' });
      }
    }
    operationSteps.push({ op_id:'O03',type:'publish',state:'Q08' });
    const history=[{ op_id:'O01',type:'ready',state:'Q02',event_id },...operationSteps].map((part,index)=>Object.freeze({
      ...base, ...part,event_id:index===0?event_id:'E03',snapshot_id:branch_id+'/'+index,index,
    }));
    active={ branch_id,data,history,latest:0 };
    runs.push(active);
    follow();
  }

  function follow() {
    viewed=active;
    cursor=null;
    selected=null;
  }
  function step(expected) {
    const current=active.history[active.latest];
    if (expected!=null && expected!==current.snapshot_id || active.latest===active.history.length-1) return false;
    active.latest++;
    return true;
  }
  function seek(index,branchId=viewed.branch_id) {
    const branch=runs.find((run)=>run.branch_id===branchId);
    if (!branch || !Number.isInteger(index) || index<0 || index>branch.latest) return false;
    viewed=branch;
    cursor=index;
    selected=null;
    return true;
  }
  function select(item) {
    const data=viewed.data;
    const exists=item?.kind==='group' ? data.groups.some(({ id })=>id===item.id)
      : item?.kind==='case' ? data.cases.some(({ sample_id })=>sample_id===item.id)
      : item?.kind==='probe' && !!data.probe;
    if (!exists) return false;
    selected=Object.freeze({ ...item });
    return true;
  }
  function frame() {
    const { data,history,latest }=viewed;
    const snapshot=history[cursor ?? latest];
    return Object.freeze({
      snapshot,data,selected,
      publishedCases:history.slice(0,snapshot.index+1).filter(({ type })=>type==='route').map(({ case_id })=>case_id),
      historical:cursor!=null || viewed!==active,inspecting:selected!=null || cursor!=null || viewed!==active,
      totalSteps:history.length-1,latestIndex:latest,activeBranch:active.branch_id,
    });
  }
  function outputPort() {
    if (active.history[active.latest].state!=='Q08') return null;
    return Object.freeze({ ...active.data.product, snapshot_id:active.history[active.latest].snapshot_id, group_probe:active.data.probe });
  }
  fork(null,'E01');
  return Object.freeze({
    frame,step,seek,select,follow,outputPort,
    branches:()=>runs.map(({ branch_id,latest })=>({ id:branch_id,latest })),
    configure:(source)=>fork(source,'E11'),reset:()=>fork(null,'E15'),
  });
}
