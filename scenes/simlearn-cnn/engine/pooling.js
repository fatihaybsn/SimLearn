const freeze=Object.freeze;
export class PoolingInputError extends Error {}

function assert(valid,message) {
  if (!valid) throw new PoolingInputError(message);
}

function pair(values,min,label) {
  assert(values?.length===2 && values.every(v=>Number.isSafeInteger(v)&&v>=min),label+' için iki geçerli H/W parametresi gerekli.');
  return freeze([...values]);
}

function volume(shape) {
  return shape.reduce((size,n)=>size*n,1);
}

function tensor(input) {
  const shape=input?.shape;
  assert(Array.isArray(shape)&&shape.length===4&&shape.every(n=>Number.isSafeInteger(n)&&n>0)&&
    Number.isSafeInteger(volume(shape))&&input.values?.length===volume(shape),'NCHW şekli ile eleman sayısı uyuşmuyor.');
  const values=Array.from(input.values);
  assert(values.every(Number.isFinite),'NCHW değerleri sonlu olmalı.');
  return freeze({shape:freeze([...shape]),values:freeze(values)});
}

function address([,c,h,w],i) {
  return freeze([Math.floor(i/(c*h*w)),Math.floor(i/(h*w))%c,Math.floor(i/w)%h,i%w]);
}

const outputDim=(n,k,s,p,d=1)=>Math.floor((n+2*p-d*(k-1)-1)/s)+1;
const validIndex=(v,size)=>v>=0&&v<size;

export function spatialPool(input,options) {
  const source=tensor(input);
  const [n,c,h,w]=source.shape;
  const {kind}=options;
  assert(['max','average','gap'].includes(kind),'Pooling türü geçersiz.');
  const isGap=kind==='gap';
  const kernel=isGap?freeze([h,w]):pair(options.kernel,1,'Pencere');
  const stride=isGap?freeze([1,1]):pair(options.stride,1,'Stride');
  const pad=isGap?freeze([0,0]):pair(options.pad,0,'Padding');
  const [oh,ow]=[h,w].map((n,i)=>outputDim(n,kernel[i],stride[i],pad[i]));
  const shape=freeze([n,c,oh,ow]);
  assert(oh>0&&ow>0&&Number.isSafeInteger(volume(shape)),'Pencere girdiye sığmıyor.');
  const records=freeze(Array.from({length:volume(shape)},(_,i)=>{
    const coord=address(shape,i);
    const [sample,channel,y,x]=coord;
    const origin=freeze([y*stride[0]-pad[0],x*stride[1]-pad[1]]);
    const raw=[];
    let sum=0,valid=0,winner=null,maximum=-Infinity;
    for (let u=0;u<kernel[0];u++) for (let v=0;v<kernel[1];v++) {
      const sy=origin[0]+u,sx=origin[1]+v;
      const inside=validIndex(sy,h)&&validIndex(sx,w);
      const index=inside?((sample*c+channel)*h+sy)*w+sx:null;
      const value=inside?source.values[index]:null;
      if (inside) {
        valid++;
        if (kind==='max') {
          if (value>maximum) { maximum=value;winner=raw.length; }
        } else {
          sum+=value;
        }
      }
      raw.push({index,value,hw:freeze([sy,sx]),padded:!inside});
    }
    assert(valid>0,'Boş pooling penceresi · '+coord.join(', '));
    assert(kind==='max'||Number.isFinite(sum),'Pooling toplamı Float64 sınırını aştı.');
    const terms=freeze(raw.map((term,j)=>freeze({...term,winner:j===winner,share:term.padded?0:
      kind==='max'?Number(j===winner):1/valid})));
    return freeze({coord,origin,terms,count:valid,sum:kind==='max'?null:sum,winner:winner===null?null:terms[winner],
      value:kind==='max'?maximum:sum/valid});
  }));
  const values=freeze(records.map(row=>row.value));
  const dense=isGap?freeze({shape:freeze([n,c]),values}):null;
  return freeze({source,kind,kernel,stride,pad,shape,values,dense,records});
}

export function spatialMeanFeatures(map) {
  assert(map?.shape?.[0]===1,'Mikro başlık bir NCHW örneği bekliyor.');
  const {records}=spatialPool(map,{kind:'gap'});
  return freeze(records.map(row=>freeze({channel:row.coord[1],values:freeze(row.terms.map(t=>t.value)),
    sum:row.sum,divisor:row.count,mean:row.value})));
}

