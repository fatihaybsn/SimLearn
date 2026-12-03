import { createCorrelation } from './correlation.js';
import { createRunning, normalize2d } from './batchnorm.js';
import { activateTensor, affine, layerPlan } from './neuron.js';
import { spatialPlan, spatialPool } from './pooling.js';

const freeze=Object.freeze;
const area=shape=>shape.reduce((size,n)=>size*n,1);
const pair=n=>freeze([n,n]);
const same=(a,b)=>a?.length===b.length&&b.every((n,i)=>a[i]===n);
export class BackboneInputError extends Error {}
function requireValue(ok,message) {
  if (!ok) throw new BackboneInputError(message);
}

function convolutionSpec(block,id) {
  return freeze({id,kind:'conv',inChannels:block.in_channels,outChannels:block.out_channels,
    kernel:pair(block.kernel_size),stride:pair(block.stride),pad:pair(block.padding),
    dilation:pair(block.dilation),groups:block.groups,bias:block.bias});
}

function poolingSpec(pool,id) {
  return freeze({id,kind:pool.kind,kernel:pair(pool.kernel_size),stride:pair(pool.stride),pad:pair(pool.padding)});
}

export function topology(architecture,{resolution=architecture.input_chw[1],downsample='early',variant='standard'}={}) {
  requireValue(Number.isSafeInteger(resolution)&&resolution>=8&&resolution<=256,'RGB çözünürlüğü 8…256 aralığında olmalı.');
  requireValue(['early','later'].includes(downsample)&&['standard','separable'].includes(variant),'Topoloji seçimi geçersiz.');
  const [channels]=architecture.input_chw;
  const input=freeze([channels,resolution,resolution]);
  const specs=architecture.blocks.map((block,i)=>convolutionSpec(block,'conv'+(i+1)));
  const pools=architecture.blocks.map((block,i)=>poolingSpec(block.pool,'pool'+(i+1)));
  const base=layerPlan(architecture);
  const blocks=specs.map((conv,i)=>{
    const convs=variant==='separable'&&i===2?[
      freeze({...conv,id:'conv3-depthwise',outChannels:conv.inChannels,groups:conv.inChannels}),
      freeze({...conv,id:'conv3-pointwise',kernel:pair(1),stride:pair(1),pad:pair(0),dilation:pair(1),groups:1}),
    ]:[conv];
    const reductions=downsample==='early'||i===2?[pools[i]]:i===0?[]:[pools[0],pools[1]];
    return {id:'block'+(i+1),convs,reductions};
  });
  const weights=[...blocks.flatMap(({convs},i)=>convs.map((conv,j)=>freeze({
    ...base[i],id:conv.id,shape:freeze([conv.outChannels,conv.inChannels/conv.groups,...conv.kernel]),
    bn:base[i].bn&&j===convs.length-1,
  }))),base.at(-1)];
  const spatial=spatialPlan(input.slice(1),blocks.flatMap(({convs,reductions})=>[...convs,...reductions]));
  let index=0,previous=input;
  const stage=freeze(blocks.map(block=>{
    const input=previous;
    const convs=freeze(block.convs.map(spec=>{
      const row=spatial[++index];
      const weight=weights.find(layer=>layer.id===spec.id);
      const output=freeze([spec.outChannels,...row.shape]);
      const macs=area(output)*area(weight.shape.slice(1));
      const parameters=area(weight.shape)+(weight.bias?spec.outChannels:0)+(weight.bn?2*spec.outChannels:0);
      return freeze({...spec,weight,input:spec.inChannels,output,rfIndex:index,macs,parameters});
    }));
    const outChannels=convs.at(-1).outChannels;
    const reductions=freeze(block.reductions.map(spec=>freeze({...spec,output:freeze([outChannels,...spatial[++index].shape]),rfIndex:index})));
    previous=(reductions.at(-1)??convs.at(-1)).output;
    return freeze({...block,input,convs,reductions,output:previous,rfIndex:index,
      parameters:convs.reduce((total,row)=>total+row.parameters,0),macs:convs.reduce((total,row)=>total+row.macs,0)});
  }));
  const head=base.at(-1);
  const dense=freeze({id:'head',input:head.shape[1],output:head.shape[0],macs:area(head.shape),
    parameters:area(head.shape)+(head.bias?head.shape[0]:0)});
  return freeze({input,blocks:stage,spatial,weights:freeze(weights),dense,variant,downsample,
    macs:stage.reduce((total,block)=>total+block.macs,dense.macs),
    parameters:stage.reduce((total,block)=>total+block.parameters,dense.parameters),
    activationElements:area(input)+stage.reduce((total,block)=>total+
      block.convs.reduce((count,conv)=>count+area(conv.output)*(conv.weight.bn?3:1),0)+
      block.reductions.reduce((count,pool)=>count+area(pool.output),0),0)});
}

