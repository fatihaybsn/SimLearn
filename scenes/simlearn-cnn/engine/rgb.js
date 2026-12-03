export class RGBInputError extends Error {}

const buffers = new WeakMap();
export const roundHalfUp = value => Math.floor(value + 0.5);
const clampU8 = value => Math.max(0, Math.min(255, roundHalfUp(value)));
const frozen = values => Object.freeze(values);
const pixelAt = (data, width, x, y) => Array.from(data.subarray((y * width + x) * 3, (y * width + x) * 3 + 3));

export function rgbFrame(width, height, values) {
  if (![width,height].every(n => Number.isInteger(n) && n > 0) ||
    !(values instanceof Uint8Array) || values.length !== 3 * width * height) {
    throw new RGBInputError('RGB kaynağı pozitif HWC uint8 biçiminde olmalı.');
  }
  const data = values.slice();
  const frame = frozen({
    width,height,shape:frozen([height,width,3]), bytes:() => data.slice(),
    pixel(x,y) {
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= width || y < 0 || y >= height) {
        throw new RGBInputError('Piksel koordinatı kare dışında.');
      }
      return frozen(pixelAt(data,width,x,y));
    },
  });
  buffers.set(frame,data);
  return frame;
}

export function orientedShape(w,h,orientation) {
  if (!Number.isInteger(orientation) || orientation < 1 || orientation > 8) throw new RGBInputError('EXIF yön kodu geçersiz.');
  return orientation >= 5 ? [h,w] : [w,h];
}

function orientationMap(w,h,code) {
  return [
    (x,y)=>[x,y],(x,y)=>[w-1-x,y],(x,y)=>[w-1-x,h-1-y],(x,y)=>[x,h-1-y],
    (x,y)=>[y,x],(x,y)=>[h-1-y,x],(x,y)=>[h-1-y,w-1-x],(x,y)=>[y,w-1-x],
  ][code-1];
}

export function rawAddress(width,height,orientation,x,y) {
  const [w,h]=orientedShape(width,height,orientation);
  const reverse=orientation===6?8:orientation===8?6:orientation;
  return frozen(orientationMap(w,h,reverse)(x,y));
}

export function orientRGB(input,orientation) {
  const {width:w,height:h}=input;
  const [width,height]=orientedShape(w,h,orientation);
  if (orientation===1) return input;
  const data=new Uint8Array(width*height*3);
  const read=buffers.get(input);
  const map=orientationMap(w,h,orientation);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const [a,b]=map(x,y);
    const i=(y*w+x)*3;
    data.set(read.subarray(i,i+3),(b*width+a)*3);
  }
  return rgbFrame(width,height,data);
}

export function makeAnalyticFrame(fixture) {
  const [w,h]=fixture.dimensions_wh;
  const data=new Uint8Array(w*h*3);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const radius=((x-80)/4)**2+((y-50)/3)**2;
    data.set(radius>=4 && radius<=81 ? [178,183,190] : fixture.background_rgb,(y*w+x)*3);
  }
  const [x,y]=fixture.probe.xy;
  data.set(fixture.probe.rgb,(y*w+x)*3);
  return rgbFrame(w,h,data);
}

function drawsFor(seed,sampleId,epoch) {
  let state=(seed^0x811c9dc5)>>>0;
  for (const char of sampleId+'\u0000'+epoch) state=Math.imul(state^char.codePointAt(0),0x01000193)>>>0;
  const next=()=>{
    state=(state+0x6d2b79f5)>>>0;
    let value=Math.imul(state^(state>>>15),state|1);
    value^=value+Math.imul(value^(value>>>7),value|61);
    return ((value^(value>>>14))>>>0)/4294967296;
  };
  return [next(),next()];
}

