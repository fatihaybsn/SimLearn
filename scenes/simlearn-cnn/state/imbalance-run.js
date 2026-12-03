import scenarios from '../assets/scenarios.json' with {type:'json'};
import { focalPoint, ImbalanceInputError, inverseFrequency, naturalSupport, replacementSample } from '../engine/imbalance.js';
import { reduceLosses } from '../engine/cross-entropy.js';

const freeze=Object.freeze;
const {example_data:example}=scenarios.scenarios.find(({id})=>id==='S12');
const fixture=freeze(example.class_counts.flatMap((count,truth)=>Array.from({length:count},(_,i)=>freeze({
  sample_id:'S12:'+truth+':'+String(i).padStart(3,'0'),group_id:null,truth,
}))));
export const imbalanceDefaults=freeze({source:'s12',policy:'weighted_ce',seed:example.seed,draws:example.sampler_draws,p:.2,gamma:2,alpha:1});

export function createImbalanceRun(getSplit=()=>null){
  const archive=[];
  let active,view,cursor=null,selection=null;
  const current=()=>view.history[cursor??view.latest];
  function follow(){view=active;cursor=null;selection=null;}
  function fork(values,event_id){
    const config=freeze({...imbalanceDefaults,...values});
    const id='IMB-'+String(archive.length+1).padStart(3,'0');
    let result,error;
    const phases=['ready','support'];
    try{
      if(!['s12','linked'].includes(config.source)||!['unweighted','weighted_ce','weighted_sampler','focal_compare'].includes(config.policy)) {
        throw new ImbalanceInputError('Dengesizlik politikası geçersiz.');
      }
      const split=config.source==='linked'?getSplit()?.split:null;
      if(config.source==='linked'&&!split?.disjoint_verified) throw new ImbalanceInputError('O21 · Önce denetlenmiş O04 train split yayımlanmalı.');
      const rows=split?.members.train??fixture;
      const support=naturalSupport(rows);
      const weights=config.policy==='weighted_ce'?inverseFrequency(support.counts):null;
      const sampled=config.policy==='weighted_sampler'?replacementSample(rows,{draws:config.draws,seed:config.seed,domain:'O21'}):null;
      const diagnostic=['weighted_ce','unweighted'].includes(config.policy)&&config.source==='s12'?
        reduceLosses(example.unreduced_losses,{reduction:weights?'weighted':'mean',hardTargets:example.sample_targets,weights}):null;
      const focal=config.policy==='focal_compare'?focalPoint(config.p,config):null;
      const curve=focal?freeze([.01,.05,.1,.2,.4,.6,.8,.9,.99,1].map(p=>focalPoint(p,config))):null;
      result=freeze({support,weights,sampled,diagnostic,focal,curve,splitVersion:split?.split_version??null});
      if(weights) phases.push('weights');
      if(diagnostic) phases.push('contribution');
      if(sampled) phases.push('expectation','draws');
      if(focal) phases.push('focal');
    }catch(err){
      if(!(err instanceof ImbalanceInputError)) throw err;
      error=err.message;
    }
    const history=(error?['blocked']:[...phases,'publish']).map((type,index)=>freeze({
      type,index,op_id:'O21',scenario_id:'S12',branch_id:id,snapshot_id:id+'/'+index,event_id:index?'E03':event_id,
      provenance:config.source==='s12'?'S12 · Analitik train desteği':'O04 · Train üyeliği',
      state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03',
    }));
    active={id,config,result,error,history,latest:0};archive.push(active);follow();
  }
  function stale(){return active.config.source==='linked'&&!!active.result&&getSplit()?.split?.split_version!==active.result.splitVersion;}
  function step(expected){
    if(stale()||active.latest+1===active.history.length||expected!=null&&expected!==active.history[active.latest].snapshot_id)return false;
    active.latest++;
    return true;
  }
  function seek(index,id=view.id){
    const branch=archive.find(row=>row.id===id);
    if(!branch||!Number.isInteger(index)||index<0||index>branch.latest)return false;
    view=branch;cursor=index;selection=null;return true;
  }
  function select(i){if(!Number.isInteger(i)||i<0||i>=3||!view.result)return false;selection=i;return true;}
  function frame(){
    const snapshot=current(),historical=cursor!==null||view!==active,invalid=!historical&&stale();
    return freeze({snapshot,config:view.config,result:view.result,selection,historical,inspecting:historical,stale:invalid,
      error:invalid?'O04 train sürümü değişti. Yeni dal açın.':view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function port(kind){
    const snapshot=active.history[active.latest],result=active.result;
    if(snapshot.state!=='Q08'||stale()) return null;
    if(kind==='weights'&&result.weights) return freeze({...snapshot,id:'loss.weighted_policy',connection:'L056',
      source:active.config.source,splitVersion:result.splitVersion,weights:result.weights});
    if(kind==='sampler'&&result.sampled) return freeze({...snapshot,id:'batch.sampler_config',connection:'L057',
      replacement:true,splitVersion:result.splitVersion,draws:active.config.draws,seed:active.config.seed});
    return null;
  }
  fork(imbalanceDefaults,'E01');
  return freeze({frame,step,seek,select,follow,configure:values=>fork(values,'E11'),reset:()=>fork(active.config,'E15'),
    weightsPort:()=>port('weights'),samplerPort:()=>port('sampler'),branches:()=>archive.map(({id,latest})=>({id,latest}))});
}
