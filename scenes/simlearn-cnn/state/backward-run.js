import { BackwardInputError, activationBackward, backboneBackward, clipParameters,
  contributionTrace, convolutionBackward, denseBackward } from '../engine/backward.js';
import { activateTensor } from '../engine/neuron.js';
import { poolBackward, spatialPool } from '../engine/pooling.js';
import { createLossRun } from './loss-run.js';
import { microConvolution } from './neuron-run.js';

const freeze=Object.freeze;
const sourceLoss=createLossRun();
while (sourceLoss.step()) {}
const reference=freeze({...sourceLoss.gradientPort(),snapshot_id:'S07/reference/O14'});
const before='S07/before/W';
export const backwardDefaults=freeze({source:'s07',freezeLayer:'none',maxNorm:0});

function microBackward(port) {
  const affine=port.forward.affine_trace;
  if (port.weight_version!==before||!affine||affine.weightVersion!==before||port.shape.join()!=='1,3') {
    throw new BackwardInputError('S07 L041 ve L039 aynı forward ağırlık sürümünde olmalı.');
  }
  const cache=port.forward.micro_cache;
  const engine=cache?.engine??microConvolution();
  const activation=cache?.activation??activateTensor({shape:engine.shape,values:Array.from(engine.evaluate())},'relu');
  const gap=cache?.gap??spatialPool(activation,{kind:'gap'});
  if (!affine.features.every((value,i)=>value===gap.values[i])) {
    throw new BackwardInputError('L041 · GAP ve dense aynı ileri cache’ten gelmeli.');
  }
  const dense=denseBackward([affine],port.values);
  const spread=poolBackward(gap,dense.dx.values);
  const dZ=activationBackward(activation,spread.values);
  const conv=convolutionBackward(engine,dZ.values);
  return freeze({dense,spread,dZ,activation,affine,dx:conv.dx,convs:freeze([freeze({id:'conv1',trace:conv})])});
}

function allParameters(result,forward) {
  const params=[{layer:'head',id:'W',gradient:result.dense.dw},{layer:'head',id:'c',gradient:result.dense.db}];
  if (result.blocks) {
    result.blocks.forEach((block,i)=>{
      const saved=forward.layers[i];
      block.convs.forEach((trace,j)=>params.push({layer:saved.convs[j].id,id:'K',gradient:trace.dk}));
      const layer=saved.convs.at(-1).id;
      const channels=saved.norm.shape[1];
      params.push({layer,id:'gamma',gradient:freeze({shape:freeze([channels]),values:block.bn.dgamma})},
        {layer,id:'beta',gradient:freeze({shape:freeze([channels]),values:block.bn.dbeta})});
    });
  } else {
    const {trace}=result.convs[0];
    params.push({layer:'conv1',id:'K',gradient:trace.dk},{layer:'conv1',id:'b',gradient:trace.db});
  }
  return params;
}

function analyze(port,config) {
  if (!port||port.id!=='loss.dlogits') throw new BackwardInputError('L039 · O14 etiketli train logit gradyanı yayımlamalı.');
  const {forward}=port;
  if (!forward?.weight_version||forward.weight_version!==port.weight_version||forward.snapshot_id!==port.source_snapshot_id||
    !port.shape||forward.shape?.join()!==port.shape.join()) {
    throw new BackwardInputError('L039 · dlogit, logit tensörü ve θ sürümü aynı ileri adıma ait olmalı.');
  }
  const result=forward.layers?backboneBackward(forward,port.values):microBackward(port);
  const convs=result.convs??freeze(result.blocks.flatMap((block,i)=>block.convs.map((trace,j)=>freeze({id:forward.layers[i].convs[j].id,trace}))));
  const parameters=allParameters(result,forward);
  const freezeLayer=config.freezeLayer==='none'?null:config.freezeLayer;
  if (freezeLayer&&!parameters.some(row=>row.layer===freezeLayer)) throw new BackwardInputError('Dondurulacak katman bulunamadı.');
  const clip=clipParameters(parameters,{freezeLayer,maxNorm:config.maxNorm});
  return freeze({...result,convs,clip,port});
}