export function poolBackward(pool,upstream) {
  assert(pool?.records.length===upstream?.length&&Array.from(upstream).every(Number.isFinite),'Gradyan şekli pooling çıkışıyla uyuşmuyor.');
  const values=Array(pool.source.values.length).fill(0);
  const scatter=freeze(pool.records.map((row,output)=>{
    const amount=upstream[output];
    const terms=row.terms.filter(({share})=>share>0);
    return freeze(terms.map(({index,hw,share})=>{
      const add=amount*share;
      values[index]+=add;
      assert(Number.isFinite(values[index]),'Gradyan toplamı Float64 sınırını aştı.');
      return freeze({index,hw,share,upstream:amount,add,running:values[index]});
    }));
  }));
  return freeze({shape:pool.source.shape,values:freeze(values),scatter});
}

export function spatialPlan(inputHW,operators) {
  const shape=pair(inputHW,1,'Girdi');
  let prior=freeze({shape,r:freeze([1,1]),jump:freeze([1,1]),start:freeze([.5,.5]),id:'input'});
  const rows=[prior];
  for (const spec of operators) {
    const kernel=pair(spec.kernel,1,'Pencere');
    const stride=pair(spec.stride,1,'Stride');
    const pad=pair(spec.pad,0,'Padding');
    const dilation=pair(spec.dilation??[1,1],1,'Dilation');
    const effective=freeze(kernel.map((k,i)=>1+dilation[i]*(k-1)));
    const size=freeze(prior.shape.map((n,i)=>outputDim(n,kernel[i],stride[i],pad[i],dilation[i])));
    assert(size.every(n=>Number.isSafeInteger(n)&&n>0),'Alıcı alan katmanının çıkış şekli geçersiz: '+spec.id);
    const r=freeze(prior.r.map((n,i)=>n+(effective[i]-1)*prior.jump[i]));
    const jump=freeze(prior.jump.map((n,i)=>n*stride[i]));
    const start=freeze(prior.start.map((n,i)=>n+((effective[i]-1)/2-pad[i])*prior.jump[i]));
    assert([...r,...jump].every(Number.isSafeInteger)&&start.every(Number.isFinite),'Alıcı alan eksen sınırı aşıldı.');
    prior=freeze({id:spec.id,shape:size,kernel,stride,pad,dilation,effective,r,jump,start});
    rows.push(prior);
  }
  return freeze(rows);
}

function expandAxis(indices,row,axis,limit=null) {
  const out=new Set();
  for (const pos of indices) for (let i=0;i<row.kernel[axis];i++) {
    const index=pos*row.stride[axis]-row.pad[axis]+i*row.dilation[axis];
    if (limit===null||validIndex(index,limit)) out.add(index);
  }
  return freeze([...out].sort((a,b)=>a-b));
}

export function receptiveFootprint(plan,stage,output) {
  const target=plan[stage];
  assert(target&&output.length===2&&output.every((v,i)=>Number.isInteger(v)&&validIndex(v,target.shape[i])),
    'Çıkış hücresi katman sınırları dışında.');
  let theory=output.map(n=>freeze([n])), reached=theory;
  const stack=Array(stage+1);
  for (let i=stage;i>=0;i--) {
    const row=plan[i];
    const bounds=freeze(theory.map(axis=>freeze([axis[0],axis.at(-1)+1])));
    stack[i]=freeze({row,theory:freeze(theory),reached:freeze(reached),bounds,
      theoreticalCount:volume(theory.map(a=>a.length)),realCount:volume(reached.map(a=>a.length))});
    if (i===0) break;
    theory=theory.map((axis,j)=>expandAxis(axis,row,j));
    reached=reached.map((axis,j)=>expandAxis(axis,row,j,plan[i-1].shape[j]));
  }
  return freeze({stage,output:freeze([...output]),stack:freeze(stack),input:stack[0]});
}

export function headCosts(shape,outputs) {
  const [,c,h,w]=shape;
  const formats=[['GAP',c],['Flatten',c*h*w]];
  return freeze(formats.map(([name,features])=>freeze({name,features,parameters:(features+1)*outputs,mac:features*outputs})));
}
