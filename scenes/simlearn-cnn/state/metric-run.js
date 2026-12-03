import scenarios from '../assets/scenarios.json' with {type:'json'};
import { classificationReport, MetricInputError, oneVsRestAt, oneVsRestCurve } from '../engine/metrics.js';

const freeze=Object.freeze;
const {example_data:source}=scenarios.scenarios.find(({id})=>id==='S13');
const records=freeze(source.test_records.map(row=>freeze({...row,logits:freeze([...row.logits]),
  p:freeze([...row.p]),slices:freeze({...row.slices})})));
const report=classificationReport(records);
const binary=freeze({labels:freeze([...source.ovr.y]),scores:freeze([...source.ovr.scores]),
  thresholds:freeze([...source.ovr.thresholds]),curve:oneVsRestCurve(source.ovr.y,source.ovr.scores)});
export const metricDefaults=freeze({experiment:'matrix'});

export function createMetricRun(getTestRows=()=>null){
  const archive=[];
  let active,view,cursor=null,selection=null;
  const current=()=>view.history[cursor??view.latest];
  function follow(){view=active;cursor=null;selection=null;}
  function fork(values,event_id){
    const config=freeze({...metricDefaults,...values}),id='MET-'+String(archive.length+1).padStart(3,'0');
    const input=config.experiment==='frozen'?getTestRows():null;
    const error=!['matrix','ovr','frozen'].includes(config.experiment)?'O23 deney ayarı geçersiz.':
      config.experiment==='frozen'&&!input?'L064 · O22 test raporu yayımlanmalı.':null;
    const result=error?null:freeze({report:input?.metrics??report,binary,records:input?.rows??records,
      fingerprint:input?.fingerprint??null,provenance:input?.provenance??'protocol_fixture'});
    const phases=error?['blocked']:config.experiment!=='ovr'?['ready','counts','class','summary','scores','publish']:
      ['ready','threshold','pr','roc','publish'];
    const history=phases.map((type,index)=>freeze({type,index,op_id:'O23',scenario_id:input?.scenario_id??'S13',
      provenance:config.experiment==='ovr'?'analytic':result?.provenance,
      branch_id:id,snapshot_id:id+'/'+index,event_id:index?'E03':event_id,
      state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03'}));
    active={id,config,error,result,history,latest:0};archive.push(active);follow();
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
    if(!item||view.error)return false;
    const next={truth:2,predicted:1,klass:2,threshold:binary.thresholds[0],row:0,...selection,...item};
    if(item.truth!=null||item.predicted!=null)next.row=0;
    if(![next.truth,next.predicted,next.klass].every(x=>Number.isInteger(x)&&x>=0&&x<3)||
      !Number.isFinite(next.threshold)||next.threshold<0||next.threshold>1||
      !Number.isInteger(next.row)||next.row<0||next.row>=Math.max(1,view.result.report.cells[next.truth][next.predicted].length))return false;
    selection=freeze(next);return true;
  }
  function frame(){
    const snapshot=current(),historical=cursor!==null||view!==active;
    return freeze({snapshot,config:view.config,result:view.result,selection,historical,inspecting:historical,
      error:view.error,totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function outputPort(){
    const snapshot=active.history[active.latest];
    if(snapshot.state!=='Q08'||active.config.experiment==='ovr')return null;
    const result=active.result;
    return freeze({...snapshot,id:'eval.metric_report',scope:active.config.experiment==='frozen'?'frozen':'fixture',
      report:result.report,records:result.records,fingerprint:result.fingerprint,protocol_id:result.records[0].protocol_id,
      weight_version:result.records[0].weights_version});
  }
  function cellPort(){
    const snapshot=current();
    if(view.config.experiment!=='frozen'||snapshot.state!=='Q08'||!view.result?.fingerprint)return null;
    const {truth,predicted,ids,record}=metricProbe(frame());
    return freeze({...snapshot,id:'eval.matrix',connection:'L067',truth,predicted,sampleIds:ids,
      selectedSample:record?.sample_id??null,protocolId:view.result.records[0].protocol_id,fingerprint:view.result.fingerprint});
  }
  fork(metricDefaults,'E01');
  return freeze({frame,step,seek,select,follow,outputPort,cellPort,
    configure:values=>fork(values,'E11'),reset:()=>fork(active.config,'E15'),
    branches:()=>archive.map(({id,latest})=>({id,latest}))});
}

export function metricProbe(frame){
  if(!frame.result)throw new MetricInputError('O23 izinin girdisi yok.');
  const {report,records}=frame.result;
  const {truth=2,predicted=1,klass=2,threshold=binary.thresholds[0],row=0}=frame.selection??{};
  const ids=report.cells[truth][predicted];
  return {truth,predicted,klass,threshold,row,ids,record:records.find(record=>record.sample_id===ids[row])??null,
    stats:report.classes[klass],binary:oneVsRestAt(binary.labels,binary.scores,threshold)};
}
