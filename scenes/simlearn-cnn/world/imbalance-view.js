import * as THREE from 'three';
import { classNames } from '../engine/curation.js';
import { color,valueText as val } from './design.js';
import { policyNames } from './imbalance-controls.js';

export const IMBALANCE_TARGET=[-48.6,.58,-16.4];
export const IMBALANCE_EYE=[-49.1,25.8,1.3];
const olive=0x607749,plum=0x68508a,gold=0xe4a74e,tints=[color.data,olive,plum];
export function buildImbalanceView(scene,d){
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group(),bars=new THREE.Group(),focal=new THREE.Group();
  root.name='O21 / Sınıf dengesizliği';
  root.position.set(IMBALANCE_TARGET[0],0,IMBALANCE_TARGET[2]);
  root.add(detail,overview);detail.add(bars,focal);scene.add(root);
  const labels=[],resources=[];
  const box=(g,x,y,z,w,h,l,hex)=>d.box(g,[x,y,z],[w,h,l],hex);
  function label(g,x,z,w,h,text='',y=-.335){
    const item=d.inscription(g,[x,y,z],w,h,{text,font:'740 72px Arial',ink:'#3a3024'});
    labels.push(item);return item;
  }
  function route(points,hex,dashed){
    const line=d.segmented(root,points,hex,dashed);
    resources.push(line.geometry,line.material);return line;
  }
  box(root,0,-.65,0,20.5,.22,10.1,color.graphite);
  box(root,0,-.49,0,20.3,.09,9.91,color.stone);
  box(root,0,-.40,0,20.08,.07,9.73,color.paper);
  label(root,-4.32,-4.37,10.57,1.02,'CNN / Sınıf dengesizliği');
  const title=label(root,4.97,-4.32,8.39,.67);
  const issue=label(detail,0,0,18.64,1.09);
  const note=label(detail,0,3.74,18.21,.59);
  const connectors=label(root,0,4.59,19.4,.48);
  const weightPoints=[[9.9,-.30,-2.8],[10.45,-.64,-2.8],[10.45,-.64,-20.3],[73.7,-.64,-20.3],[73.7,-.4,1.7]];
  const samplerPoints=[[9.9,-.30,2.8],[10.42,-.62,2.8],[24.6,-.62,2.8],[25.3,-.39,.6]];
  const links=[weightPoints,samplerPoints].map((points,i)=>({
    guide:route(points,tints[i],true),ready:route(points,tints[i],false),
  }));
  const panels=[-6.5,0,6.5].map((x,i)=>{
    box(overview,x,-.11,-.1,5.61,.43,5.14,tints[i]);
    box(bars,x,-.24,-.24,5.7,.18,5.65,color.stone);
    const title=label(bars,x,-3.48,5.33,.72,classNames[i]);
    const cells=[-1.4,0,1.4].map((dx,j)=>{
      const bar=box(bars,x+dx,.55,-.57,1.2,1.1,1.44,tints[i]);
      bar.userData.selection=i;
      const value=label(bars,x+dx,-.57,1.12,.47,'',1.10);
      const name=label(bars,x+dx,1.47,1.36,.50,'',-.145);
      return {bar,value,name};
    });
    return {title,cells,foot:label(bars,x,2.62,5.01,.57)};
  });
  const plots=[olive,plum].map((hex)=>{
    const beams=Array.from({length:9},()=>d.beam(focal,hex,.068));
    const dot=box(focal,0,1,0,.18,.18,.18,hex);
    return {beams,dot};
  });
  box(focal,0,-.23,-.5,17,.16,5.51,color.stone);
  label(focal,0,-3.56,17.15,.69,'Hard CE (zeytin)    /    Focal (mor)');
  const baseline=d.beam(focal,color.graphite,.045);
  baseline.join(new THREE.Vector3(-7.9,.18,-.55),new THREE.Vector3(7.9,.18,-.55));
  [0,.25,.50,.75,1].forEach(p=>label(focal,-7.9+15.8*p,1.87,1.92,.57,val(p),-.135));
  label(focal,0,2.51,4.52,.50,'Doğru sınıf olasılığı pᵧ',-.135);
  let near=false,targets=[];
  function paint(frame){
    const {snapshot,result,error,config}=frame,k=frame.selection??0;
    targets=[];
    title.setText(policyNames[config.policy]);
    issue.setText(error?'Q01 · '+error:'');
    const plotMode=!!result?.focal&&!error&&['focal','publish'].includes(snapshot.type);
    focal.visible=plotMode;
    bars.visible=!!result&&!error&&!plotMode;
    links.forEach(({guide,ready},i)=>{
      ready.visible=!error&&!frame.historical&&snapshot.state==='Q08'&&!!(i===0?result?.weights:result?.sampled);
      guide.visible=!ready.visible;
    });
    connectors.setText('L056 · Ağırlıklı CE  /  L057 · Replacement sampler');
    note.setText('');
    if(bars.visible){
      const {support,weights,sampled,diagnostic}=result;
      const mode=['ready','support'].includes(snapshot.type)?'natural':weights?'weights':sampled?'sampler':'natural';
      const compare=mode==='sampler';
      const seen=snapshot.type==='draws'||snapshot.type==='publish';
      const top=Math.max(...support.counts,...(compare?sampled.histogram:[]),...(compare?sampled.expected:[]),1);
      panels.forEach(({title,cells,foot},i)=>{
        title.setText((i===k?'▸ ':'')+classNames[i]);
        const list=compare?[support.counts[i],sampled.expected[i],seen?sampled.histogram[i]:null]:
          [support.counts[i],mode==='weights'?weights[i]:null,null];
        const names=compare?['Doğal','Beklenen','Gerçek']:['Doğal','wₖ',''];
        cells.forEach(({bar,value,name},j)=>{
          bar.visible=list[j]!=null;
          value.setText(bar.visible?val(list[j]):'',i===k?'#4c3019':'#fff9ef');
          name.setText(bar.visible?names[j]:'');
          if(!bar.visible)return;
          bar.scale.y=.15+2.12*list[j]/(mode==='weights'&&j===1?2:top);
          bar.position.y=.06+bar.scale.y/2;
          value.mesh.position.y=.071+bar.scale.y;
          bar.material=d.solid(i===k?gold:j===0?tints[i]:j===1?olive:plum);
          targets.push(bar);
        });
        foot.setText(support.groups[i]?support.groups[i]+' fiziksel grup':'S12 analitik adres');
      });
      note.setText(compare&&seen?'Tekrar '+sampled.repeats+' · '+(sampled.uniqueGroups?sampled.uniqueGroups+' grup':'S12 analitik çekiliş'):
        diagnostic&&snapshot.type==='contribution'?'Pay '+val(diagnostic.numerator)+' / '+val(diagnostic.denominator)+' = '+val(diagnostic.value):'Train N='+support.total);
    }
    if(plotMode){
      const points=result.curve,scale=Math.max(...points.flatMap(row=>[row.ce,row.focal]),1);
      const xyz=(p,v)=>new THREE.Vector3(-7.9+15.8*p,.23+v/scale*2.7,-.55);
      plots.forEach(({beams,dot},i)=>{
        const value=row=>i===0?row.ce:row.focal;
        beams.forEach((beam,j)=>beam.join(xyz(points[j].p,value(points[j])),xyz(points[j+1].p,value(points[j+1]))));
        dot.position.copy(xyz(result.focal.p,value(result.focal)));
      });
      note.setText('pᵧ='+val(result.focal.p)+' · CE '+val(result.focal.ce)+' · Focal '+val(result.focal.focal));
    }
  }
  function detailAt(on){near=on;detail.visible=near;overview.visible=!near;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});resources.forEach(item=>item.dispose());root.removeFromParent();}};
}
