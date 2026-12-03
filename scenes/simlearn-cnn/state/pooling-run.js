import scenarios from '../assets/scenarios.json' with {type:'json'};
import { correlationFor, presets } from './contract.js';
import { activateTensor } from '../engine/neuron.js';
import { headCosts, PoolingInputError, poolBackward, receptiveFootprint, spatialPlan, spatialPool } from '../engine/pooling.js';
import { microActivation } from './neuron-run.js';

const freeze=Object.freeze;
const architecture=scenarios.scenarios.find(({id})=>id==='S06').example_data.architecture;
const square=n=>[n,n];
export const poolingDefaults=freeze({experiment:'window',source:'s04',kind:'max',kernel:2,stride:2,pad:0,chain:'single',
  gradient:1,dilation:1,rfLayer:6});

function fixture(config=presets.default) {
  const engine=correlationFor(config);
  const z={shape:engine.shape,values:Array.from(engine.evaluate())};
  return freeze({engine,z,activation:activateTensor(z,'relu')});
}

function fromS04() {
  return freeze({...fixture().activation,scenario_id:'S04',weight_version:'S04/reference/K',
    tensor_revision:'S04/reference/O08',snapshot_id:'S04/reference/O08'});
}

function planFor(dilation) {
  const specs=architecture.blocks.flatMap((block,i)=>{
    const convD=i===architecture.blocks.length-1?dilation:block.dilation;
    const convPad=i===architecture.blocks.length-1?(block.kernel_size-1)*convD/2:block.padding;
    return [{id:'Conv '+(i+1),kernel:square(block.kernel_size),dilation:square(convD),
      stride:square(block.stride),pad:square(convPad)}, {
      id:'Max '+(i+1),kernel:square(block.pool.kernel_size),stride:square(block.pool.stride),pad:square(block.pool.padding),
    }];
  });
  return spatialPlan(architecture.input_chw.slice(1),specs);
}

function resultFor(config,getInput) {
  if (config.experiment==='rf' || config.experiment==='cost') {
    const plan=planFor(config.dilation);
    if (!plan[config.rfLayer] || config.rfLayer===0) throw new PoolingInputError('Alıcı alan katmanı seçilmeli.');
    return freeze({plan,stage:config.rfLayer,costs:headCosts([1,architecture.head.in_features,...plan.at(-1).shape],
      architecture.head.out_features),origin:'S06 · Mimari reçete'});
  }
  if (config.experiment==='compare') {
    const common=fixture(), direct=fixture(presets.stride);
    const pool=spatialPool(common.activation,{kind:'max',kernel:[2,2],stride:[2,2],pad:[0,0]});
    return freeze({common,direct,pool,origin:'S04 · Aynı X, K ve bias'});
  }
  if (config.experiment!=='window'||!Number.isFinite(config.gradient)||
    !['single','thenGap'].includes(config.chain) || !['s04','s07','linked'].includes(config.source)) {
    throw new PoolingInputError('Pooling ayarları geçersiz.');
  }
  const source=config.source==='s04'?fromS04():config.source==='s07'?microActivation():getInput();
  if (!source?.shape||config.source==='linked'&&source.id!=='fwd.activation') {
    throw new PoolingInputError('L031 · G05’te konvolüsyon aktivasyonunu tamamlayıp yayımlayın.');
  }
  if (config.source==='s07' && config.kind!=='gap') throw new PoolingInputError('S07 mikro başlığı için doğrudan GAP seçilmeli.');
  const pool=spatialPool(source,{kind:config.kind,kernel:square(config.kernel),stride:square(config.stride),pad:square(config.pad)});
  const next=config.chain==='thenGap'&&config.kind!=='gap'?spatialPool(pool,{kind:'gap'}):null;
  const gap=next??(pool.dense?pool:null);
  const headTrace=gap?freeze(gap.records.map(row=>freeze({channel:row.coord[1],values:freeze(row.terms.map(term=>term.value)),
    mean:row.value,divisor:row.count,sum:row.sum}))):null;
  const secondary=next?poolBackward(next,Array(next.values.length).fill(config.gradient)):null;
  const backward=poolBackward(pool,secondary?.values??Array(pool.values.length).fill(config.gradient));
  return freeze({source,pool,gap,headTrace,secondary,backward,
    origin:config.source==='linked'?'O08 → O10 · '+source.snapshot_id:config.source==='s07'?'S07 · Mikro aktivasyon':'S04 · Referans ReLU'});
}

function sequence(config,result) {
  if (config.experiment==='rf') return [['origin'],...result.plan.slice(1,result.stage+1).map((_,i)=>['rf',i+1]),['project'],['publish']];
  if (config.experiment==='cost') return [['features'],['flatten'],['head'],['publish']];
  if (config.experiment==='compare') return [['same-input'],['pair'],['stride-conv'],['publish']];
  return [['input'],...result.pool.records.map((_,i)=>['scan',i]),
    ...result.secondary?[['compose']]:[],['backward'],['publish']];
}