export function augmentation(source,{sampleId,split,truth,policy,seed,epoch,probability,range,fixed,crop,subject}) {
  if (!['train','val','test'].includes(split)) throw new RGBInputError('Bölüm bilinmiyor.');
  if (split!=='train' || policy==='off') {
    return frozen({image:source,trace:null,rngDraws:0,crop:null});
  }
  if (!['seeded','fixture'].includes(policy) || !sampleId || !Number.isSafeInteger(epoch) || epoch<1 ||
    !Number.isInteger(seed) || seed<0 || seed>0xffffffff ||
    !Number.isFinite(probability) || probability<0 || probability>1 || !Array.isArray(range) ||
    range.length!==2 || !range.every(Number.isFinite) || range[0]<=0 || range[1]<range[0]) {
    throw new RGBInputError('Artırma parametreleri geçersiz.');
  }
  const {width:w,height:h}=source;
  if (crop && (!crop.every(Number.isInteger) || crop.length!==4 || crop[0]<0 || crop[1]<0 ||
    crop[2]<=crop[0] || crop[3]<=crop[1] || crop[2]>w || crop[3]>h ||
    !subject || subject[0]<crop[0] || subject[1]<crop[1] || subject[2]>crop[2] || subject[3]>crop[3])) {
    throw new RGBInputError('Kırpma durduruldu. Nesnenin tamamının kadrajda kaldığı doğrulanamadı.');
  }
  if (policy==='fixture' && (typeof fixed?.flip!=='boolean' || !Number.isFinite(fixed.brightness) || fixed.brightness<=0)) {
    throw new RGBInputError('Sabit S02 çekilişi hazır değil.');
  }
  const draws=policy==='seeded'?drawsFor(seed,sampleId,epoch):[];
  const flip=policy==='seeded'?draws[0]<probability:fixed.flip;
  const brightness=policy==='seeded'?range[0]+(range[1]-range[0])*draws[1]:fixed.brightness;
  const [left,top,right,bottom]=crop??[0,0,w,h];
  const width=right-left, height=bottom-top;
  const address=(x,y)=>frozen([left+(flip?width-1-x:x),top+y]);
  const input=buffers.get(source);
  const output=new Uint8Array(width*height*3), flipped=new Uint8Array(output.length);
  const cropped=crop?new Uint8Array(output.length):null;
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const a=left+(flip?width-1-x:x);
    const i=((top+y)*w+a)*3;
    const j=(y*width+x)*3;
    if (cropped) {
      const start=((top+y)*w+left+x)*3;
      cropped.set(input.subarray(start,start+3),j);
    }
    for (let c=0;c<3;c++) {
      flipped[j+c]=input[i+c];
      output[j+c]=clampU8(flipped[j+c]*brightness);
    }
  }
  const trace=frozen({parent_id:sampleId,truth,policy,rng:policy==='seeded'?'mulberry32-v1':null,seed,epoch,
    draws:frozen(draws),flip,brightness,crop:crop?frozen([...crop]):null,address,
    brightnessAt(rgb,progress) {
      const factor=1+(brightness-1)*progress;
      return frozen(rgb.map(value=>clampU8(value*factor)));
    },
    forward(x,y) {
      if (x<left || x>=right || y<top || y>=bottom) return null;
      return frozen([flip?right-1-x:x-left,y-top]);
    },
  });
  return frozen({image:rgbFrame(width,height,output),flipped:rgbFrame(width,height,flipped),cropped:cropped?rgbFrame(width,height,cropped):null,trace,rngDraws:draws.length,crop:trace.crop});
}

export const kernelVersion='triangle-centers-v1';
export function axisWeights(source,target,first=0,count=target-first) {
  if (![source,target].every(n=>Number.isInteger(n) && n>0)) throw new RGBInputError('Resize ekseni pozitif olmalı.');
  const ratio=source/target;
  const radius=Math.max(1,ratio);
  return frozen(Array.from({length:count},(_,j)=>{
    const center=(first+j+0.5)*ratio-0.5;
    const weights=[];
    for (let i=Math.max(0,Math.ceil(center-radius));i<=Math.min(source-1,Math.floor(center+radius));i++) {
      const weight=1-Math.abs(i-center)/radius;
      if (weight>0) weights.push({index:i,weight});
    }
    const sum=weights.reduce((total,{weight})=>total+weight,0);
    return frozen(weights.map(({index,weight})=>frozen({index,weight:weight/sum})));
  }));
}

export function resizeRGB(input,{size,mode,padRGB}) {
  if (!Number.isInteger(size) || size<1 || !['fit','stretch','center'].includes(mode) ||
    padRGB?.length!==3 || !padRGB.every(u=>Number.isInteger(u)&&u>=0&&u<=255)) throw new RGBInputError('Boyutlandırma reçetesi geçersiz.');
  const {width:w,height:h}=input;
  const scale=mode==='fit'?size/Math.max(w,h):size/Math.min(w,h);
  const [width,height]=mode==='stretch'?[size,size]:[w,h].map(n=>Math.max(1,roundHalfUp(n*scale)));
  const dw=Math.max(0,size-width), dh=Math.max(0,size-height);
  const left=Math.floor(dw/2), top=Math.floor(dh/2);
  const pad=frozen([left,top,dw-left,dh-top]);
  const cropX=Math.floor(Math.max(0,width-size)/2), cropY=Math.floor(Math.max(0,height-size)/2);
  const trim=frozen([cropX,cropY,Math.max(0,width-size)-cropX,Math.max(0,height-size)-cropY]);
  const source=buffers.get(input);
  // Evaluate only addresses that survive center trim. Keep the separable pass in Float64.
  const keepW=Math.min(size,width);
  const keepH=Math.min(size,height);
  const tapX=axisWeights(w,width,cropX,keepW),tapY=axisWeights(h,height,cropY,keepH);
  const horizontal=new Float64Array(h*keepW*3);
  for (let y=0;y<h;y++) for (let x=0;x<keepW;x++) {
    const j=(y*keepW+x)*3;
    for (const tap of tapX[x]) {
      const i=(y*w+tap.index)*3;
      for (let c=0;c<3;c++) horizontal[j+c]+=tap.weight*source[i+c];
    }
  }
  const values=new Uint8Array(size*size*3);
  for (let i=0;i<values.length;i+=3) values.set(padRGB,i);
  for (let y=0;y<keepH;y++) for (let x=0;x<keepW;x++) {
    for (let c=0;c<3;c++) {
      let value=0;
      for (const tap of tapY[y]) value+=tap.weight*horizontal[(tap.index*keepW+x)*3+c];
      values[((y+top)*size+x+left)*3+c]=clampU8(value);
    }
  }
  const image=rgbFrame(size,size,values);
  function pixelTrace(x,y) {
    const rgb=image.pixel(x,y);
    const a=x-left,b=y-top;
    if (a<0 || a>=keepW || b<0 || b>=keepH) return frozen({xy:frozen([x,y]),rgb,padding:true,terms:frozen([])});
    const tapsX=tapX[a],tapsY=tapY[b];
    const terms=tapsY.flatMap(v=>tapsX.map(u=>frozen({
      xy:frozen([u.index,v.index]),wx:u.weight,wy:v.weight,weight:u.weight*v.weight,rgb:input.pixel(u.index,v.index),
    })));
    const sum=[0,1,2].map(c=>tapsY.reduce((total,tap)=>total+tap.weight*horizontal[(tap.index*keepW+a)*3+c],0));
    return frozen({xy:frozen([x,y]),rgb,padding:false,terms:frozen(terms),sum:frozen(sum),resizeXY:frozen([a+cropX,b+cropY])});
  }
  return frozen({image,mode,kernel:kernelVersion,resized:frozen([width,height]),pad,trim,pixelTrace});
}

