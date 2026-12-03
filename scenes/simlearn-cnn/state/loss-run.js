import scenarios from '../assets/scenarios.json' with {type:'json'};
import { createNeuronRun, neuronDefaults } from './neuron-run.js';
import { crossEntropy, LossInputError, reduceLosses, smoothedTarget } from '../engine/cross-entropy.js';

const freeze=Object.freeze;
const S12=scenarios.scenarios.find(({id})=>id==='S12').example_data;
const samples=S12.class_counts.reduce((sum,n)=>sum+n,0);
const classWeights=freeze(S12.class_counts.map(n=>samples/(S12.class_counts.length*n)));
const sourceHead=createNeuronRun();
sourceHead.configure({...neuronDefaults,experiment:'head'});
while (sourceHead.step()) {}
const reference=freeze({...sourceHead.outputPort(),snapshot_id:'S07/reference/O07'});
export const lossDefaults=freeze({source:'s07',target:'hard',epsilon:.1,reduction:'mean',mode:'train',
  z0:1000,z1:1000,z2:999,truth:1,weightSource:'s12'});

export function createLossRun(getHead=()=>null,getBackbone=()=>null,getWeights=()=>null) {
  const archive=[];
  let active,view,cursor=null,selection=null;
  const current=()=>view.history[cursor??view.latest];
  function follow() {view=active;cursor=null;selection=null;}
  const linked=config=>config.source==='head'?getHead():config.source==='backbone'?getBackbone():null;
  function fork(values,event_id) {
    const config=freeze({...lossDefaults,...values});
    const id='CE-'+String(archive.length+1).padStart(3,'0');
    const steps=['ready'];
    let result,error;
    try {
      if (!['s07','head','backbone','s12','probe'].includes(config.source)||
        !['hard','soft','none'].includes(config.target)||!['train','eval'].includes(config.mode)) throw new LossInputError('O14 deney ayarı geçersiz.');
      const weighted=config.reduction==='weighted'&&(config.source==='s12'||config.target!=='none');
      const policy=weighted&&config.weightSource==='o21'?getWeights():null;
      if(weighted&&config.weightSource==='o21'&&!policy) throw new LossInputError('L056 · O21 ağırlıklı CE politikasını yayımlayın.');
      const chosenWeights=weighted?(policy?.weights??classWeights):null;
      if (config.source==='s12') {
        if(policy&&policy.source!=='s12') throw new LossInputError('L056 · S12 reduction probu S12 ağırlık kökeni ister.');
        const losses=freeze([...S12.unreduced_losses]);
        const targets=freeze([...S12.sample_targets]);
        const total=reduceLosses(losses,{reduction:config.reduction,weights:chosenWeights,hardTargets:targets});
        result=freeze({total,losses,targets,rows:null,policy,scenario:'S12',origin:'S12 · Analitik unreduced loss'});
        steps.push('loss','reduce');
      } else {
        const port=config.source==='s07'?reference:config.source==='probe'?freeze({id:'fwd.logits',shape:freeze([1,3]),
          targets:freeze([config.truth]),values:freeze([config.z0,config.z1,config.z2]),scenario_id:'S07',snapshot_id:id+'/probe'}):linked(config);
        if (!port) throw new LossInputError('L038 · Seçilen O07 başlığı logitleri yayımlamalı.');
        if (port.shape?.[1]!==3) throw new LossInputError('O14 S06/S07 sınıf sırası üç logit bekler.');
        if(weighted&&port.sampler_snapshot) throw new LossInputError('Replacement ve ağırlıklı loss ayrı deneylerde yürütülür.');
        if(policy&&(!port.split_version||port.split_version!==policy.splitVersion||config.mode!=='train')) {
          throw new LossInputError('L056 · O21 ve O07 aynı train split sürümüne ait olmalı.');
        }
        if (config.target!=='none'&&!port.targets) throw new LossInputError('Bu logitlerin yetkili hedefi yok. Etiketsiz karar seçin.');
        const targets=config.target==='none'?null:freeze({kind:config.target,values:config.target==='soft'?
          freeze(port.targets.map(id=>smoothedTarget(id,3,config.epsilon))):port.targets});
        const analysis=crossEntropy(port,{targets,weights:chosenWeights,reduction:config.reduction,train:config.mode==='train'});
        result=freeze({...analysis,port,policy,scenario:port.scenario_id,origin:config.source==='probe'?'Bağımsız logit probu':
          port.provenance??port.scenario_id+' · Analitik logit'});
        steps.push('logit','shift','softmax');
        if (targets) steps.push('target','loss','reduce');
        if (analysis.dlogits) steps.push('gradient');
      }
    } catch (failure) {
      if (!(failure instanceof LossInputError)) throw failure;
      error=failure.message;
    }
    const history=(error?['blocked']:[...steps,'publish']).map((type,index)=>freeze({
      type,index,op_id:'O14',scenario_id:result?.scenario??(config.source==='s12'?'S12':'S07'),
      provenance:result?.origin??'analytic',run_id:'O14',branch_id:id,snapshot_id:id+'/'+index,
      source_snapshot_id:result?.port?.snapshot_id??null,weight_version:result?.port?.weight_version??null,
      event_id:index?'E03':event_id,state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03',
    }));
    active={id,config,result,error,history,latest:0};archive.push(active);follow();
  }
  function stale() {
    return !!active.result?.port&&['head','backbone'].includes(active.config.source)&&
      linked(active.config)?.snapshot_id!==active.result.port.snapshot_id||
      !!active.result?.policy&&getWeights()?.snapshot_id!==active.result.policy.snapshot_id;
  }
  function step(expected) {
    if (stale()||active.latest+1===active.history.length||
      expected!=null&&expected!==active.history[active.latest].snapshot_id) return false;
    active.latest++;
    return true;
  }
  function seek(index,id=view.id) {
    const branch=archive.find(row=>row.id===id);
    if (!branch||!Number.isInteger(index)||index<0||index>branch.latest) return false;
    view=branch;cursor=index;selection=null;
    return true;
  }
  function select({sample,klass}={}) {
    const result=view.result;
    sample??=selection?.sample??0;
    klass??=selection?.klass??0;
    if (!result||!Number.isInteger(sample)||sample<0||sample>=(result.rows?.length??result.losses.length)||
      !Number.isInteger(klass)||klass<0||klass>=3) return false;
    selection=freeze({sample,klass});return true;
  }
  function frame() {
    const snapshot=current(),historical=cursor!==null||view!==active,invalid=!historical&&stale();
    return freeze({snapshot,result:view.result,config:view.config,selection,historical,inspecting:historical,stale:invalid,
      error:invalid?(view.result.policy?'L056/L038 · Ağırlık politikası veya logit sürümü değişti. Yeni dal açın.':
        'L038 · O07 logit sürümü değişti. Yeni dal açın.'):view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function outputPort() {
    const snapshot=active.history[active.latest];
    if (snapshot.state!=='Q08'||stale()) return null;
    const {result}=active;
    return freeze({...snapshot,id:'loss',sample_id:result.port?.sample_id??result.port?.sample_refs?.[0]?.sample_id??null,total:result.total,probabilities:result.rows?freeze(result.rows.map(row=>row.probabilities)):null,
      predictions:result.predictions??null,rows:result.rows,sample_refs:result.port?.sample_refs??null});
  }
  function gradientPort() {
    const port=outputPort();
    return port&&active.result.dlogits?freeze({...port,id:'loss.dlogits',connection:'L039',...active.result.dlogits,
      forward:active.result.port}):null;
  }
  fork(lossDefaults,'E01');
  return freeze({frame,step,seek,select,follow,outputPort,gradientPort,configure:config=>fork(config,'E11'),
    reset:()=>fork(active.config,'E15'),branches:()=>archive.map(({id,latest})=>({id,latest}))});
}
