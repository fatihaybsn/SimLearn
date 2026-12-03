import { normBackward } from './batchnorm.js';
import { poolBackward } from './pooling.js';

const freeze=Object.freeze;
export class BackwardInputError extends Error {}
const size=shape=>shape.reduce((total,n)=>total*n,1);

function requireValue(ok,message) {
  if (!ok) throw new BackwardInputError(message);
}

function validateVector(values,length,name) {
  requireValue(values?.length===length&&Array.from(values).every(Number.isFinite),name+' şekli veya sonlu değer sayısı geçersiz.');
}

function tensor(shape,values) {
  validateVector(values,size(shape),'Gradyan');
  return freeze({shape:freeze([...shape]),values:freeze(Array.from(values))});
}

export function denseBackward(traces,dy) {
  const C=traces[0]?.rows.length,F=traces[0]?.features.length,N=traces.length;
  requireValue(C>0&&F>0&&traces.every(row=>row.rows.length===C&&row.features.length===F),'O07 affine cache eksik veya uyumsuz.');
  validateVector(dy,N*C,'dlogits');
  const dx=new Float64Array(N*F),dw=new Float64Array(C*F),db=new Float64Array(C);
  traces.forEach(({rows},i)=>rows.forEach((row,c)=>{
    const sensitivity=dy[i*C+c];
    db[c]+=sensitivity;
    row.terms.forEach(({x,weight},j)=>{
      dw[c*F+j]+=x*sensitivity;
      dx[i*F+j]+=weight*sensitivity;
    });
  }));
  return freeze({dx:tensor([N,F],dx),dw:tensor([C,F],dw),db:tensor([C],db)});
}

export function activationBackward(cache,dy) {
  validateVector(dy,cache.cells.length,'Aktivasyon üst gradyanı');
  return tensor(cache.shape,cache.cells.map((entry,i)=>entry.slope*dy[i]));
}

export function dropoutBackward(trace,dy) {
  requireValue(trace?.mode==='train'&&Array.isArray(trace.mask)&&Number.isFinite(trace.scale)&&trace.scale>=1&&
    trace.mask.length===dy?.length&&trace.mask.every(value=>value===0||value===1),'Dropout training maskesi veya ölçeği geçersiz.');
  return tensor(trace.shape,trace.mask.map((keep,i)=>keep*trace.scale*dy[i]));
}

export function mergeGradients(...branches) {
  requireValue(branches.length>0&&branches.every(({shape})=>shape.join()===branches[0].shape.join()),'Residual gradyan şekilleri uyuşmuyor.');
  return tensor(branches[0].shape,branches[0].values.map((_,i)=>branches.reduce((sum,branch)=>sum+branch.values[i],0)));
}

export function convolutionBackward(engine,dy,{bias=true}={}) {
  validateVector(dy,engine.size,'Konvolüsyon üst gradyanı');
  const [N,C,H,W]=engine.inputShape,[F,G,KH,KW]=engine.kernelShape,[,,OH,OW]=engine.shape;
  const dx=new Float64Array(size(engine.inputShape)),dk=new Float64Array(size(engine.kernelShape));
  const db=bias?new Float64Array(F):null;
  const {stride:[sh,sw],padding:[ph,pw],dilation:[dh,dw],groups}=engine;
  for (let n=0;n<N;n++) for (let f=0;f<F;f++) {
    const group=Math.floor(f/(F/groups));
    for (let i=0;i<OH;i++) for (let j=0;j<OW;j++) {
      const grad=dy[((n*F+f)*OH+i)*OW+j];
      if (grad===0) continue;
      if (db) db[f]+=grad;
      for (let local=0;local<G;local++) {
        const c=group*G+local;
        for (let u=0;u<KH;u++) for (let v=0;v<KW;v++) {
          const h=i*sh-ph+u*dh,w=j*sw-pw+v*dw;
          if (h<0||h>=H||w<0||w>=W) continue;
          const input=((n*C+c)*H+h)*W+w,weight=((f*G+local)*KH+u)*KW+v;
          dk[weight]+=engine.inputAt(n,c,h,w)*grad;
          dx[input]+=engine.weightAt(f,local,u,v)*grad;
        }
      }
    }
  }
  return freeze({engine,dy:tensor(engine.shape,dy),dx:tensor(engine.inputShape,dx),
    dk:tensor(engine.kernelShape,dk),db:db?tensor([F],db):null});
}