export function convolutionComparison({kernel,in_channels:cin,out_channels:cout}) {
  const standard=cin*cout*kernel**2,depthwise=cin*kernel**2,pointwise=cin*cout;
  return freeze({kernel,cin,cout,standard,depthwise,pointwise,separable:depthwise+pointwise});
}

export function addResidual(skip,branch,projection=null) {
  const shortcut=projection?correlate(skip,projection.spec,projection.weights).tensor:skip;
  requireValue(same(shortcut.shape,branch.shape)&&shortcut.values?.length===area(branch.shape)&&
    branch.values?.length===area(branch.shape),'Residual kolu ile shortcut şekli eşleşmeli. 1×1 projeksiyon gerekebilir.');
  const values=Array.from(shortcut.values,(value,i)=>value+branch.values[i]);
  requireValue(values.every(Number.isFinite),'Residual toplamı sonlu olmalı.');
  return freeze({skip,branch,shortcut,projection,shape:freeze([...branch.shape]),values:freeze(values)});
}

function correlate(input,spec,weight) {
  const engine=createCorrelation({X:input,K:weight,bias:weight.bias,stride:spec.stride,padding:spec.pad,
    dilation:spec.dilation,groups:spec.groups});
  return freeze({engine,tensor:freeze({shape:engine.shape,values:freeze(Array.from(engine.evaluate()))})});
}

function validateWeights(plan,weights) {
  requireValue(typeof weights?.version==='string'&&Array.isArray(weights.layers)&&weights.layers.length===plan.weights.length&&
    plan.weights.every((spec,i)=>{
      const layer=weights.layers[i];
      return spec.id===layer?.id&&same(layer.shape,spec.shape)&&layer.values?.length===area(spec.shape)&&
        (spec.bias?layer.bias?.length===spec.shape[0]:layer.bias==null)&&spec.bn===!!layer.bn;
    }),'O13 ağırlık sürümü topolojiyle uyumsuz. Katman kimliklerini, OIHW/OI ve BN portlarını kontrol edin.');
}

export function forwardBackbone(plan,batch,weights,{mode='eval',epsilon=1e-5,momentum=.1,revision='forward'}={}) {
  const input=batch?.X;
  requireValue(Number.isSafeInteger(input?.shape?.[0])&&input.shape[0]>0&&same(input.shape.slice(1),plan.input),
    'L017 · O27 NCHW şekli etkin topolojiyle uyuşmuyor.');
  const samples=batch.sample_refs;
  requireValue(samples?.length===input.shape[0]&&samples.every(row=>typeof row?.sample_id==='string'),
    'O27 örnek adresleri N ekseniyle eşleşmeli.');
  requireValue(['train','eval'].includes(mode),'Model modu geçersiz.');
  validateWeights(plan,weights);
  let current=Object.isFrozen(input)&&Object.isFrozen(input.shape)&&Object.isFrozen(input.values)?input:
    freeze({shape:freeze([...input.shape]),values:freeze(Array.from(input.values??[]))});
  const pending={};
  const blocks=freeze(plan.blocks.map(block=>{
    const input=current;
    const convs=freeze(block.convs.map(spec=>{
      const layer=weights.layers.find(({id})=>id===spec.id);
      const trace=correlate(current,spec,layer);
      current=trace.tensor;
      return freeze({...trace,id:spec.id,revision:revision+'/'+spec.id+'/O09'});
    }));
    const last=block.convs.at(-1);
    const bn=weights.layers.find(({id})=>id===last.id).bn;
    const running=createRunning(last.outChannels,{mean:bn.running_mean,variance:bn.running_variance,
      count:bn.num_batches_tracked,version:weights.version+'/'+last.id+'/running'});
    const norm=normalize2d(current,{mode,running,gamma:bn.gamma,beta:bn.beta,epsilon,momentum,
      version:revision+'/'+last.id+'/pending'});
    if (norm.pending) pending[last.id]=norm.pending;
    const activation=activateTensor(norm,'relu');
    current=activation;
    const pools=freeze(block.reductions.map(spec=>{
      const trace=spatialPool(current,spec);
      current=trace;
      return trace;
    }));
    return freeze({id:block.id,input,convs,norm,activation,pools,output:current,revision:revision+'/'+block.id});
  }));
  const gap=spatialPool(current,{kind:'gap'});
  const head=weights.layers.at(-1);
  const matrix=Array.from({length:plan.dense.output},(_,i)=>head.values.slice(i*plan.dense.input,(i+1)*plan.dense.input));
  const heads=freeze(samples.map((_,i)=>affine(gap.values.slice(i*plan.dense.input,(i+1)*plan.dense.input),
    matrix,head.bias,weights.version)));
  const sampleRefs=Object.isFrozen(samples)&&samples.every(Object.isFrozen)?samples:freeze(samples.map(row=>freeze({...row})));
  const targets=batch.targets==null?null:freeze([...batch.targets]);
  return freeze({revision,weightVersion:weights.version,mode,samples:sampleRefs,targets,blocks,gap,heads,
    pending:mode==='train'?freeze(pending):null});
}
