import scenarios from '../assets/scenarios.json' with {type:'json'};
import { BackboneInputError, addResidual, convolutionComparison, forwardBackbone, topology } from '../engine/backbone.js';
import { CorrelationInputError } from '../engine/correlation.js';
import { NormInputError } from '../engine/batchnorm.js';
import { initializeWeights, NeuronInputError } from '../engine/neuron.js';
import { PoolingInputError, receptiveFootprint } from '../engine/pooling.js';

const freeze=Object.freeze;
const {example_data:example}=scenarios.scenarios.find(({id})=>id==='S06');
const {seed}=scenarios.scenarios.find(({id})=>id==='S03').example_data;
export const backboneDefaults=freeze({experiment:'plan',resolution:example.architecture.input_chw[1],downsample:'early',
  variant:'standard',shortcut:'identity',weights:'linked',mode:'eval',seed});
const comparison=convolutionComparison(example.comparison);

function residual(shortcut) {
  const {skip,branch}=example.residual;
  const source=freeze({shape:freeze([1,1,1,skip.length]),values:freeze([...skip])});
  const projection=shortcut==='projection'?freeze({
    spec:freeze({stride:freeze([1,2]),pad:freeze([0,0]),dilation:freeze([1,1]),groups:1}),
    weights:freeze({shape:freeze([1,1,1,1]),values:freeze([1]),bias:null}),
  }):null;
  const main=projection?freeze({shape:freeze([1,1,1,1]),values:freeze([branch[0]])}):
    freeze({shape:source.shape,values:freeze([...branch])});
  return addResidual(source,main,projection);
}

function planExperiment(config) {
  if (!['plan','forward'].includes(config.experiment)||!['eval','train'].includes(config.mode)||
      !['identity','projection'].includes(config.shortcut)||!['linked','scratch'].includes(config.weights)) {
    throw new BackboneInputError('Deney veya model ayarı geçersiz.');
  }
  const plan=topology(example.architecture,config);
  return freeze({plan,comparison,residual:residual(config.shortcut)});
}

export function backboneTensorTrace(forward,inputRevision){
  let input=forward.blocks[0].input;
  let source=inputRevision;
  const rows=[];
  function append(block,op_id,name,output,revision,engine=null){
    rows.push(freeze({block,op_id,name,input,output,inputRevision:source,revision,engine}));
    input=output;
    source=revision;
  }
  forward.blocks.forEach((block,i)=>{
    for(const conv of block.convs)append(i,'O09',conv.id+' · Konvolüsyon',conv.tensor,conv.revision,conv.engine);
    append(i,'O11','BatchNorm',block.norm,block.revision+'/O11');
    append(i,'O08','ReLU',block.activation,block.revision+'/O08');
    block.pools.forEach((pool,j)=>append(i,'O10','MaxPool',pool,block.revision+'/O10/'+j));
  });
  return freeze(rows);
}