export function contributionTrace(trace,kind,address) {
  const {engine,dy}=trace;
  const forKernel=kind==='dk';
  const shape=forKernel?engine.kernelShape:engine.inputShape;
  requireValue(['dx','dk'].includes(kind)&&address?.length===4&&address.every((v,i)=>Number.isInteger(v)&&v>=0&&v<shape[i]),
    'Seçilen gradyan adresi sınırlar dışında.');
  const rows=[];
  let sum=0;
  const [,C,H,W]=engine.inputShape,[,G,KH,KW]=engine.kernelShape,[N,F,OH,OW]=engine.shape;
  const [a,b,h,w]=address;
  const outputs=F/engine.groups;
  const group=forKernel?Math.floor(a/outputs):Math.floor(b/G);
  const firstFilter=forKernel?a:group*outputs, filterLimit=forKernel?a+1:firstFilter+outputs;
  const firstSample=forKernel?0:a,sampleLimit=forKernel?N:a+1;
  for (let n=firstSample;n<sampleLimit;n++) for (let f=firstFilter;f<filterLimit;f++) {
    for (let i=0;i<OH;i++) for (let j=0;j<OW;j++) {
      const [top,left]=[i*engine.stride[0]-engine.padding[0],j*engine.stride[1]-engine.padding[1]];
      const [du,dv]=engine.dilation;
      const [u,v]=forKernel?[h,w]:[(h-top)/du,(w-left)/dv];
      if (!Number.isInteger(u)||!Number.isInteger(v)||u<0||u>=KH||v<0||v>=KW) continue;
      const coord=forKernel?[n,group*G+b,top+u*du,left+v*dv]:address;
      const [,c,y,x]=coord;
      const padded=y<0||y>=H||x<0||x>=W;
      const operand=padded?0:forKernel?engine.inputAt(n,c,y,x):engine.weightAt(f,b%G,u,v);
      const grad=dy.values[((n*F+f)*OH+i)*OW+j];
      const product=grad*operand;
      sum+=product;
      rows.push(freeze({out:freeze([n,f,i,j]),input:freeze([...coord]),kernel:freeze([f,c%G,u,v]),padded,operand,grad,product,sum}));
    }
  }
  return freeze({kind,address:freeze([...address]),rows:freeze(rows),sum,tensor:kind==='dk'?trace.dk:trace.dx});
}

export function residualBackward(dy,{projection=null}={}) {
  const trace=projection?convolutionBackward(projection,dy.values,{bias:false}):null;
  return freeze({main:dy,skip:trace?.dx??dy,projection:trace});
}

export function clipParameters(parameters,{freezeLayer=null,maxNorm=0}={}) {
  requireValue(Number.isFinite(maxNorm)&&maxNorm>=0,'Global clip sınırı negatif veya sonlu olmayan değer olamaz.');
  const active=parameters.filter(item=>item.layer!==freezeLayer);
  const norm=active.reduce((all,row)=>row.gradient.values.reduce((value,g)=>Math.hypot(value,g),all),0);
  requireValue(Number.isFinite(norm),'Global gradyan normu Float64 sınırını aştı.');
  const factor=maxNorm>0&&norm>maxNorm?maxNorm/norm:1;
  const gradients=freeze(parameters.map(row=>freeze({...row,frozen:row.layer===freezeLayer,
    update:row.layer===freezeLayer?null:tensor(row.gradient.shape,row.gradient.values.map(value=>value*factor))})));
  return freeze({norm,factor,gradients});
}

export function backboneBackward(forward,dy) {
  requireValue(forward.layers?.length&&forward.head?.length&&forward.layers.every(block=>block.norm.mode==='train'),
    'L040 · O28 train cache gerekli. Eval ileri izi geri yayılım açmaz.');
  const dense=denseBackward(forward.head,dy);
  const last=forward.layers.at(-1);
  const [N,C,H,W]=last.output.shape;
  const dGap=forward.dropout?dropoutBackward(forward.dropout,dense.dx.values):dense.dx;
  const spread=tensor(last.output.shape,Array.from({length:N*C*H*W},(_,i)=>dGap.values[Math.floor(i/(H*W))]/(H*W)));
  let chain=spread;
  const reversed=[...forward.layers].reverse().map(block=>{
    const grad=chain;
    const pools=freeze([...block.pools].reverse().map(pool=>{
      chain=poolBackward(pool,chain.values);
      return chain;
    }));
    const dReLU=activationBackward(block.activation,chain.values);
    const bn=normBackward(block.norm,dReLU.values);
    chain=tensor(block.norm.shape,bn.dx);
    const convs=freeze([...block.convs].reverse().map(({engine})=>{
      const conv=convolutionBackward(engine,chain.values,{bias:false});
      chain=conv.dx;
      return conv;
    }).reverse());
    return freeze({id:block.id,grad,pools,dReLU,bn,convs,dx:chain});
  });
  return freeze({dense,gap:spread,blocks:freeze(reversed.reverse()),dx:chain});
}
