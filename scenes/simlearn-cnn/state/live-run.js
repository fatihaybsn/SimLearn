import { calibratedLogits, calibrationReport, DEFAULT_BINS } from '../engine/calibration.js';
import { classificationReport } from '../engine/metrics.js';
import { deepSnapshot } from '../engine/validation.js';
import { analyticLiveInputs } from './live-data.js';

const freeze=Object.freeze;
export const liveDefaults=freeze({source:'analytic',model:'scratch'});

async function client(action,args={},signal){
  const response=await fetch('/simlearn-api',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({action,...args}),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(49000)]):AbortSignal.timeout(49000)});
  const contentType=response.headers.get('content-type');
  if(!contentType?.includes('application/json'))throw new Error('PyTorch köprüsü kapalı. Canlı giriş npm run start:live ile açılır.');
  const message=await response.json();
  if(!response.ok||message.error||!Object.hasOwn(message,'result'))throw new Error(message.error??'PyTorch köprüsü yanıt vermedi.');
  return message.result;
}

export const verifyTransferWeights=signal=>client('transfer_health',{},signal);

async function encoded(blob){
  const array=new Uint8Array(await blob.arrayBuffer());
  let payload='';
  for(let i=0;i<array.length;i+=0x8000)payload+=String.fromCharCode(...array.subarray(i,i+0x8000));
  return btoa(payload);
}

