import { RGBInputError, orientedShape, rgbFrame } from '../engine/rgb.js';
import { sha256 } from './local-intake.js';

function tiffOrientation(view,start,end) {
  if (start+8>end) return null;
  const order=view.getUint16(start);
  if (order!==0x4949 && order!==0x4d4d) return null;
  const little=order===0x4949;
  if (view.getUint16(start+2,little)!==42) return null;
  const directory=start+view.getUint32(start+4,little);
  if (directory<start+8 || directory+2>end) return null;
  const count=view.getUint16(directory,little);
  for (let i=directory+2;i+12<=end && i<directory+2+12*count;i+=12) {
    if (view.getUint16(i,little)===0x112 && view.getUint16(i+2,little)===3 && view.getUint32(i+4,little)===1) {
      return view.getUint16(i+8,little);
    }
  }
  return null;
}

export function headerFor(buffer) {
  const view=new DataView(buffer);
  const n=view.byteLength;
  if (n>=33 && view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a &&
    view.getUint32(12)===0x49484452) {
    const width=view.getUint32(16),height=view.getUint32(20);
    for (let i=8;i+12<=n;) {
      const end=i+8+view.getUint32(i);
      const kind=view.getUint32(i+4);
      if (end+4>n || kind===0x49454e44) break;
      if (kind===0x65584966) return {width,height,orientation:tiffOrientation(view,i+8,end)};
      i=end+4;
    }
    return {width,height,orientation:null};
  }
  if (n>=2 && view.getUint16(0)===0xffd8) {
    let width,height,orientation=null;
    for (let i=2;i+3<n;) {
      if (view.getUint8(i++)!==0xff) break;
      while (i<n && view.getUint8(i)===0xff) i++;
      if (i+3>n) break;
      const marker=view.getUint8(i++);
      if (marker===0xda || marker===0xd9) break;
      const end=i+view.getUint16(i);
      if (end>n || end<i+2) break;
      if (marker===0xe1 && end>=i+8 && view.getUint32(i+2)===0x45786966 && view.getUint16(i+6)===0) {
        orientation=tiffOrientation(view,i+8,end);
      } else if (marker>=0xc0 && marker<=0xcf && ![0xc4,0xc8,0xcc].includes(marker) && end>=i+8) {
        height=view.getUint16(i+3);
        width=view.getUint16(i+5);
      }
      i=end;
    }
    if (width && height) return {width,height,orientation};
  }
  throw new RGBInputError('JPEG veya PNG kare başlığı okunamadı.');
}

export async function decodeLocalRGB(file,ref) {
  const buffer=await file.arrayBuffer();
  if (await sha256(buffer)!==ref.content_hash) throw new RGBInputError(ref.sample_id+' · SHA-256 uyuşmuyor.');
  const {width,height,orientation}=headerFor(buffer);
  if (ref.orientation!=null && (orientation??1)!==ref.orientation) {
    throw new RGBInputError(ref.sample_id+' · Manifest ve EXIF yön kodları farklı.');
  }
  const [orientedW,orientedH]=orientedShape(width,height,orientation??1);
  let bitmap;
  try {
    bitmap=await createImageBitmap(file,{imageOrientation:'from-image',colorSpaceConversion:'default'});
    if (bitmap.width!==orientedW || bitmap.height!==orientedH) throw new RGBInputError('Tarayıcı EXIF boyutu ile dosya başlığı uyuşmuyor.');
    const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);
    const ctx=canvas.getContext('2d',{colorSpace:'srgb',willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);
    const rgba=ctx.getImageData(0,0,bitmap.width,bitmap.height).data;
    const rgb=new Uint8Array(bitmap.width*bitmap.height*3);
    for (let i=0,j=0;i<rgba.length;i+=4,j+=3) {
      if (rgba[i+3]!==255) throw new RGBInputError('RGB kaynağı saydam piksel içeriyor.');
      rgb[j]=rgba[i]; rgb[j+1]=rgba[i+1]; rgb[j+2]=rgba[i+2];
    }
    return Object.freeze({ image:rgbFrame(bitmap.width,bitmap.height,rgb),orientation:orientation??1,
      rawSize:Object.freeze([width,height]),sourceId:ref.rgb_source_id,hash:ref.content_hash });
  } catch (error) {
    throw new RGBInputError(ref.sample_id+' · '+(error instanceof RGBInputError?error.message:'RGB decode başarısız.')+' Dosyayı denetleyip yeniden bağlayın.');
  } finally {
    bitmap?.close();
  }
}