export function createPoolingRun(getInput=()=>null,branchPrefix='POOL') {
  const archive=[];
  let active,view,cursor=null,selection=null;
  function follow() { view=active;cursor=null;selection=null; }
  function fork(parameters,event_id) {
    const config=freeze({...poolingDefaults,...parameters});
    const id=branchPrefix+'-'+String(archive.length+1).padStart(3,'0');
    let result,error;
    try {result=resultFor(config,getInput);}
    catch (failure) {
      if (!(failure instanceof PoolingInputError)) throw failure;
      error=failure.message;
    }
    const scenario_id=config.experiment==='rf'||config.experiment==='cost'?'S06':result?.source?.scenario_id??'S04';
    const history=[[result?'ready':'blocked'],...(result?sequence(config,result):[])].map(([type,i],index)=>freeze({
      branch_id:id,scenario_id,source_snapshot_id:result?.source?.snapshot_id??null,op_id:'O10',type,i,
      snapshot_id:id+'/'+index,event_id:index===0?event_id:'E03',index,state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03',
    }));
    active={id,config,result,error,history,latest:0};
    archive.push(active);follow();
  }
  function stale() {
    return active.config.experiment==='window'&&active.config.source==='linked'&&!!active.result &&
      getInput()?.snapshot_id!==active.result.source.snapshot_id;
  }
  function step(expected) {
    if (!active.result||stale()||active.latest+1===active.history.length||
      expected!=null&&active.history[active.latest].snapshot_id!==expected) return false;
    active.latest++;
    return true;
  }
  function seek(index,id=view.id) {
    const branch=archive.find(row=>row.id===id);
    if (!branch||!Number.isInteger(index)||index<0||index>branch.latest) return false;
    view=branch;cursor=index;selection=null;
    return true;
  }
  function select(item) {
    const data=view.result;
    if (!data || !Number.isInteger(item?.i) || item.i<0) return false;
    const shape=data.plan?.[data.stage].shape;
    const count=item.type==='window'&&view.config.experiment==='window'?data.pool.records.length:
      item.type==='rf'&&view.config.experiment==='rf'?shape[0]*shape[1]:0;
    if (item.i>=count) return false;
    selection=freeze({...item});
    return true;
  }
  function frame() {
    const {result,history,config,latest,error}=view;
    const snapshot=history[cursor??latest];
    const historical=cursor!==null||view!==active;
    const invalid=!historical&&stale();
    return freeze({result,snapshot,config,selection,historical,inspecting:historical,stale:invalid,
      error:invalid?'L031 · Aktivasyon sürümü değişti. Güncel girdiyle yeni dal açın.':error,
      totalSteps:history.length-1,latestIndex:latest,activeBranch:active.id});
  }
  function outputPort() {
    const {result,history,latest}=active;
    const snapshot=history[latest];
    if (snapshot.state!=='Q08'||stale()) return null;
    const {experiment}=active.config;
    const base={op_id:'O10',scenario_id:snapshot.scenario_id,snapshot_id:snapshot.snapshot_id,source_snapshot_id:snapshot.source_snapshot_id};
    if (experiment==='rf') return freeze({...base,receptiveField:result.plan});
    if (experiment!=='window') return null;
    return freeze({...base,tensor_revision:snapshot.snapshot_id,source_tensor_revision:result.source.tensor_revision,
      weight_version:result.source.weight_version,sample_id:result.source.sample_id??null,pooled:result.pool.dense?null:result.pool,gap:result.gap?.dense??null,
      headInput:result.headTrace&&result.source.scenario_id==='S07'?result.gap.dense:null,headTrace:result.headTrace,
      poolCache:result.pool,gapCache:result.secondary?result.gap:null,
      ...(result.source.micro_engine&&result.pool.kind==='gap'?{micro_cache:freeze({
        engine:result.source.micro_engine,activation:result.source,gap:result.pool,
      })}:{})});
  }
  fork(poolingDefaults,'E01');
  return freeze({frame,step,seek,select,follow,outputPort,
    branches:()=>archive.map(({id,latest})=>({id,latest})),
    configure:parameters=>fork(parameters,'E11'),reset:()=>fork(active.config,'E15')});
}

export function poolWindow(frame) {
  const {snapshot,result,selection}=frame;
  const index=selection?.type==='window'?selection.i:snapshot.i??0;
  const row=result.pool.records[index];
  return {index,row,available:['compose','backward','publish'].includes(snapshot.type)||snapshot.type==='scan'&&index<=snapshot.i};
}

export function selectedRF(frame) {
  const {result,selection}=frame;
  const [,w]=result.plan[result.stage].shape;
  const i=selection?.type==='rf'?selection.i:0;
  return receptiveFootprint(result.plan,result.stage,[Math.floor(i/w),i%w]);
}