export function createLiveRun({notify=()=>{},getLocal=()=>null,rpc=client,publishReport=()=>{}}={}){
  const archive=[];
  let active,view,cursor=null,selection=null,disposed=false;
  function follow(){view=active;cursor=null;selection=null;}
  const current=()=>view.history[cursor??view.latest];
  function event(branch,type,state,snapshot=null,eventId='E03',opId='O29'){
    const index=branch.history.length;
    branch.latest=index;
    branch.history.push(freeze({type,index,state,event_id:eventId,op_id:opId,scenario_id:branch.config.model==='transfer'?'S11':'S09',
      branch_id:branch.id,snapshot_id:branch.id+'/'+index,provenance:branch.config.source,
      data:snapshot?deepSnapshot(snapshot):null}));
  }
  function release(branch){
    branch.controller.abort();
    if(branch.run)void rpc('close',{run:branch.run},AbortSignal.timeout(5000)).catch(()=>{});
  }
  function fork(values){
    if(active)release(active);
    const config=freeze({...liveDefaults,...values});
    active={config,id:'CPU-'+String(archive.length+1).padStart(3,'0'),history:[],latest:0,controller:new AbortController(),
      run:null,error:null,busy:false,candidate:null,data:null,report:null,progress:null,trace:null};
    event(active,'idle','Q01',null,archive.length?'E11':'E01','O31');
    archive.push(active);follow();
  }
  function activeBranch(branch){return !disposed&&branch===active&&!branch.controller.signal.aborted;}
  async function execute(branch,work,commit){
    if(!activeBranch(branch)||branch.busy)return false;
    branch.busy=true;branch.error=null;notify();
    try{
      const result=await work(branch.controller.signal);
      if(!activeBranch(branch))return false;
      commit(result);return true;
    }catch(error){
      if(activeBranch(branch))branch.error=error.message;
      return false;
    }finally{
      branch.busy=false;
      if(activeBranch(branch))notify();
    }
  }
  function start(values){
    if(disposed)return Promise.resolve(false);
    fork(values);
    const branch=active;
    return execute(branch,async signal=>{
      await rpc('health',{},signal);
      const inputs=branch.config.source==='analytic'?await analyticLiveInputs():getLocal();
      if(!inputs)throw new Error('O04 · Yerel veri ve doğrulanmış split gerekli.');
      signal.throwIfAborted();
      const {files,...request}=inputs;
      branch.members=new Map(Object.values(request.members).flat().map(row=>[row.sample_id,row]));
      branch.run=crypto.randomUUID().replaceAll('-','');
      await rpc('open',{...request,identity:branch.run,modelKind:branch.config.model},signal);
      const entries=[...files];
      for(let i=0;i<entries.length;i++){
        signal.throwIfAborted();
        const [sample,file]=entries[i];
        await rpc('image',{run:branch.run,sample,bytes:await encoded(file)},signal);
        branch.progress=freeze({loaded:i+1,total:entries.length});
        notify();
      }
      return rpc('ready',{run:branch.run},signal);
    },data=>{
      branch.data=deepSnapshot(data);
      event(branch,'ready','Q02',data,'E02','O02');
    });
  }
  function step(expected){
    const branch=active,data=branch.data;
    if(!data||branch.busy||!['train','validate','boundary'].includes(data.phase)||data.fingerprint||
      expected!=null&&expected!==active.history[active.latest].snapshot_id)return false;
    if(branch.candidate){
      const candidate=branch.candidate;
      void execute(branch,signal=>rpc('commit',{run:branch.run,expected:data.revision,token:candidate.token},signal),next=>{
        branch.candidate=null;
        branch.data=deepSnapshot(next);
        const val=next.trace.op_id==='O30';
        if(val){
          event(branch,'validation','Q05',next,'E06','O19');
        }else{
          event(branch,'commit','Q03',next,'E04','O29');
          if(next.phase==='validate')event(branch,'epoch','Q04',next,'E05','O29');
        }
      });
    }else{
      void execute(branch,signal=>rpc('prepare',{run:branch.run,expected:data.revision},signal),prepared=>{
        branch.candidate=deepSnapshot(prepared);
      });
    }
    return false;
  }
  function command(action,extra,commit,validate){
    const branch=active,data=branch.data;
    if(!data||view!==active||cursor!==null||!validate(data,branch))return Promise.resolve(false);
    return execute(branch,signal=>rpc(action,{run:branch.run,expected:data.revision,...extra},signal),commit);
  }
  function branchFrom(data,type,eventId,opId){
    const previous=active;
    active={...previous,id:'CPU-'+String(archive.length+1).padStart(3,'0'),history:[],latest:0,
      controller:new AbortController(),data:deepSnapshot(data),busy:false};
    previous.run=null;
    previous.controller.abort();
    archive.push(active);follow();event(active,type,'Q02',data,eventId,opId);notify();
  }
  const boundary=data=>['boundary','selected'].includes(data.phase);
  function seal(){
    return command('seal',{},data=>{
      active.data=deepSnapshot(data);event(active,'sealed','Q06',data,'E07','O26');
    },(data,branch)=>boundary(data)&&!data.fingerprint&&!branch.candidate);
  }
  function phaseTwo(){
    return command('phase_two',{},data=>branchFrom(data,'transfer-phase','E11','O20'),
      (data,branch)=>branch.config.model==='transfer'&&data.transferPhase===1&&boundary(data)&&!data.fingerprint&&!branch.candidate);
  }
  function test(){
    return command('test',{fingerprint:active.data?.fingerprint},result=>{
      const {contract,frozenWeightsVersion:weightVersion}=active.data;
      const protocolId=contract.splitVersion+'/'+(active.config.model==='transfer'?'s11':'s09')+'-cpu-v1';
      const rows=freeze(result.rows.map(row=>{
        const stored=active.members.get(row.sample_id);
        const score=calibratedLogits(row.logits,1);
        return deepSnapshot({...row,p:score.p,confidence:score.confidence,logProb:score.logProb,
          correct:row.y_pred===row.y_true,protocol_id:protocolId,weights_version:weightVersion,
          sourceId:stored?.sourceId??null,provenance:contract.provenance});
      }));
      active.report=deepSnapshot({...result,id:'eval.test_rows',rows,connections:['L064','L065','L066'],protocolId,
        splitVersion:contract.splitVersion,weightsVersion:weightVersion,metrics:classificationReport(rows),
        policy:{temperature:1,rejectThreshold:null},calibration:calibrationReport(rows,DEFAULT_BINS),
        audit:{...result.audit,labelsAfterDecision:true,support:rows.length}});
      event(active,'evaluated','Q07',active.data,'E08','O22');
      event(active,'test','Q08',active.data,'E09','O22');
      publishReport(outputPort());
    },(data,branch)=>!!data.fingerprint&&!branch.report);
  }
  async function save(){
    let envelope;
    await command('save',{},item=>{envelope=item;},(data,branch)=>boundary(data)&&!branch.candidate);
    return envelope??null;
  }
  function restore(envelope){
    return command('restore',{envelope},data=>branchFrom(data,'restore','E14','O26'),
      (data,branch)=>!data.fingerprint&&!branch.candidate);
  }
  function seek(index,id=view.id){
    const branch=archive.find(row=>row.id===id);
    if(!branch||!Number.isInteger(index)||index<0||index>branch.latest)return false;
    view=branch;cursor=index;selection=null;return true;
  }
  function select(index){
    const layers=current().data?.trace?.layers;
    if(!Number.isInteger(index)||index<0||index>=Math.max(0,layers?.length??0))return false;
    selection=index;return true;
  }
  function frame(){
    const snapshot=current(),historical=view!==active||cursor!==null;
    return freeze({snapshot,config:view.config,selection,historical,inspecting:historical,error:historical?null:view.error,
      progress:view.progress,busy:!historical&&active.busy,prepared:!historical&&!!active.candidate,
      report:snapshot.type==='test'?view.report:null,totalSteps:Math.max(view.latest,snapshot.data?.batchCount??0),
      latestIndex:view.latest,activeBranch:active.id});
  }
  function outputPort(){
    const row=active.history[active.latest];
    if(row.state!=='Q08'||!active.report)return null;
    return freeze({...row,...active.report});
  }
  fork(liveDefaults);
  return freeze({frame,start,seal,test,save,restore,phaseTwo,follow,seek,step,select,outputPort,
    reset:()=>start(active.config),branches:()=>archive.map(({id,latest})=>({id,latest})),
    dispose(){disposed=true;release(active);}});
}
