import * as THREE from 'three';
import { color, valueText as val } from './design.js';

export const CALIBRATION_TARGET=[36.8,.58,-38.05];
export const CALIBRATION_EYE=[36.8,19.6,-22.5];
const plum=0x6b5088,olive=0x606d42,orange=0xaa4e2a;
const classes=['Cıvata','Somun','Pul'];
export const binName=bin=>'['+val(bin.lo)+', '+val(bin.hi)+(bin.closedHi?']':')');

export function buildCalibrationView(scene,d){
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='O25 · Kalibrasyon ve reddetme';
  root.position.set(CALIBRATION_TARGET[0],0,CALIBRATION_TARGET[2]);
  root.add(overview,detail);scene.add(root);
  const labels=[],edges=[];
  const box=(g,x,y,z,w,h,l,hex)=>d.box(g,[x,y,z],[w,h,l],hex);
  function label(g,x,z,w,h,text='',y=-.33){
    const item=d.inscription(g,[x,y,z],w,h,{text,font:'740 76px Arial',ink:'#3b3025'});
    labels.push(item);return item;
  }
  function line(points,hex,dashed=false){
    const item=d.segmented(root,points,hex,dashed);edges.push(item);return item;
  }
  box(root,0,-.62,0,21.83,.22,8.78,color.graphite);
  box(root,0,-.48,0,21.62,.09,8.55,color.stone);
  box(root,0,-.40,0,21.47,.067,8.42,color.paper);
  label(root,-6.02,-3.62,8.75,.86,'CNN / Kalibrasyon');
  const scope=label(root,5.65,-3.73,9.62,.66);
  const status=label(root,0,3.65,20.94,.57);
  const summary=label(detail,0,2.66,20.10,.57);
  const laneA=label(detail,-4.3,-2.56,9.6,.51);
  const laneB=label(detail,4.3,-2.56,9.6,.51);
  const legend=label(detail,0,-2.45,9.55,.51);
  const routes=[
    line([[-4,-.23,4.05],[-4,-.23,5.6]],plum,true),
    line([[-10.73,-.23,1.3],[-12,-.23,1.3]],olive,true),
  ];
  box(overview,-4.98,.12,-1,8.64,.88,4.1,color.weightPale);
  box(overview,4.98,.12,-1,8.64,.88,4.1,color.resultPale);
  const temperature=new THREE.Group(),reliability=new THREE.Group();
  detail.add(temperature,reliability);
  const confidenceTrack=box(reliability,0,-.21,1.92,18.4,.13,.16,color.rail);
  const cutoff=box(reliability,0,.04,1.92,.07,.38,.59,color.ink);
  const marks=Array.from({length:16},()=>box(reliability,0,0,1.92,.14,.32,.42,olive));
  const classBars=classes.map((name,i)=>{
    const offset=(i-1)*2.68;
    return [-4.82,4.82].map((x,j)=>{
      const group=x+offset,hex=j===0?orange:plum;
      box(temperature,group,-.2,-.46,2.28,.24,2.9,color.stone);
      const bar=box(temperature,group,.5,-.59,1.65,1,1.53,hex);
      bar.userData.selection=i;
      const number=label(temperature,group,-.59,1.59,.57,'',.97);
      label(temperature,group,1.44,2.2,.51,name);
      return {bar,number,hex};
    });
  });
  const bins=Array.from({length:5},()=>{
    const group=new THREE.Group();
    reliability.add(group);
    box(group,0,-.16,-.61,3.29,.18,3.3,color.stone);
    const bars=[plum,olive].map((hex,j)=>{
      const x=j===0?-.72:.72;
      const bar=box(group,x,.35,-.72,1.20,1,1.75,hex);
      return {bar,number:label(group,x,-.72,1.15,.7,'',.71),hex};
    });
    return {group,bars,number:label(group,0,1.28,3.14,.61)};
  });
  let near=false,targets=[];
  function paint(frame){
    const {config,snapshot,result,error,selection}=frame;
    const valSource=config.experiment==='val',isTemperature=config.experiment==='temperature',frozen=config.experiment==='frozen';
    const phase=snapshot.type,index=snapshot.index;
    const show=!!result&&!error,after=valSource?result?.after:result?.report;
    scope.setText(frozen?'L066 · Dondurulmuş test':valSource?'L053 · O30 Val / O25':isTemperature?'S13 · Logit → z/T → p':'S13 · Reliability / reddetme');
    temperature.visible=show&&isTemperature;reliability.visible=show&&!isTemperature;
    routes[0].visible=valSource&&show;
    routes[1].visible=valSource&&show&&phase==='publish';
    laneA.setText(show&&isTemperature?'T = 1':'');
    laneB.setText(show&&isTemperature?'T = '+val(config.temperature):'');
    legend.setText(show&&!isTemperature&&index>=2?'Güven / Doğruluk · ECE '+val(after.ece):'');
    targets=[];
    if(!show){
      summary.setText('');
      status.setText(error?(frozen?'Q01 · O22 test girdisi gerekli':'Q01 · O30 kalibrasyon girdisi gerekli'):'');
      return;
    }
    if(isTemperature){
      status.setText('S13 · Bağımsız analitik prob');
      const k=selection??result.before.y_pred;
      const scalePhase=['logits','scale'].includes(phase);
      summary.setText(index<1?'':phase==='logits'?'z = ['+result.before.logits.join(', ')+']':
        scalePhase?'z['+k+']/T = '+val(result.before.logits[k]/result.after.temperature):
        classes[k]+' · p '+val(result.before.p[k])+' → '+val(result.after.p[k])+' · Argmax '+classes[result.after.y_pred]);
      classBars.forEach((row,i)=>row.forEach(({bar,number,hex},j)=>{
        const score=j?result.after:result.before;
        const value=scalePhase?score.logits[i]/(phase==='logits'?1:score.temperature):score.p[i];
        bar.visible=index>=1&&(j===0||index>=2);
        number.setText(bar.visible?val(value):'','#fff8ea');
        if(!bar.visible)return;
        const height=.13+Math.min(2.4,Math.abs(value)*(scalePhase?1:2.65));
        bar.scale.y=height;bar.position.y=height/2-.05;number.mesh.position.y=height-.035;
        bar.material=d.solid(i===k?0x976628:hex);
        targets.push(bar);
      }));
      return;
    }
    const beforeFit=valSource&&['ready','baseline','fit'].includes(phase),chosen=after.bins[selection??0];
    const visible=valSource?index>=3:frozen?index>=1:index>=2;
    summary.setText(!visible?(valSource&&index>=1?'NLL '+val(result.before.nll)+' → '+val(result.after.nll)+
      ' · T '+val(result.draft.policy.temperature):index?'N = '+after.N:''):
      binName(chosen)+' · n '+chosen.count+' · Ortalama güven '+val(chosen.confidence)+' · Doğruluk '+val(chosen.accuracy)+
      ' · ECE katkısı '+val(chosen.contribution));
    status.setText(valSource?(beforeFit?'Val kalibrasyon · Test kilitli':
      phase==='publish'?'L059 → O26 · Test kilitli':'Val · T '+val(result.draft.policy.temperature)+' · Test kilitli'):
      (frozen?index>=2:index>=3)?'τ '+(after.rejectThreshold??'kapalı')+' · Coverage '+after.accepted+'/'+after.N+
      ' · Kabul doğruluğu '+val(after.selectiveAccuracy):'S13 · Analitik güven satırları');
    const review=valSource?index>=4:frozen?index>=2:index>=3;
    confidenceTrack.visible=review;
    cutoff.visible=review&&after.rejectThreshold!==null;
    cutoff.position.x=-9.2+18.4*(after.rejectThreshold??0);
    marks.forEach((mark,i)=>{
      const row=after.rows[i];
      mark.visible=review&&!!row;
      if(!mark.visible)return;
      mark.position.x=-9.2+18.4*row.confidence;
      mark.position.z=1.92+(i%3-1)*.21;
      mark.material=d.solid(row.accepted?olive:orange);
    });
    bins.forEach(({group,bars,number},i)=>{
      const bin=after.bins[i];
      group.visible=!!bin&&visible;
      if(!group.visible)return;
      group.position.x=(i-(after.bins.length-1)/2)*(after.bins.length===2?8.8:4.02);
      number.setText(binName(bin)+' · n='+bin.count);
      bars.forEach(({bar,number:text,hex},j)=>{
        const value=j?bin.accuracy:bin.confidence,level=.095+1.82*(value??0);
        bar.userData.selection=i;
        bar.scale.y=level;bar.position.y=level/2-.07;text.mesh.position.y=level-.055;
        text.setText(val(value),'#fff8ed');bar.material=d.solid(bin.count?(selection===i?[0x594071,0x43542a][j]:hex):color.graphite);
        targets.push(bar);
      });
    });
  }
  function detailAt(on){near=on;detail.visible=on;overview.visible=!on;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      edges.forEach(({geometry,material})=>{geometry.dispose();material.dispose();});root.removeFromParent();}};
}
