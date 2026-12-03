import scenarios from '../assets/scenarios.json' with { type:'json' };
import { createRunning, normalize2d, normBackward, NormInputError } from '../engine/batchnorm.js';

const freeze=Object.freeze;
const example=scenarios.scenarios.find(({id})=>id==='S05').example_data;
export const bnDefaults=freeze({source:'s05',method:'batch',mode:'paired',groups:1,momentum:example.momentum,
  epsilon:example.epsilon,gamma:example.gamma,beta:example.beta,grad:1,evalDerivative:false});
const phases={train:['samples','mean','variance','normalize','affine','pending','backward'],
  eval:['eval-read','eval-normalize','eval-affine','eval-derivative']};

function comparison() {
  // A labeled analytical perturbation reuses the entire S05 row in independent tensor lanes.
  const row=example.input, shifted=row.map(v=>v+row.at(-1)-row[0]);
  return freeze({shape:freeze([2,2,2,2]),values:freeze([...row,...shifted,...shifted,...row])});
}
function calculateCycle(config, upstream, id) {
  if (!['s05','conv','comparison','singleton'].includes(config.source) || !['paired','train','eval'].includes(config.mode) ||
    !['batch','group'].includes(config.method) || !Number.isFinite(config.grad) || typeof config.evalDerivative!=='boolean') {
    throw new NormInputError('BN deney ayarı geçersiz.');
  }
  if (config.source==='conv' && (!upstream || upstream.id!=='fwd.conv')) throw new NormInputError('L027 · Önce G01 konvolüsyon çıkışını yayımlayın.');
  const input=config.source==='conv'?upstream:config.source==='comparison'?comparison():config.source==='singleton'?
    freeze({shape:freeze([1,1,1,1]),values:freeze([example.input[1]])}):
    freeze({shape:freeze([...example.view_shape]),values:freeze([...example.input])});
  const channels=input.shape[1];
  const running=createRunning(channels,{mean:Array(channels).fill(example.running_before[0]),
    variance:Array(channels).fill(example.running_before[1]),version:id+'/running/0'});
  const spec={method:config.method,gamma:Array(channels).fill(config.gamma),beta:Array(channels).fill(config.beta),
    epsilon:config.epsilon,momentum:config.momentum,groups:config.groups,version:id+'/running/1',running};
  const train=config.mode!=='eval'?normalize2d(input,{...spec,mode:'train'}):null;
  // technical.md #bn uses the existing S05 x=3 as the held one-cell evaluation probe.
  const evalInput=config.source==='s05'&&config.method==='batch'?{shape:[1,1,1,1],values:[example.input[1]]}:input;
  const evaluation=config.mode!=='train'?normalize2d(evalInput,{...spec,mode:'eval',running:train?.pending??running}):null;
  const probe=pass=>pass.values.map((_,i)=>i===(pass.cells.length===4?1:0)?config.grad:0);
  const gradient=train?normBackward(train,probe(train)):null;
  const evalGradient=config.evalDerivative&&evaluation?.method==='batch'?
    normBackward(evaluation,probe(evaluation),{evalInputOnly:true}):null;
  return freeze({train,evaluation,gradient,evalGradient,running,upstream,
    title:{s05:'S05 · Kaynak örneği',conv:'L027 · G01 çıkışı',comparison:'S05 türevi · Kaydırılmış eş örnekler',singleton:'S05 türevi · Tek değer'}[config.source]});
}

