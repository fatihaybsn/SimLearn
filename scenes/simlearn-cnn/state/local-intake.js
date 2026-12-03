function nativeChannels(bytes) {
  if (bytes.length>=26 && [137,80,78,71,13,10,26,10].every((byte,i)=>bytes[i]===byte)) {
    return { 0:1,2:3,3:3,4:2,6:4 }[bytes[25]];
  }
  if (bytes[0]!==255 || bytes[1]!==216) return undefined;
  const frameMarkers=new Set([192,193,194,195,197,198,199,201,202,203,205,206,207]);
  for (let index=2;index+9<bytes.length;) {
    if (bytes[index++]!==255) return undefined;
    while (bytes[index]===255) index++;
    const marker=bytes[index++];
    const length=bytes[index]*256+bytes[index+1];
    if (length<2 || index+length>bytes.length) return undefined;
    if (frameMarkers.has(marker) && length>=8) return bytes[index+7];
    index+=length;
  }
  return undefined;
}

export async function sha256(buffer) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),
    (byte)=>byte.toString(16).padStart(2,'0')).join('');
}

async function inspectFile(file) {
  const buffer=await file.arrayBuffer();
  const hash=await sha256(buffer);
  let decodable=false;
  try {
    const image=await createImageBitmap(file);
    decodable=image.width>0 && image.height>0;
    image.close();
  } catch { /* Decode failure is a decision input. */ }
  return {
    content_hash:hash,
    checks:{ decodable, channels:nativeChannels(new Uint8Array(buffer)),inspection:'local_bytes' },
  };
}

export async function readLocalManifest(file, files) {
  const source=JSON.parse(await file.text());
  if (!Array.isArray(source?.samples)) throw new Error('Manifest samples dizisi içermeli.');
  const images=new Map();
  for (const image of files) {
    if (images.has(image.name)) throw new Error('Aynı ada sahip iki kare seçildi.');
    images.set(image.name,image);
  }
  const probes=new Map();
  const samples=[];
  for (const row of source.samples) {
    if (row==null || typeof row!=='object') throw new Error('Manifest kaydı nesne olmalı.');
    const image=images.get(row.rgb_source_id);
    if (image) {
      const declaredHash=row.content_hash;
      if (declaredHash!=null && typeof declaredHash!=='string') throw new Error('content_hash metin olmalı.');
      const blobResult = await (probes.get(image) ?? (()=> {
        const probe=inspectFile(image);
        probes.set(image,probe);
        return probe;
      })());
      const integrity=!declaredHash || declaredHash.toLowerCase()===blobResult.content_hash;
      samples.push({ ...row,content_hash:blobResult.content_hash,
        checks:{ ...row.checks,...blobResult.checks,integrity } });
    } else {
      samples.push({ ...row,checks:{ ...row.checks,inspection:'reported' } });
    }
  }
  return { ...source,samples };
}
