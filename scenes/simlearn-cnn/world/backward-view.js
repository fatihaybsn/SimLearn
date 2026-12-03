import * as THREE from 'three';
import { backwardProbe } from '../state/backward-run.js';
import { color, valueText as val } from './design.js';

export const BACKWARD_TARGET=[11.4,.65,19.2];
export const BACKWARD_EYE=[10.4,25.7,37.6];
const signed=value=>value===0?color.stone:value<0?color.negative:color.positive;
const axes=[-7,-2.3,2.3,7];
const stages=['dX','dK / db','GAP / Maske','dlogits / Dense'];
const progress={ready:0,dense:1,gap:2,mask:2,bn:2,kernel:3,input:4,clip:4,publish:4};

export function buildBackwardView(scene,d) {
  const root=new THREE.Group(), detail=new THREE.Group(), overview=new THREE.Group();
  root.name='O16 / Geri yayılım';
  root.position.set(BACKWARD_TARGET[0],0,BACKWARD_TARGET[2]);
  root.add(detail,overview);
  scene.add(root);
  const resources=[],labels=[];
  const box=(parent,x,y,z,w,h,l,hex)=>d.box(parent,[x,y,z],[w,h,l],hex);
  function label(parent,x,z,w,h,text='',y=-.33) {
    const item=d.inscription(parent,[x,y,z],w,h,{text,font:'740 74px Arial',ink:'#3a3024'});
    labels.push(item);
    return item;
  }
  function wire(parent,points,hex,dashed=false) {
    const line=d.segmented(parent,points,hex,dashed);
    resources.push(line.geometry,line.material);
    return line;
  }
  box(root,0,-.65,0,19.15,.22,10.4,color.graphite);
  box(root,0,-.49,0,18.95,.09,10.2,color.stone);
  box(root,0,-.405,0,18.8,.07,10.02,color.paper);
  label(root,-4.5,-4.44,8.27,.99,'CNN / Geri yayılım');
  const source=label(root,4.48,-4.43,8.31,.58);
  const issue=label(detail,0,0,16.2,1.2);
  const formula=label(detail,0,3.12,16.66,.59);
  const product=label(detail,0,4.35,17.82,.71);
  const outbound=[[9.42,-.304,-.10],[9.70,-.62,0]];
  wire(root,outbound,color.weight,true);
  const inbound=wire(root,outbound,color.weight);
  const exit=wire(root,[[-7.03,-.275,4.93],[-7.03,-.62,5.9],[-5.05,-.62,8.1]],color.weight,true);
  const groups=axes.map((x,i)=>{
    box(overview,x,-.13,0,4.07,.41,4.71,i%2?color.dataPale:color.weightPale);
    box(detail,x,-.24,-.28,4.2,.18,5.71,color.stone);
    label(detail,x,-3.01,4.14,.54,stages[i],-.136);
    const bins=Array.from({length:4},(_,j)=>{
      const dx=(j%2-.5)*1.36,dz=(Math.floor(j/2)-.5)*1.6;
      const bar=box(detail,x+dx,.22,-.47+dz,1.23,.54,1.21,color.weight);
      const text=label(detail,x+dx,-.47+dz,1.19,.53,'',.51);
      return {bar,text};
    });
    return {bins,foot:label(detail,x,1.89,4.14,.52,'',-.136)};
  });
  const lines=axes.slice(1).map(x=>d.beam(detail,color.weight,.082));
  const heads=lines.map((_,i)=>{
    const geometry=new THREE.ConeGeometry(.22,.5,4),mesh=new THREE.Mesh(geometry,d.solid(color.weight));
    mesh.rotation.z=Math.PI/2;
    mesh.position.set((axes[i]+axes[i+1])/2,.15,1.22);
    detail.add(mesh);
    resources.push(geometry);
    return mesh;
  });
  let near=false,targets=[];
  function paint(frame) {
    const {snapshot,result,error,config}=frame;
    const phase=progress[snapshot.type]??0;
    const probe=result&&!error&&phase>=3?backwardProbe(frame):null;
    targets=[];
    source.setText(result?'θ · '+snapshot.weight_version:'L039 · O14');
    issue.setText(error?'Q01 · '+error:'');
    inbound.visible=!error&&!!result&&config.source==='linked'&&!frame.historical;
    exit.material.opacity=!error&&snapshot.state==='Q08' ? .85 : .33;
    const conv=result?.convs[probe?.selection.conv??0].trace;
    const middle=snapshot.type==='gap'?result.spread??result.gap:result?.dZ??result?.blocks[0]?.dReLU;
    const arrays=[
      phase>=4?conv?.dx.values.slice(0,4):null,
      probe?probe.rows.slice(0,4).map(row=>row.product):null,
      phase>=2?middle?.values.slice(0,4):null,
      phase>=1?result.port.values.slice(0,4):null,
    ];
    formula.setText(probe?(probe.id+' · '+(probe.kind==='dk'?'dK':'dX')+'['+probe.address.join(', ')+'] · '+probe.rows.length+' katkı'):'');
    product.setText(probe?probe.rows.slice(0,4).map(({grad,operand})=>val(grad)+' × '+val(operand)).join(' + ')+
      (probe.rows.length>4?' + …':'')+' = '+val(probe.sum):'');
    groups.forEach(({bins,foot},i)=>{
      const values=error?null:arrays[i];
      const scale=values?.reduce((max,value)=>Math.max(max,Math.abs(value)),.02)??1;
      foot.setText(values?(i===1?'Pencere katkıları':i===2?(snapshot.type==='gap'?'GAP dağıtımı':'dZ · İlk hücreler'):
        i===3?'Sınıf sırası':'NCHW · İlk hücreler'):'Bekleniyor');
      bins.forEach(({bar,text},j)=>{
        const value=values?.[j];
        bar.visible=value!==undefined;
        text.setText(bar.visible?val(value):'',value===0?'#3b3024':'#fff9ee');
        if (!bar.visible) return;
        bar.scale.y=.14+.79*Math.abs(value)/scale;
        bar.position.y=.085+bar.scale.y/2;
        bar.material=d.solid(i===1&&probe.selection.term===j?0xcf702f:signed(value));
        text.mesh.position.y=.097+bar.scale.y;
        if (i===1) {bar.userData.selection={term:j};targets.push(bar);}
      });
    });
    lines.forEach((beam,i)=>{
      const open=!error&&phase>=4-i;
      beam.join(new THREE.Vector3(axes[i+1]-1.32,.15,1.22),new THREE.Vector3(axes[i]+1.32,.15,1.22),open?1:0);
      heads[i].visible=open;
    });
  }
  function detailAt(visible){near=visible;detail.visible=near;overview.visible=!near;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose() {
      labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      resources.forEach(item=>item.dispose());
      root.removeFromParent();
    }};
}
