import * as THREE from 'three';

export const spectrum=Object.freeze({
  amber:0xffad62, jade:0x72e2b3, orchid:0xe99ad7, violet:0xb7a1ff,
  red:0xff886f, green:0x87dc80, blue:0x97b4ff, white:0xfff0df,
});
const indexOf=(n,c,h,w,C,H,W)=>((n*C+c)*H+h)*W+w;
export function tensorCell(tensor,[n,c,h,w]){
  const [,C,H,W]=tensor.shape;
  return tensor.values[indexOf(n,c,h,w,C,H,W)];
}

// The surrounding scene shares geometries. These small optical details are visible only in close view.
export function makeOptics(){
  const sphere=new THREE.SphereGeometry(1,24,16);
  const ring=new THREE.TorusGeometry(1,.033,7,64);
  const plane=new THREE.PlaneGeometry();
  const unit=new THREE.CylinderGeometry(1,1,1,7);
  const assets=[sphere,ring,plane,unit];
  const colors=new Map();
  const up=new THREE.Vector3(0,1,0);
  const delta=new THREE.Vector3();
  function basic(hex){
    if(!colors.has(hex)){
      const material=new THREE.MeshBasicMaterial({color:hex,toneMapped:false});
      colors.set(hex,material);
      assets.push(material);
    }
    return colors.get(hex);
  }
  function orb(parent,hex,radius){
    const group=new THREE.Group();
    const material=new THREE.ShaderMaterial({
      uniforms:{tint:{value:new THREE.Color(hex)},signal:{value:0}},
      vertexShader:`
        varying vec3 vNormal;
        varying vec3 vEye;
        varying vec3 vLocal;
        void main() {
          vLocal = position;
          vec4 eye = modelViewMatrix * vec4(position,1.0);
          vEye = normalize(-eye.xyz);
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader:`
        uniform vec3 tint;
        uniform float signal;
        varying vec3 vNormal;
        varying vec3 vEye;
        varying vec3 vLocal;
        void main() {
          vec3 n = normalize(vNormal);
          vec3 v = normalize(vEye);
          float face = max(dot(n,v),0.0);
          float rim = pow(1.0-face,2.7);
          float key = pow(max(dot(reflect(-normalize(vec3(-0.56,0.8,0.6)),n),v),0.0),18.0);
          float strands = pow(0.5+0.5*sin(18.0*vLocal.y + 5.0*sin(5.0*vLocal.x) + 4.0*vLocal.z),6.0);
          vec3 ink = vec3(0.017,0.012,0.023) + tint * (0.13*face + 0.70*rim
            + signal*(0.17+0.40*strands)*face);
          ink += vec3(1.0,0.88,0.73)*key*0.78;
          gl_FragColor = vec4(ink,1.0);
          #include <colorspace_fragment>
        }`,
    });
    assets.push(material);
    const shell=new THREE.Mesh(sphere,material);
    const halo=new THREE.Mesh(ring,basic(hex));
    halo.scale.setScalar(1.11);
    halo.rotation.set(.46,.46,.13);
    group.scale.setScalar(radius);
    group.add(shell,halo);
    parent.add(group);
    return {group,shell,signal(value,next=hex){
      material.uniforms.tint.value.setHex(next);
      material.uniforms.signal.value=value;
      halo.material=basic(next);
      halo.visible=value>.07;
    }};
  }
  function conductor(parent,hex,radius=.027){
    const mesh=new THREE.Mesh(unit,basic(hex));
    parent.add(mesh);
    return {mesh,join(a,b,next=hex){
      delta.subVectors(b,a);
      mesh.position.copy(a).addScaledVector(delta,.5);
      mesh.scale.set(radius,delta.length(),radius);
      mesh.quaternion.setFromUnitVectors(up,delta.normalize());
      mesh.material=basic(next);
    }};
  }
  function light(parent,hex,radius=.13){
    const mesh=new THREE.Mesh(sphere,basic(hex));
    mesh.scale.setScalar(radius);
    parent.add(mesh);
    return mesh;
  }
  function aperture(parent,hex,radius){
    const mesh=new THREE.Mesh(ring,basic(hex));
    mesh.scale.setScalar(radius);
    parent.add(mesh);
    return mesh;
  }
  function plate(parent){
    const material=new THREE.MeshBasicMaterial({toneMapped:false,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(plane,material);
    parent.add(mesh);
    assets.push(material);
    let key=[],map;
    function set(next,build){
      if(next.length===key.length&&next.every((part,i)=>part===key[i]))return;
      key=next;
      const {bytes,width,height}=build();
      map?.dispose();
      map=new THREE.DataTexture(bytes,width,height);
      map.colorSpace=THREE.SRGBColorSpace;
      map.magFilter=map.minFilter=THREE.NearestFilter;
      map.flipY=true;
      map.needsUpdate=true;
      material.map=map;
      material.needsUpdate=true;
      mesh.userData.imageSize=[width,height];
    }
    return {mesh,set,dispose:()=>map?.dispose()};
  }
  return {orb,conductor,light,aperture,plate,basic,sphere,dispose:()=>assets.forEach(asset=>asset.dispose())};
}

export function rgbSurface(image){
  const rgb=image.bytes();
  const bytes=new Uint8Array(image.width*image.height*4);
  for(let i=0,j=0;i<rgb.length;i+=3,j+=4){
    bytes[j]=rgb[i];bytes[j+1]=rgb[i+1];bytes[j+2]=rgb[i+2];bytes[j+3]=255;
  }
  return {bytes,width:image.width,height:image.height};
}

export function channelSurface(tensor,n,c,{limit=null}={}){
  const [,C,height,width]=tensor.shape;
  const start=indexOf(n,c,0,0,C,height,width);
  const size=height*width,bytes=new Uint8Array(size*4);
  let maximum=limit;
  if(maximum===null){
    maximum=.001;
    for(let i=0;i<size;i++)maximum=Math.max(maximum,Math.abs(tensor.values[start+i]));
  }
  for(let i=0;i<size;i++){
    const value=tensor.values[start+i];
    const strength=Math.min(1,Math.abs(value)/maximum);
    const tint=value<0?[167,139,249]:[255,180,101];
    for(let k=0;k<3;k++)bytes[4*i+k]=Math.round(23+(tint[k]-23)*strength);
    bytes[4*i+3]=255;
  }
  return {bytes,width,height};
}

export function verticalLabel(design,parent,x,y,z,width,height,text='',style={}){
  const label=design.inscription(parent,[x,y,z],width,height,{text,font:'700 65px Arial',...style});
  label.mesh.rotation.x=0;
  return label;
}
