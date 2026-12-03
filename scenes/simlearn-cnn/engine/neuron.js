const freeze=Object.freeze;
export class NeuronInputError extends Error {}

function assert(condition,message) {
  if (!condition) throw new NeuronInputError(message);
}

const vector=value=>Array.isArray(value) && value.length>0 && value.every(Number.isFinite);
export const activationKinds=freeze(['relu','leaky_relu','sigmoid','tanh']);

export function affine(input,matrix,bias=null,weightVersion=null) {
  assert(vector(input) && Array.isArray(matrix) && matrix.length && matrix.every(row=>vector(row) && row.length===input.length),
    'W iç boyutu ile giriş vektörü uyuşmalı.');
  assert(bias===null || vector(bias) && bias.length===matrix.length,'Bias çıkış boyutuyla uyuşmalı.');
  const features=freeze([...input]);
  const rows=freeze(matrix.map((row,j)=>{
    let running=0;
    const terms=freeze(row.map((weight,i)=>{
      const x=features[i], product=x*weight;
      running+=product;
      assert(Number.isFinite(running),'Affine çarpımı veya toplamı Float64 sınırını aştı.');
      return freeze({i,j,x,weight,product,running});
    }));
    const shift=bias?.[j]??0;
    const value=running+shift;
    assert(Number.isFinite(value),'Affine bias toplamı Float64 sınırını aştı.');
    return freeze({index:j,terms,subtotal:running,bias:shift,value});
  }));
  const logits=freeze(rows.map(({value})=>value));
  return freeze({features,rows,logits,weightVersion,params:matrix.length*(input.length+Number(bias!==null))});
}

export function activationAt(z,kind,alpha=.01,upstream=1) {
  assert(Number.isFinite(z)&&Number.isFinite(upstream)&&Number.isFinite(alpha)&&alpha>0&&alpha<1,'Aktivasyon girdisi geçersiz.');
  let a,slope;
  switch (kind) {
    case 'relu': a=Math.max(z,0); slope=Number(z>0); break;
    case 'leaky_relu': a=z>=0?z:alpha*z; slope=z>0?1:alpha; break;
    case 'sigmoid': {
      const exp=Math.exp(-Math.abs(z));
      a=z>=0?1/(1+exp):exp/(1+exp);
      slope=a*(1-a);
      break;
    }
    case 'tanh': a=Math.tanh(z); slope=1-a*a; break;
    default: throw new NeuronInputError('Aktivasyon türü bilinmiyor.');
  }
  return freeze({z,a,slope,upstream,gradient:slope*upstream,open:slope>0,kind});
}

export function activateTensor(input,kind,alpha=.01) {
  assert(Array.isArray(input?.shape) && input.shape.length>0 && input.shape.every(n=>Number.isSafeInteger(n)&&n>0) &&
    input.shape.reduce((a,b)=>a*b,1)===input.values?.length && vector(input.values),'Aktivasyon tensör şekli veya değerleri geçersiz.');
  const cells=freeze(input.values.map(z=>activationAt(z,kind,alpha)));
  return freeze({shape:freeze([...input.shape]),values:freeze(cells.map(({a})=>a)),cells,
    slopes:freeze(cells.map(({slope})=>slope)),mask:freeze(cells.map(({open})=>open))});
}

export function weightFans(shape) {
  assert(Array.isArray(shape) && [2,4].includes(shape.length) && shape.every(n=>Number.isSafeInteger(n)&&n>0) &&
    Number.isSafeInteger(shape.reduce((a,b)=>a*b,1)),'Ağırlık şekli OI veya OIHW olmalı.');
  const field=shape.length===4?shape[2]*shape[3]:1;
  return freeze({fanIn:shape[1]*field,fanOut:shape[0]*field});
}

function normalStream(seed,layerId) {
  let state=(seed^0x811c9dc5)>>>0, spare=null, draws=0;
  for (const char of layerId) state=Math.imul(state^char.codePointAt(0),0x01000193)>>>0;
  function uniform() {
    state=(state+0x6d2b79f5)>>>0;
    let bits=Math.imul(state^(state>>>15),state|1);
    bits^=bits+Math.imul(bits^(bits>>>7),bits|61);
    draws++;
    return (((bits^(bits>>>14))>>>0)+0.5)/4294967296;
  }
  return {
    next() {
      if (spare!==null) {
        const saved=spare;
        spare=null;
        return saved;
      }
      const radius=Math.sqrt(-2*Math.log(uniform()));
      const phase=2*Math.PI*uniform();
      spare=radius*Math.sin(phase);
      return radius*Math.cos(phase);
    },
    count:()=>draws,
  };
}