export function createBackwardRun(getLoss=()=>null) {
  const archive=[];
  let active,view,cursor=null,selection=null;
  const history=()=>view.history[cursor??view.latest];
  function follow() {view=active;cursor=null;selection=null;}
  function fork(values,event_id) {
    const config=freeze({...backwardDefaults,...values});
    const id='BWD-'+String(archive.length+1).padStart(3,'0');
    let result,error;
    try {
      if (!['s07','linked'].includes(config.source)) throw new BackwardInputError('Ters geçiş kaynak ayarı geçersiz.');
      result=analyze(config.source==='s07'?reference:getLoss(),config);
    } catch (failure) {
      if (!(failure instanceof BackwardInputError)) throw failure;
      error=failure.message;
    }
    const types=result?['ready','dense','gap','mask',...(result.blocks?['bn']:[]),'kernel','input','clip','publish']:['blocked'];
    const rows=types.map((type,index)=>freeze({type,index,op_id:'O16',scenario_id:result?.port.scenario_id??'S07',
      branch_id:id,snapshot_id:id+'/'+index,event_id:index?'E03':event_id,
      source_snapshot_id:result?.port.snapshot_id??null,weight_version:result?.port.weight_version??null,
      state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03'}));
    active={id,config,result,error,history:rows,latest:0};archive.push(active);follow();
  }
  function stale() {return active.config.source==='linked'&&!!active.result&&getLoss()?.snapshot_id!==active.result.port.snapshot_id;}
  function step(expected) {
    if (stale()||active.latest+1===active.history.length||
      expected!=null&&active.history[active.latest].snapshot_id!==expected) return false;
    active.latest++;
    return true;
  }
  function seek(index,id=view.id) {
    const branch=archive.find(row=>row.id===id);
    if (!branch||!Number.isInteger(index)||index<0||index>branch.latest) return false;
    view=branch;cursor=index;selection=null;return true;
  }
  function select(item) {
    if (!view.result||!item) return false;
    const next={...selectionFor(view.result,history(),selection),...item};
    if (item.address) next.term=null;
    const saved=view.result.convs[next.conv];
    const shape=next.kind==='dx'?saved?.trace.dx.shape:saved?.trace.dk.shape;
    if (!saved||!['dx','dk'].includes(next.kind)||next.address?.length!==4||
      !next.address.every((v,i)=>Number.isInteger(v)&&v>=0&&v<shape[i])||
      next.term!=null&&(!Number.isInteger(next.term)||next.term<0||next.term>=4)) return false;
    selection=freeze({...next,address:freeze([...next.address])});return true;
  }
  function frame() {
    const snapshot=history(),historical=cursor!==null||view!==active,invalid=!historical&&stale();
    return freeze({snapshot,config:view.config,result:view.result,selection,historical,inspecting:historical,stale:invalid,
      error:invalid?'L039 · O14 gradyan sürümü değişti. Yeni dal açın.':view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function outputPort() {
    const snapshot=active.history[active.latest];
    if (snapshot.state!=='Q08'||stale()) return null;
    return freeze({...snapshot,id:'bwd.grads',connection:'L043',gradients:active.result.clip.gradients,
      norm:active.result.clip.norm,scale:active.result.clip.factor,loss_port:active.result.port});
  }
  fork(backwardDefaults,'E01');
  return freeze({frame,step,seek,select,follow,outputPort,configure:values=>fork(values,'E11'),reset:()=>fork(active.config,'E15'),
    branches:()=>archive.map(({id,latest})=>({id,latest}))});
}

function selectionFor(result,snapshot,selection) {
  return selection??{conv:0,kind:snapshot.type==='input'?'dx':'dk',address:[0,0,0,0]};
}

export function backwardProbe(frame) {
  const selection=selectionFor(frame.result,frame.snapshot,frame.selection);
  const {conv,kind,address}=selection;
  const {id,trace}=frame.result.convs[conv];
  return {selection,id,...contributionTrace(trace,kind,address)};
}