export function statsFitter(recipeId) {
  const mean=[0,0,0], sum=[0,0,0];
  let count=0;
  const ids=[];
  return Object.freeze({
    add(image,sampleId) {
      if (ids.includes(sampleId)) throw new RGBInputError('Train-fit örnek kimliği tekrarlanıyor.');
      const data=buffers.get(image);
      for (let i=0;i<data.length;i+=3) {
        count++;
        for (let c=0;c<3;c++) {
          const value=data[i+c]/255;
          const delta=value-mean[c];
          mean[c]+=delta/count;
          sum[c]+=delta*(value-mean[c]);
        }
      }
      ids.push(sampleId);
    },
    result() {
      if (count===0) throw new RGBInputError('Train-fit için piksel yok.');
      return frozen({recipeId,origin:'train-fit',count,mean:frozen([...mean]),
        std:frozen(sum.map(m2=>Math.sqrt(Math.max(m2,0)/count))),sample_ids:frozen([...ids])});
    },
  });
}

export function standardize(rgb,stats,{divisor,floor}) {
  return frozen(rgb.map((value,c)=>(value/divisor-stats.mean[c])/Math.max(stats.std[c],floor)));
}

export function chwTensor(image,stats,recipe) {
  if (stats?.recipeId!==recipe.id || ![stats.mean,stats.std].every(values=>
    values?.length===3 && values.every(value=>Number.isFinite(value)&&value>=0)) ||
    ![recipe.divisor,recipe.floor].every(value=>Number.isFinite(value)&&value>0)) {
    throw new RGBInputError('Normalize için aynı reçeteden geçerli kanal istatistikleri gerekli.');
  }
  const {width,height}=image;
  const data=buffers.get(image);
  const area=width*height;
  const values=Array(3*area);
  for (let c=0;c<3;c++) {
    const denominator=Math.max(stats.std[c],recipe.floor);
    for (let i=0;i<area;i++) values[c*area+i]=(data[i*3+c]/recipe.divisor-stats.mean[c])/denominator;
  }
  return frozen({shape:frozen([3,height,width]),values:frozen(values)});
}

export function stackTensors(items,{targets=false}={}) {
  const replacement=items.some(row=>row.drawId!=null);
  const addresses=items.map(row=>replacement?row.drawId:row.id);
  if (!items.length||items.some(({id})=>typeof id!=='string'||!id)||
    addresses.some(id=>typeof id!=='string'||!id)||new Set(addresses).size!==items.length) {
    throw new RGBInputError('Batch boş veya örnek/çekiliş kimliği yinelenmiş.');
  }
  const shape=items[0].tensor.shape;
  if (shape.length!==3 || shape[0]!==3 || !shape.every(n=>Number.isInteger(n)&&n>0)) throw new RGBInputError('CHW şekli geçersiz.');
  const elements=shape.reduce((a,b)=>a*b,1);
  if (items.some(({tensor})=>tensor.shape.length!==3 || !shape.every((n,i)=>n===tensor.shape[i]) ||
    tensor.values.length!==elements || !tensor.values.every(Number.isFinite))) throw new RGBInputError('Farklı veya geçersiz CHW şekilleri aynı batch’e alınamaz.');
  if (targets && items.some(({truth})=>![0,1,2].includes(truth))) throw new RGBInputError('Yetkili sınıf hedefi batch ile hizalanamadı.');
  return frozen({
    X:frozen({shape:frozen([items.length,...shape]),values:frozen(items.flatMap(({tensor})=>tensor.values))}),
    sample_refs:frozen(items.map(({id,groupId,revision,drawId})=>frozen({sample_id:id,group_id:groupId??null,revision,
      ...(replacement?{draw_id:drawId}:{}),
    }))),
    targets:targets?frozen(items.map(({truth})=>truth)):null,
  });
}