export function createBackboneRun(getRGB=()=>null,getO13=()=>null) {
  const branches=[];
  let active,view,cursor=null,selection=null;
  const viewed=()=>view.history[cursor??view.latest];
  function follow() {view=active;cursor=null;selection=null;}
  function fork(values,event_id) {
    const config=freeze({...backboneDefaults,...values});
    const id='CNN-'+String(branches.length+1).padStart(3,'0');
    let result=null,error=null;
    const ops=[['O12','ready'],['O12','topology'],['O12','comparison'],['O12','residual']];
    try {
      result=planExperiment(config);
      if (config.experiment==='forward') {
        const rgb=getRGB(), init=config.weights==='linked'?getO13():null;
        if (rgb?.op_id!=='O27') throw new BackboneInputError('L017 · Önce RGB alanında O27 NCHW çıkışını yayımlayın.');
        if (rgb.purpose==='test') throw new BackboneInputError('Test protokolü kilitli. Bu O28 probu train veya val girdisi alır.');
        if (config.mode==='train'&&rgb.purpose!=='train') throw new BackboneInputError('Train yalnız O27 train örneklerini kullanabilir.');
        if (config.weights==='linked'&&init?.op_id!=='O13') throw new BackboneInputError('L025 · Nöron ve aktivasyon alanında O13 ağırlıklarını yayımlayın.');
        const weights=init?.weights??initializeWeights(result.plan.weights,{seed:config.seed,version:id+'/O13'});
        const forward=forwardBackbone(result.plan,rgb.batch,weights,{...example.architecture.batchnorm,mode:config.mode,revision:id+'/O28'});
        const layers=backboneTensorTrace(forward,rgb.snapshot_id);
        result=freeze({...result,rgb,init,weights,forward,layers});
        ops.push(['O28','input']);
        for(const [i] of result.plan.blocks.entries()){
          layers.forEach((layer,index)=>{if(layer.block===i)ops.push([layer.op_id,'layer',i,index]);});
          ops.push(['O28','block',i]);
        }
        ops.push(['O10','gap'],['O07','head']);
      }
    } catch (failure) {
      if (![BackboneInputError,CorrelationInputError,NormInputError,NeuronInputError,PoolingInputError].some(kind=>failure instanceof kind)) throw failure;
      error=failure.message;
    }
    ops.push([config.experiment==='forward'?'O28':'O12','publish']);
    const history=(error?[['O28','blocked']]:ops).map(([op_id,type,block,layer],index)=>freeze({
      op_id,type,block,layer,index,branch_id:id,snapshot_id:id+'/'+index,scenario_id:'S06',run_id:'S06',
      layer_id:block===undefined?null:result.plan.blocks[block].id,event_id:index?'E03':event_id,
      state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03',
      provenance:result?.rgb?.provenance??'analytic',source_snapshot_id:result?.rgb?.snapshot_id??null,
      weight_version:result?.forward?.weightVersion??null,
    }));
    active={id,config,result,error,history,latest:0};branches.push(active);follow();
  }
  function stale() {
    const {result}=active;
    return !!result?.forward&&(getRGB()?.snapshot_id!==result.rgb.snapshot_id||
      !!result.init&&getO13()?.snapshot_id!==result.init.snapshot_id);
  }
  function step(expected) {
    if (stale()||active.latest+1===active.history.length||
      expected!=null&&active.history[active.latest].snapshot_id!==expected) return false;
    active.latest++;
    return true;
  }
  function seek(index,id=view.id) {
    const branch=branches.find(row=>row.id===id);
    if (!branch||!Number.isInteger(index)||index<0||index>branch.latest) return false;
    view=branch;cursor=index;selection=null;
    return true;
  }
  function select(item) {
    if (!view.result||view.error||!item) return false;
    const probe={...probeAddress(view.result,viewed(),selection),...item};
    const shape=view.result.plan.blocks[probe.block]?.output;
    if (!Number.isInteger(probe.block)||!shape||![probe.c,probe.h,probe.w].every((v,i)=>Number.isInteger(v)&&v>=0&&v<shape[i])||
      !Number.isInteger(probe.n)||probe.n<0||probe.n>=(view.result.forward?.samples.length??1)) return false;
    selection=freeze(probe);
    return true;
  }
  function frame() {
    const snapshot=viewed(),historical=cursor!==null||view!==active,invalid=!historical&&stale();
    return freeze({snapshot,config:view.config,result:view.result,selection,historical,inspecting:historical,stale:invalid,
      error:invalid?'L017/L025 · Girdi veya ağırlık sürümü değişti. Yeni dal açın.':view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  function outputPort() {
    const {result}=active;
    const snapshot=active.history[active.latest];
    if (snapshot.state!=='Q08'||stale()) return null;
    const fields={...snapshot,plan:result.plan,plan_revision:snapshot.branch_id+'/O12'};
    if (!result.forward) return freeze({...fields,id:'plan.layers'});
    const {forward}=result;
    return freeze({...fields,id:'fwd.gap',connection:'L034',mode:forward.mode,gap:forward.gap.dense,layers:forward.blocks,
      pending:forward.pending,head:forward.heads,sample_refs:forward.samples,targets:forward.targets,
      tensor_revision:forward.revision,source_snapshot_id:result.rgb.snapshot_id,
      recipe_id:result.rgb.recipe_id,split_version:result.rgb.split_version,sampler_snapshot:result.rgb.sampler_snapshot});
  }
  fork(backboneDefaults,'E01');
  function logitsPort() {
    const port=outputPort();
    if (port?.id!=='fwd.gap') return null;
    return freeze({...port,id:'fwd.logits',op_id:'O07',shape:freeze([port.head.length,port.plan.dense.output]),
      values:freeze(port.head.flatMap(row=>row.logits))});
  }
  function validationInputs(){
    const port=outputPort();
    if(port?.id!=='fwd.gap')return null;
    const {result}=active;
    return freeze({plan:result.plan,batch:result.rgb.batch,weights:result.weights,sourceId:port.snapshot_id,
      splitVersion:result.rgb.split_version,recipeId:result.rgb.recipe_id,purpose:result.rgb.purpose});
  }
  return freeze({frame,step,seek,select,follow,outputPort,logitsPort,validationInputs,
    branches:()=>branches.map(({id,latest})=>({id,latest})),configure:values=>fork(values,'E11'),reset:()=>fork(active.config,'E15')});
}

function probeAddress(result,snapshot,selection) {
  if (selection) return selection;
  const block=snapshot.block??0;
  const [,h,w]=result.plan.blocks[block].output;
  return {block,n:0,c:0,h:Math.floor(h/2),w:Math.floor(w/2)};
}

export function backboneProbe(frame) {
  const {result,snapshot,selection}=frame;
  const address=probeAddress(result,snapshot,selection);
  const {block,n,c,h,w}=address;
  const plan=result.plan.blocks[block];
  const rf=receptiveFootprint(result.plan.spatial,plan.rfIndex,[h,w]);
  const traceVisible=snapshot.type==='layer'&&snapshot.block>block||snapshot.type==='block'&&snapshot.block>=block||['gap','head','publish'].includes(snapshot.type);
  const cache=traceVisible?result.forward?.blocks[block]:null;
  const [C,H,W]=plan.output;
  const coord=freeze([n,c,h,w]);
  const index=((n*C+c)*H+h)*W+w;
  return {address,coord,rf,plan,cache,index,value:cache?.output.values[index]};
}


export function backboneLayerProbe(frame){
  if(frame.snapshot.type!=='layer')return null;
  const {result,snapshot,selection}=frame;
  const layer=result.layers[snapshot.layer];
  const sample=result.forward.samples[selection?.n??0];
  const [N,C,H,W]=layer.output.shape;
  const n=Math.min(selection?.n??0,N-1), c=Math.min(selection?.c??0,C-1);
  const reference=result.plan.blocks[layer.block].output;
  const h=selection?Math.min(H-1,Math.floor(selection.h*H/reference[1])):Math.floor(H/2);
  const w=selection?Math.min(W-1,Math.floor(selection.w*W/reference[2])):Math.floor(W/2);
  const coord=freeze([n,c,h,w]);
  const index=((n*C+c)*H+h)*W+w;
  return {...layer,sample,coord,value:layer.output.values[index],
    window:layer.engine?.window(coord),cell:layer.output.cells?.[index],pool:layer.output.records?.[index]};
}
