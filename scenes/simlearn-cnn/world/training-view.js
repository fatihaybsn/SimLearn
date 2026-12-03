import * as THREE from 'three';
import { color,valueText as val } from './design.js';
import { seenEpochs } from '../state/training-run.js';

export const TRAINING_TARGET=[-14.0,.5,-15.8];
export const TRAINING_EYE=[-14.1,24.5,3.0];
const olive=0x637549,plum=0x70518e,gold=0xe2a248;
const cells=24;
export function buildTrainingView(scene,d){
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='O15 / O18 / O29 · Eğitim';
  root.position.set(TRAINING_TARGET[0],0,TRAINING_TARGET[2]);
  root.add(detail,overview);scene.add(root);
  const labels=[],resources=[];
  const box=(g,x,y,z,w,h,l,hex)=>d.box(g,[x,y,z],[w,h,l],hex);
  function label(g,x,z,w,h,text='',y=-.33){
    const item=d.inscription(g,[x,y,z],w,h,{text,font:'740 74px Arial',ink:'#3b3024'});
    labels.push(item);return item;
  }
  function wire(points,hex,dashed){
    const line=d.segmented(root,points,hex,dashed);
    resources.push(line.geometry,line.material);return line;
  }
  box(root,0,-.64,0,19.1,.22,8.7,color.graphite);
  box(root,0,-.50,0,18.9,.09,8.5,color.stone);
  box(root,0,-.41,0,18.7,.067,8.3,color.paper);
  label(root,-4.55,-3.65,9.21,.92,'CNN / Mini-batch ve eğitim');
  const title=label(root,4.71,-3.59,8.33,.62);
  const footer=label(detail,0,3.48,17.92,.62);
  label(root,0,3.98,17.92,.53,'O15 · Batch planı  /  O18 · Head girişi  /  O29 · Ortak commit');
  const issue=label(detail,0,0,17.3,1);
  const order=new THREE.Group(),regular=new THREE.Group(),commit=new THREE.Group(),curve=new THREE.Group();
  detail.add(order,regular,commit,curve);
  for(let i=0;i<4;i++) box(overview,(i-1.5)*4,-.10,0,3.4,.48,4.01,i%2?color.weightPale:color.resultPale);
  const route=wire([[-9.19,-.30,1.4],[-9.95,-.62,1.4],[-10.0,-.62,23.2],[-11.15,-.35,23.55]],olive,true);
  const routes=wire([[-9.19,-.30,1.4],[-9.95,-.62,1.4],[-10.0,-.62,23.2],[-11.15,-.35,23.55]],olive,false);
  const trays=Array.from({length:cells},(_,i)=>{
    const x=-7.96+(i%12)*1.45,z=-1.4+Math.floor(i/12)*2.19;
    const bar=box(order,x,.1,z,1.11,.55,1.44,olive);
    const num=label(order,x,z,1.04,.52,'',.4);
    return {bar,num};
  });
  const stats=[-5,0,5].map((x,i)=>{
    box(regular,x,-.25,-.19,4.76,.17,4.82,color.stone);
    label(regular,x,-2.95,4.71,.61,['GAP x','Maske','Head girişi'][i]);
    return Array.from({length:3},(_,j)=>{
      const bar=box(regular,x+(j-1)*1.29,.4,-.12,1.1,.61,1.21,olive);
      const text=label(regular,x+(j-1)*1.29,-.12,1.04,.54,'',.7);
      return {bar,text};
    });
  });
  const updates=[-6,-2,2,6].map((x,i)=>{
    box(commit,x,-.23,-.3,3.47,.18,4.11,color.stone);
    const slab=box(commit,x,.55,-.58,2.5,1.35,2.13,i%2?plum:olive);
    const state=label(commit,x,1.18,3.39,.58);
    label(commit,x,-2.83,3.39,.58,['Mikro','θ','Optimizer','Global step'][i]);
    return {slab,state};
  });
  const epochs=Array.from({length:5},(_,i)=>{
    const x=(i-2)*3.28;
    label(curve,x,1.9,2.43,.55,'Epoch '+(i+1));
    return [olive,plum].map((tint,j)=>{
      const bar=box(curve,x+(j-.5)*.98,.2,-.34,.81,1,.85,tint);
      const text=label(curve,x+(j-.5)*.98,-.34,.77,.46,'',.6);
      bar.userData.selection=i;
      return {bar,text};
    });
  });
  const guides=wire([[-7.2,.17,1.77],[7.2,.17,1.77]],olive,false);
  let near=false,targets=[];
  function paint(frame){
    const {snapshot,result,config,selection,error}=frame;
    targets=[];
    title.setText(snapshot.scenario_id+' · '+snapshot.op_id);
    issue.setText(error?'Q01 · '+error:'');
    order.visible=!!result?.plan&&!error;
    regular.visible=!!result?.drop&&!error;
    commit.visible=!!result?.committed&&!error;
    curve.visible=!!result?.curves&&!error;
    routes.visible=order.visible&&snapshot.state==='Q08'&&config.source==='linked'&&!frame.historical;
    route.visible=!routes.visible;
    guides.visible=commit.visible;
    footer.setText('');
    if(order.visible){
      const selected=selection??config.batchIndex;
      const start=Math.floor(selected/cells)*cells;
      const window=result.plan.windows[Math.floor(selected/result.plan.accumulation)];
      for(const [j,{bar,num}] of trays.entries()){
        const index=start+j,batch=result.plan.batches[index];
        bar.visible=!!batch;
        num.setText(batch?String(index)+' · '+batch.rows.length:'',index===selected?'#3c2917':'#fff9ef');
        if(!batch) continue;
        bar.scale.y=.12+batch.rows.length/result.plan.batchSize*.95;
        bar.position.y=.04+bar.scale.y/2;
        num.mesh.position.y=.054+bar.scale.y;
        bar.material=d.solid(index===selected?gold:window.micros.includes(index)?plum:olive);
        bar.userData.selection=index;
        targets.push(bar);
      }
      footer.setText(snapshot.type==='reduce'?'S09 · '+val(result.total.numerator)+' / '+result.total.denominator+' = '+val(result.total.mean):
        'Epoch '+result.plan.epoch+' · Batch '+selected+' · Mikro pencere '+window.index);
    }
    if(regular.visible){
      const sample=selection??0,C=result.x.shape[1],take=vs=>vs.slice(sample*C,sample*C+Math.min(3,C));
      const values=[take(result.x.values),take(result.drop.dropout.mask),take(result.drop.headInput.values)];
      const scale=values.flat().reduce((max,x)=>Math.max(max,Math.abs(x)),1);
      stats.forEach((group,k)=>group.forEach(({bar,text},j)=>{
        const value=values[k][j];
        bar.visible=value!==undefined&&(k===0||snapshot.index>0);
        text.setText(bar.visible?val(value):'','#fff9ef');
        if(!bar.visible)return;
        bar.scale.y=.19+1.07*Math.abs(value)/(k===1?1:scale);
        bar.position.y=.11+bar.scale.y/2;
        text.mesh.position.y=.124+bar.scale.y;
        bar.material=d.solid(value<0?plum:k===1?0xa36329:olive);
      }));
      footer.setText('Örnek N='+sample+' · '+config.mode+(snapshot.index?' · Ölçek '+val(result.drop.dropout.scale):''));
    }
    if(commit.visible){
      const published=['commit','publish'].includes(snapshot.type);
      const metrics=published?result.committed:result.model;
      const drafted=['draft','commit','publish'].includes(snapshot.type);
      const texts=[snapshot.index>0?'1 kayıt':'Pencere açık',published?'Yeni sürüm':drafted?'Aday':'Önceki sürüm',
        'step '+metrics.theta.step,'step '+metrics.globalStep];
      updates.forEach(({slab,state},i)=>{
        slab.material=d.solid(published?olive:drafted&&i===1?gold:plum);
        state.setText(texts[i]);
      });
      footer.setText(published?'Tek O29 commit · '+metrics.theta.version:snapshot.type==='retry'?'İlk aday reddedildi · Aynı mikro kaydı':'Mikro kayıt ve ağırlık adayı');
    }
    if(curve.visible){
      const count=seenEpochs(result,snapshot);
      epochs.forEach((columns,i)=>columns.forEach(({bar,text},j)=>{
        bar.visible=i<count;
        const row=result.curves[i],value=j===0?row.train_ce:row.val_ce;
        text.setText(bar.visible?val(value):'','#fff9ee');
        if(!bar.visible)return;
        bar.scale.y=.18+2.14*value;
        bar.position.y=.06+bar.scale.y/2;
        text.mesh.position.y=.076+bar.scale.y;
        targets.push(bar);
      }));
      footer.setText('S10 temsili · Sol sütun Train CE  /  Sağ sütun Val CE');
    }
  }
  function detailAt(on){near=on;detail.visible=near;overview.visible=!near;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});resources.forEach(item=>item.dispose());root.removeFromParent();}};
}