function constant(size,value) {
  return freeze(Array(size).fill(value));
}

export function layerPlan(architecture) {
  const layers=architecture.blocks.map((block,i)=>freeze({
    id:'conv'+(i+1),shape:freeze([block.out_channels,block.in_channels/block.groups,block.kernel_size,block.kernel_size]),
    bias:block.bias,bn:block.normalization==='batch_norm_2d',method:'kaiming',
  }));
  layers.push(freeze({id:'head',shape:freeze([architecture.head.out_features,architecture.head.in_features]),
    bias:architecture.head.bias,bn:false,method:'xavier'}));
  return freeze(layers);
}

export function histogram(values,extent,bins=15) {
  const counts=Array(bins).fill(0);
  for (const value of values) {
    const index=Math.floor(bins*(value+extent)/(2*extent));
    counts[Math.min(bins-1,Math.max(0,index))]++;
  }
  return freeze(counts.map((count,i)=>freeze({count,left:extent*(2*i/bins-1),right:extent*(2*(i+1)/bins-1)})));
}

export function initializeWeights(layers,{seed,mode='scratch',method='plan',layerId,gain=1,version,existing}={}) {
  assert(['scratch','restore','preload'].includes(mode),'Başlangıç modu bilinmiyor.');
  if (mode!=='scratch') {
    assert(existing?.version && Array.isArray(existing.layers) && existing.layers.length===layers.length &&
      layers.every((spec,i)=>existing.layers[i]?.id===spec.id && existing.layers[i].shape?.length===spec.shape.length &&
        spec.shape.every((d,j)=>existing.layers[i].shape[j]===d) && vector(existing.layers[i].values) &&
        existing.layers[i].values.length===spec.shape.reduce((a,b)=>a*b,1)), 'Restore/preload için uyumlu ağırlık sürümü gerekiyor.');
    return existing;
  }
  assert(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff,'Seed 0…2³²−1 aralığında tamsayı olmalı.');
  assert(['plan','kaiming','xavier','zero'].includes(method) && Number.isFinite(gain) && gain>0 && version,'Başlatma reçetesi geçersiz.');
  assert(method==='plan'||layers.some(layer=>layer.id===layerId),'Başlatılacak katman bulunamadı.');
  const initialized=freeze(layers.map(spec=>{
    const shape=spec.shape;
    const rng=normalStream(seed,spec.id);
    const override=method!=='plan'&&layerId===spec.id;
    const policy=override?method:spec.method;
    const effectiveGain=override?gain:1;
    assert(['kaiming','xavier','zero'].includes(policy),'Katman başlatma reçetesi bulunamadı.');
    const {fanIn,fanOut}=weightFans(shape);
    const variance=policy==='kaiming'?2/fanIn:policy==='xavier'?2*effectiveGain**2/(fanIn+fanOut):0;
    assert(Number.isFinite(variance),'Başlatma varyansı Float64 sınırını aştı.');
    const sigma=Math.sqrt(variance);
    const count=shape.reduce((a,b)=>a*b,1);
    const values=freeze(Array.from({length:count},()=>sigma===0?0:sigma*rng.next()));
    const mean=values.reduce((sum,value)=>sum+value,0)/count;
    const realized=Math.sqrt(values.reduce((sum,value)=>sum+(value-mean)**2,0)/count);
    const extent=values.reduce((max,value)=>Math.max(max,Math.abs(value)),Math.max(sigma*3,0.01));
    const n=shape[0];
    const bn=spec.bn?freeze({gamma:constant(n,1),beta:constant(n,0),running_mean:constant(n,0),
      running_variance:constant(n,1),num_batches_tracked:0}):null;
    const binning=histogram(values,extent);
    return freeze({id:spec.id,shape,values,policy,fanIn,fanOut,variance,sigma,mean,realized,extent,binning,bn,
      bias:spec.bias?constant(n,0):null,draws:rng.count()});
  }));
  return freeze({version,seed,rng:'mulberry32-box-muller-v1',layers:initialized,optimizer:freeze({step:0,state:freeze({})})});
}

export function symmetryProbe(layer,source,kind,alpha) {
  const input=freeze(Array.from({length:layer.fanIn},(_,i)=>source[i%source.length]));
  const matrix=Array.from({length:Math.min(3,layer.shape[0])},(_,j)=>layer.values.slice(j*layer.fanIn,(j+1)*layer.fanIn));
  const trace=affine(input,matrix,layer.bias?.slice(0,matrix.length)??null);
  return freeze({trace,outputs:freeze(trace.logits.map(z=>activationAt(z,kind,alpha)))});
}
