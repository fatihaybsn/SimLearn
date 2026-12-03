import * as THREE from 'three';
import { normSelection } from '../state/bn-run.js';
import { cellAddress } from '../state/neuron-run.js';
import { color, valueText as val } from './design.js';

export const BN_TARGET=[32,0.25,17];
export const BN_EYE=[29,27,35];

const stageX=[-7,0,7];
const olive=0x657548, mutedOlive=0xc9d1ae, violet=0x70518e, gold=0xdfa040;
const stageHex=[color.data,olive,violet];
const progress={ready:0,samples:0,mean:1,variance:1,normalize:2,affine:3,pending:3,backward:3,
  'eval-read':1,'eval-normalize':2,'eval-affine':3,'eval-derivative':3,publish:3};

export function buildBNView(scene,d) {
  const root=new THREE.Group(), detail=new THREE.Group(), overview=new THREE.Group();
  root.name='O11 / BatchNorm ve running durum';
  root.position.set(BN_TARGET[0],0,BN_TARGET[2]);
  root.add(detail,overview);
  scene.add(root);
  const labels=[],resources=[];
  const box=(p,x,y,z,w,h,l,hex)=>d.box(p,[x,y,z],[w,h,l],hex);
  const label=(p,x,z,w,h,text='',y=-.32)=> {
    const item=d.inscription(p,[x,y,z],w,h,{text,font:'740 75px Arial',ink:'#3b3024'});
    labels.push(item);
    return item;
  };
  function trace(p,points,hex,dashed=false) {
    const line=d.segmented(p,points,hex,dashed);
    resources.push(line.geometry,line.material);
    return line;
  }
  box(root,0,-.62,0,22,.23,12.4,color.graphite);
  box(root,0,-.46,0,21.8,.1,12.2,color.stone);
  box(root,0,-.39,0,21.65,.055,12.05,color.paper);
  label(root,-4.7,-5.44,11.3,.96,'CNN / Normalizasyon');
  const status=label(root,5.5,-5.42,9.8,.69);
  const wait=label(detail,0,-.5,15,1.25);
  const tensorTitles=['Girdi x','Normalize x̂','Affine y'];
  const plates=stageX.map((x,i)=>{
    box(overview,x,-.17,-.33,5.85,.35,5.10,i===1?mutedOlive:i===0?color.dataPale:color.weightPale);
    box(detail,x,-.25,-.33,6.15,.18,5.1,color.stone);
    const header=label(detail,x,-3.77,6.05,.73,tensorTitles[i]);
    const footer=label(detail,x,2.67,6.5,.67);
    const geometry=d.boxGeometry;
    const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.86});
    const cells=new THREE.InstancedMesh(geometry,material,49);
    cells.count=0;
    cells.frustumCulled=false;
    detail.add(cells);
    resources.push(material,{dispose:()=>cells.dispose()});
    const pool=Array.from({length:4},()=>label(detail,x,0,1.4,.68));
    const layers=Array.from({length:3},()=>box(detail,x,0,0,1,.07,1,color.rail));
    return {header,footer,cells,pool,layers};
  });
  const stats=[
    {title:'Batch · μ, vᵦ, vᵤ',hex:olive},
    {title:'Running · Önce',hex:violet},
    {title:'Running · Aday',hex:violet},
  ].map(({title,hex},i)=>{
    const x=stageX[i];
    const bars=Array.from({length:3},(_,j)=>box(detail,x+(j-1)*.95,.05,4.03,.57,.22,.60,hex));
    const base=box(detail,x,-.08,4.03,3.5,.12,1,color.stone);
    const name=label(detail,x,4.89,6.21,.53,title);
    const values=label(detail,x,5.53,6.21,.61);
    return {bars,base,name,values,title};
  });
  const forward=trace(detail,[[-6,.09,1.97],[6,.09,1.97]],olive);
  const reverse=trace(detail,[[7,.13,2.19],[-7,.13,2.19]],violet,true);
  const arrows=[-3.55,3.55].map(x=>{
    const shape=new THREE.ConeGeometry(.19,.44,4);
    const mesh=new THREE.Mesh(shape,d.solid(olive));
    mesh.rotation.z=-Math.PI/2;
    mesh.position.set(x,.09,1.97);
    detail.add(mesh);
    resources.push(shape);
    return mesh;
  });
  const reverseHead=new THREE.Mesh(new THREE.ConeGeometry(.22,.54,4),d.solid(violet));
  reverseHead.rotation.z=Math.PI/2;
  reverseHead.position.set(-7,.13,2.19);
  detail.add(reverseHead);
  resources.push(reverseHead.geometry);

  const wireA=[[-8.5,-.30,-17],[-7.75,-.61,-17],[-7.75,-.61,-7.3],[-9.8,-.61,-7.3],[-9.8,-.24,-5.9]];
  const wireB=[[8.4,-.27,-5.9],[8.4,-.61,-6.7],[7.37,-.61,-6.7],[7.37,-.34,-10.04]];
  const routes=[wireA,wireB].map((points,i)=>({
    waiting:trace(root,points,stageHex[i],true),active:trace(root,points,stageHex[i]),
  }));
  const inputLabel=label(root,-7,-4.58,6.3,.47);
  const outputLabel=label(root,7,-4.58,6.3,.47);
  const mark=new THREE.Object3D(), tint=new THREE.Color();
  const hiddenLabels=pool=>pool.forEach(item=>item.setText(''));
  let focus=false,hitTargets=[];

  function paint(frame) {
    const {snapshot,config,result,error}=frame;
    const selected=error?null:normSelection(frame);
    wait.setText(error?'Q01 · '+(frame.stale?'Girdi sürümü değişti':'Girdi veya ayar bekliyor'):'');
    const upstream=config.source==='conv'&&!!result&&!frame.stale;
    const published=snapshot.state==='Q08'&&!frame.historical&&!frame.stale;
    routes[0].active.visible=upstream;
    routes[1].active.visible=published;
    routes.forEach(route=>{route.waiting.visible=!route.active.visible;});
    inputLabel.setText(upstream?'L027 · '+result.upstream.snapshot_id:'L027 · Conv girişi');
    outputLabel.setText(published?'L028 · '+snapshot.snapshot_id:'L028 · Aktivasyon çıkışı');
    status.setText(result?(config.method==='group'?'GroupNorm':'BatchNorm')+' · '+(selected?.pass.mode??'girdi bekliyor'):'O11 · Q01');
    hitTargets=[];
    const phase=progress[snapshot.type]??0;
    forward.visible=!!selected&&phase>=2;
    reverse.visible=reverseHead.visible=!!selected&&['backward','eval-derivative'].includes(snapshot.type);
    arrows.forEach((arrow,i)=>{arrow.visible=!!selected&&phase>=i+2;});
    if (!selected) {
      plates.forEach(({cells,pool,layers,footer})=>{
        cells.count=0;hiddenLabels(pool);layers.forEach(layer=>{layer.visible=false;});footer.setText('');
      });
      stats.forEach(({name,values,bars,base})=>{
        name.setText('');values.setText('');base.visible=false;bars.forEach(bar=>{bar.visible=false;});
      });
      return;
    }

    const {pass,cell,unit}=selected;
    const [n,c]=cellAddress(pass.shape,cell.i);
    const [N,C,H,W]=pass.shape;
    const area=H*W, start=(n*C+c)*area;
    const pitch=Math.min(1.6,4.95/Math.max(H,W));
    const gradient=snapshot.type==='backward'?result.gradient:snapshot.type==='eval-derivative'?result.evalGradient:null;
    const extract=[row=>row.x,row=>row.hat,row=>row.y];
    const scale=Math.max(1,...pass.cells.flatMap(row=>[
      Math.abs(row.x),phase>=2?Math.abs(row.hat):0,phase>=3?Math.abs(row.y):0]));
    const tensorAddress='N'+n+'/'+N+' · C'+c+'/'+C+' · '+H+'×'+W;
    plates.forEach(({cells,pool,layers,header,footer},i)=>{
      const visible=i===0||phase>=i+1;
      header.setText(tensorTitles[i]);
      footer.setText(visible?(i===0?tensorAddress:i===1?'x̂ seçili · '+val(cell.hat):
        gradient?'dx seçili · '+val(gradient.dx[cell.i]):'y seçili · '+val(cell.y)):'Hesap bekleniyor');
      cells.count=visible?area:0;
      layers.forEach((layer,j)=>{
        layer.visible=visible&&j<Math.min(3,N*C-1);
        layer.position.set(stageX[i]+.12*(j+1),-.09+.085*j,-.5-.145*(j+1));
        layer.scale.set(W*pitch+.16,.072,H*pitch+.16);
      });
      hiddenLabels(pool);
      if (!visible) return;
      hitTargets.push(cells);
      cells.userData.start=start;
      for (let j=0;j<area;j++) {
        const row=pass.cells[start+j], value=extract[i](row);
        const x=stageX[i]+(j%W-(W-1)/2)*pitch;
        const z=-.46+(Math.floor(j/W)-(H-1)/2)*pitch;
        const height=.15+Math.abs(value)/scale*.9;
        const picked=row.i===cell.i;
        mark.position.set(x,.18+height/2,z);
        mark.scale.set(pitch*(picked ? .94 : .83),height,pitch*(picked ? .94 : .83));
        mark.updateMatrix();
        cells.setMatrixAt(j,mark.matrix);
        tint.setHex(picked?gold:value<0?color.negative:stageHex[i]);
        cells.setColorAt(j,tint);
        const item=area<=4?pool[j]:picked?pool[0]:null;
        if (item) {
          item.mesh.position.set(x,.195+height,z);
          item.mesh.scale.set(pitch*.94,pitch*.57,1);
          item.setText(val(value),picked?'#432514':'#fff9ee');
        }
      }
      cells.instanceMatrix.needsUpdate=true;
      cells.instanceColor.needsUpdate=true;
    });
    const running=pass.running;
    const pending=phase===3&&['pending','backward','publish'].includes(snapshot.type)?pass.pending:null;
    const columns=[
      phase>0?[unit.mean,...(phase>=2||snapshot.type==='variance'||unit.fixed?[unit.variance]:[]),
        ...(!unit.fixed&&unit.unbiased!==null&&(phase>=2||snapshot.type==='variance')?[unit.unbiased]:[])]:[],
      phase>0&&running?[running.mean[c],running.variance[c]]:[],
      pending?[pending.mean[c],pending.variance[c]]:[],
    ];
    const magnitude=Math.max(1,...columns.flat().map(Math.abs));
    stats.forEach(({name,values,bars,base,title},i)=>{
      const column=columns[i];
      const titleText=i===0?(unit.fixed?'Eval · Sabit istatistik':pass.method==='group'?'Grup · μ, v':title):
        i===1&&unit.fixed?'Running · Salt okunur':title;
      name.setText(column.length?titleText:'');
      values.setText(column.map(val).join('   /   '));
      base.visible=column.length>0;
      bars.forEach((bar,j)=>{
        const value=column[j];
        bar.visible=value!==undefined;
        if (!bar.visible) return;
        bar.scale.y=.12+.88*Math.abs(value)/magnitude;
        bar.position.y=bar.scale.y/2-.02;
        bar.material=d.solid(value<0?color.negative:i===0?olive:violet);
      });
    });
  }
  function detailAt(near) {
    focus=near;
    detail.visible=near;
    overview.visible=!near;
  }
  detailAt(false);
  return {
    paint,detailAt,animate(){},
    targets:()=>focus?hitTargets:[],
    hit:({object,instanceId})=>instanceId===undefined?null:object.userData.start+instanceId,
    dispose() {
      labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      resources.forEach(resource=>resource.dispose());
      root.removeFromParent();
    },
  };
}