export function createBNRun(getConv=()=>null) {
  const branches=[];
  let active,view,cursor=null,selection=null,viewEvent;
  const history=()=>view.history[cursor??view.latest];
  function follow() {view=active;cursor=null;selection=null;viewEvent=undefined;}
  function fork(config,event_id) {
    config=freeze({...bnDefaults,...config});
    const id='BN-'+String(branches.length+1).padStart(3,'0');
    const upstream=config.source==='conv'?getConv():null;
    let result,error;
    try {result=calculateCycle(config,upstream,id);} catch (failure) {
      if (!(failure instanceof NormInputError)) throw failure;
      error=failure.message;
    }
    const types=result?['ready',...result.train?phases.train.filter(type=>type!=='pending'||result.train.pending):[],
      ...result.evaluation?phases.eval.filter(type=>type!=='eval-derivative'||result.evalGradient):[],'publish']:['blocked'];
    const states=types.map((type,index)=>freeze({type,index,op_id:'O11',scenario_id:config.source==='conv'?'S04':'S05',
      provenance:'analytic',run_id:'O11',layer_id:'O11',sample_id:upstream?.sample_id??null,
      source_snapshot_id:upstream?.snapshot_id??null,branch_id:id,snapshot_id:id+'/'+index,event_id:index?'E03':event_id,
      state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03'}));
    active={id,config,result,error,history:states,latest:0};
    branches.push(active);follow();
  }
  function stale() {return active.config.source==='conv'&&!!active.result&&getConv()?.snapshot_id!==active.result.upstream.snapshot_id;}
  function step(expected) {
    if (stale()||active.latest+1===active.history.length||expected!=null&&active.history[active.latest].snapshot_id!==expected) return false;
    const before=details(active.result,active.history[active.latest].type);
    const after=details(active.result,active.history[active.latest+1].type);
    if (view===active && cursor===null && before!==after) selection=null;
    active.latest++;return true;
  }
  function seek(index,id=view.id) {
    const branch=branches.find(row=>row.id===id);
    if (!branch||!Number.isInteger(index)||index<0||index>branch.latest) return false;
    view=branch;cursor=index;selection=null;viewEvent='E13';return true;
  }
  function select(item) {
    if (!Number.isInteger(item)||item<0||item>=details(view.result,history().type)?.cells.length) return false;
    selection=item;viewEvent='E13';return true;
  }
  function frame() {
    const historical=cursor!==null||view!==active;
    const snapshot=history(), invalid=!historical&&stale();
    return freeze({snapshot,config:view.config,result:view.result,selection,viewEvent,historical,inspecting:historical,stale:invalid,
      error:invalid?'L027 · Konvolüsyon sürümü değişti. Güncel girdiyle yeni dal açın.':view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function published() {
    const snapshot=active.history[active.latest];
    return snapshot.state==='Q08'&&!stale()?snapshot:null;
  }
  function outputPort() {
    const snapshot=published();
    if (!snapshot) return null;
    const {result}=active;
    const pass=result.evaluation??result.train;
    return freeze({id:'fwd.bn_trace',op_id:'O11',connection:'L028',...snapshot,shape:pass.shape,values:pass.values,
      tensor_revision:snapshot.snapshot_id,weight_version:result.upstream?.weight_version??snapshot.branch_id+'/affine',
      source_tensor_revision:result.upstream?.tensor_revision??null,affine_version:snapshot.branch_id+'/affine',
      bn_version:pass.running?.version??null,trace:pass,pending:result.train?.pending??null});
  }
  fork(bnDefaults,'E01');
  return freeze({frame,step,seek,select,follow,outputPort,
    pendingPort() {
      const snapshot=published(), buffer=active.result?.train?.pending;
      return snapshot&&buffer?freeze({...snapshot,id:'fwd.bn_pending',buffer}):null;
    },
    branches:()=>branches.map(({id,latest})=>({id,latest})),configure:config=>fork(config,'E11'),reset:()=>fork(active.config,'E15')});
}

export function details(result,type) {
  if (!result) return null;
  return type.startsWith('eval-')||type==='publish' ? result.evaluation??result.train : result.train??result.evaluation;
}

export function normSelection(frame) {
  const pass=details(frame.result,frame.snapshot.type);
  const i=Math.min(frame.selection??(pass?.cells.length===4?1:0), (pass?.cells.length??1)-1);
  const cell=pass?.cells[i];
  return cell?{pass,cell,unit:pass.units[cell.unit]}:null;
}
