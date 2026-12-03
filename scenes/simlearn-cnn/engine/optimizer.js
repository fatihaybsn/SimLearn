const freeze=Object.freeze;
export const optimizerKinds=freeze(['sgd','momentum','adam','adamw']);
export class OptimizerInputError extends Error {}
function requireValue(ok,message) {
  if (!ok) throw new OptimizerInputError(message);
}
const bounded=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
const keyOf=({layer,id})=>layer+'/'+id;
const finite=values=>Array.from(values).every(Number.isFinite);

export function createOptimizerState(parameters,version) {
  requireValue(typeof version==='string'&&version&&parameters.length>0,'Ağırlık sürümü ve parametreler gerekli.');
  requireValue(new Set(parameters.map(keyOf)).size===parameters.length,'Parametre adresi yinelenmiş.');
  const rows=parameters.map(row=>{
    const count=row.shape.reduce((size,n)=>size*n,1);
    requireValue(row.shape.every(n=>Number.isSafeInteger(n)&&n>0)&&count>0&&row.values.length===count&&finite(row.values),
      'Parametre şekli veya değeri geçersiz: '+keyOf(row));
    return freeze({...row,shape:freeze([...row.shape]),values:freeze(Array.from(row.values))});
  });
  return freeze({version,parameters:freeze(rows),moments:freeze({}),step:0,consumed:freeze([])});
}

function stepRow(weight,raw,oldM,oldV,t,{method,lr,momentum,beta1,beta2,epsilon,decay}) {
  const adam=method==='adam'||method==='adamw';
  const coupled=method==='adamw'?0:decay*weight;
  const decoupled=method==='adamw'?lr*decay*weight:0;
  const gradient=raw+coupled;
  const m=adam?beta1*oldM+(1-beta1)*gradient:method==='momentum'?momentum*oldM+gradient:0;
  const v=adam?beta2*oldV+(1-beta2)*gradient**2:0;
  const mHat=adam?m/(1-beta1**t):m;
  const vHat=adam?v/(1-beta2**t):v;
  const direction=adam?mHat/(Math.sqrt(vHat)+epsilon):method==='momentum'?m:gradient;
  const delta=-lr*direction-decoupled;
  const next=weight+delta;
  requireValue([next,m,v,gradient,delta].every(Number.isFinite),'Optimizer güncellemesi Float64 sınırını aştı.');
  return freeze({weight,raw,gradient,coupled,decoupled,oldM,oldV,m,v,mHat,vHat,lr,delta,next,t});
}

export function proposeUpdate(state,gradient,options,version) {
  const {method='sgd',lr,momentum=.9,beta1=.9,beta2=.999,epsilon=1e-8,weightDecay=0}=options;
  requireValue(optimizerKinds.includes(method)&&Number.isFinite(lr)&&lr>=0&&bounded(momentum,0,1)&&
    bounded(beta1,0,1)&&beta1<1&&bounded(beta2,0,1)&&beta2<1&&Number.isFinite(epsilon)&&epsilon>0&&
    Number.isFinite(weightDecay)&&weightDecay>=0,'Optimizer yöntemi, LR, momentum, beta, epsilon veya decay geçersiz.');
  requireValue(gradient?.id==='bwd.grads'&&gradient.weight_version===state.version&&typeof gradient.snapshot_id==='string'&&
    Array.isArray(gradient.gradients)&&!state.consumed.includes(gradient.snapshot_id),'Gradyan eski, eksik veya daha önce işlendi.');
  requireValue(typeof version==='string'&&version&&version!==state.version,'Yeni θ sürümü gerekli.');
  const grads=new Map(gradient.gradients.map(row=>[keyOf(row),row]));
  requireValue(grads.size===gradient.gradients.length&&grads.size===state.parameters.length,'Gradyan adresi eksik veya yinelenmiş.');
  const traces=[],moments={...state.moments};
  const parameters=state.parameters.map(row=>{
    const key=keyOf(row),src=grads.get(key);
    requireValue(src&&(src.frozen?src.update==null:src.update?.shape?.join()===row.shape.join()&&
      src.update.values.length===row.values.length&&finite(src.update.values)),'Gradyan şekli veya freeze uyuşmuyor: '+key);
    if (src.frozen) {
      traces.push(freeze({layer:row.layer,id:row.id,frozen:true,records:null,shape:row.shape}));
      return row;
    }
    const stored=moments[key];
    requireValue(!stored||stored.method===method,'Optimizer değişikliği için yeni optimizer durumu gerekli.');
    const step=(stored?.step??0)+1;
    const decay=row.decay?weightDecay:0;
    const records=freeze(row.values.map((weight,i)=>stepRow(weight,src.update.values[i],stored?.m[i]??0,stored?.v[i]??0,
      step,{method,lr,momentum,beta1,beta2,epsilon,decay})));
    moments[key]=freeze({method,step,m:freeze(records.map(row=>row.m)),v:freeze(records.map(row=>row.v))});
    traces.push(freeze({layer:row.layer,id:row.id,shape:row.shape,frozen:false,records,decay}));
    return freeze({...row,values:freeze(records.map(row=>row.next))});
  });
  const next=freeze({version,parameters:freeze(parameters),moments:freeze(moments),step:state.step+1,
    consumed:freeze([...state.consumed,gradient.snapshot_id])});
  return freeze({id:'weights.pending',base:state,gradient_id:gradient.snapshot_id,next,traces:freeze(traces),method});
}

export function commitUpdate(current,candidate) {
  requireValue(candidate?.id==='weights.pending'&&candidate.base===current&&!current.consumed.includes(candidate.gradient_id),
    'Commit yinelendi veya aday farklı θ sürümüne ait.');
  return candidate.next;
}

export function scheduledRate({kind='constant',unit='step',index,base,minimum=0,warmup=0,total=10}) {
  requireValue(['constant','linear_cosine'].includes(kind)&&['step','epoch'].includes(unit)&&Number.isSafeInteger(index)&&index>=0&&
    Number.isFinite(base)&&base>=0&&bounded(minimum,0,base)&&Number.isSafeInteger(total)&&total>0&&
    Number.isSafeInteger(warmup)&&warmup>=0&&warmup<total,'LR zamanlama girdileri geçersiz.');
  const ratio=Math.max(0,Math.min(1,(index-warmup)/(total-warmup)));
  const value=kind==='constant'?base:index<warmup?base*(index+1)/warmup:
    minimum+(base-minimum)*(1+Math.cos(Math.PI*ratio))/2;
  return freeze({kind,unit,index,base,value,phase:kind==='constant'?'constant':index<warmup?'warmup':'cosine'});
}

export function plateauRate(previous,{epoch,value},{base,factor=.5,patience=1,minDelta=0,minimum=0}) {
  requireValue(Number.isSafeInteger(epoch)&&epoch>(previous?.epoch??0)&&Number.isFinite(value)&&
    Number.isFinite(base)&&base>=0&&bounded(factor,0,1)&&factor>0&&factor<1&&
    Number.isSafeInteger(patience)&&patience>=0&&Number.isFinite(minDelta)&&minDelta>=0&&bounded(minimum,0,base),
  'Plateau epoch veya reçete geçersiz.');
  const improved=value<(previous?.best??Infinity)-minDelta;
  const bad=improved?0:(previous?.bad??0)+1;
  const reduced=bad>patience;
  const lr=previous?.lr??base;
  return freeze({kind:'plateau',unit:'epoch',epoch,value,best:improved?value:previous.best,
    bad:reduced?0:bad,lr:reduced?Math.max(minimum,lr*factor):lr,reduced,improved,version:'absolute-min-v1'});
}
