import * as THREE from 'three';
import { classNames } from '../engine/curation.js';
import { metricProbe } from '../state/metric-run.js';
import { color,valueText as val } from './design.js';

export const METRIC_TARGET=[57.8,.65,-25.25];
export const METRIC_EYE=[57.0,27.1,-5.75];
const olive=0x657746,plum=0x6c528e,gold=0xe4a04b;

export function buildMetricView(scene,d){
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group(),matrix=new THREE.Group(),ovr=new THREE.Group();
  root.name='O23 / Sınıflandırma metrikleri';
  root.position.set(METRIC_TARGET[0],0,METRIC_TARGET[2]);
  root.add(detail,overview);detail.add(matrix,ovr);scene.add(root);
  const labels=[],resources=[];
  const box=(g,x,y,z,w,h,l,hex)=>d.box(g,[x,y,z],[w,h,l],hex);
  function label(g,x,z,w,h,text='',y=-.33){
    const item=d.inscription(g,[x,y,z],w,h,{text,font:'740 72px Arial',ink:'#3b3024'});
    labels.push(item);return item;
  }
  function line(g,points,hex,dashed=false){
    const edge=d.segmented(g,points,hex,dashed);
    resources.push(edge.geometry,edge.material);return edge;
  }
  box(root,0,-.64,0,20.4,.22,12.05,color.graphite);
  box(root,0,-.50,0,20.19,.09,11.83,color.stone);
  box(root,0,-.41,0,20.02,.067,11.66,color.paper);
  label(root,-4.62,-5.42,10.55,1.02,'CNN / Sınıflandırma metrikleri');
  const title=label(root,5.03,-5.12,8.60,.64);
  const footer=label(root,0,5.35,18.42,.58,'O23 · S13 temsili kayıtları  /  L067 · Matris hücre adresi');
  box(overview,-3.83,.14,-.25,11.62,1.0,7.41,color.resultPale);
  box(overview,5.48,.15,-.25,6.34,.97,7.41,color.weightPale);
  line(root,[[10.1,-.28,3.13],[10.59,-.62,3.13],[10.59,-.62,28.9],[2.3,-.62,30.1]],plum,true);

  box(matrix,-3.88,-.23,-.19,11.24,.18,8.45,color.stone);
  label(matrix,-4.07,4.53,10.71,.60,'Satır gerçek  /  Sütun tahmin');
  const slots=classNames.flatMap((actual,y)=>classNames.map((predicted,x)=>{
    const X=-6.92+x*2.92,Z=-2.66+y*2.63;
    const bar=box(matrix,X,.3,Z,2.53,.64,2.23,olive);
    bar.userData.selection={truth:y,predicted:x,klass:y};
    const number=label(matrix,X,Z,2.21,.68,'',.625);
    const name=label(matrix,X,Z+1.1,2.53,.49,actual+' → '+predicted,-.128);
    return {bar,number,name,x,y};
  }));
  const selected=label(matrix,5.45,-3.8,7.2,.77);
  const countLabels=[-2.35,-1.13,.09,1.31,2.53].map(z=>label(matrix,5.45,z,7.28,.67));
  const stats=label(matrix,4.94,3.81,7.99,.61);
  const graph=[-4.52,4.35].map((x,i)=>{
    box(ovr,x,-.28,-.59,8.32,.18,7.61,color.stone);
    const colorCode=i===0?olive:plum;
    const axes=d.beam(ovr,color.graphite,.045),left=d.beam(ovr,color.graphite,.045);
    const pos=(u,v)=>new THREE.Vector3(x-3.22+u*6.44,-.158,2.31-v*5.84);
    axes.join(pos(0,0),pos(1,0));left.join(pos(0,0),pos(0,1));
    label(ovr,x,-3.98,7.60,.70,i===0?'PR · Precision / Recall':'ROC · TPR / FPR',-.155);
    label(ovr,x,2.88,7.60,.57,i===0?'Recall · 0 → 1':'FPR · 0 → 1',-.155);
    const marker=box(ovr,x,-.11,0,.28,.18,.28,gold);
    const beams=Array.from({length:12},()=>d.beam(ovr,colorCode,.078));
    const count=label(ovr,x,4.16,7.77,.65);
    return {pos,marker,beams,count};
  });
  let near=false,targets=[];
  function paint(frame){
    const {snapshot,config,result,error}=frame;
    targets=[];
    title.setText(config.experiment==='ovr'?'Bağımsız OvR · Pul':
      config.experiment==='frozen'?'Dondurulmuş · '+(result?.report.N??0)+' kayıt':'Temsili · '+(result?.report.N??0)+' kayıt');
    footer.setText(config.experiment==='ovr'?'O23 · OvR eşiği · Bağımsız skor probu':
      (config.experiment==='frozen'?'L064 · O22 test kaydı':'O23 · S13 temsili kayıtları')+' / L067 · Matris hücresi');
    matrix.visible=!!result&&!error&&config.experiment!=='ovr';
    ovr.visible=!!result&&!error&&!matrix.visible;
    if(!result||error)return;
    const probe=metricProbe(frame);
    if(matrix.visible){
      const {matrix:r,classes}=result.report;
      const shown=snapshot.index>0;
      const m=classes[probe.klass];
      slots.forEach(({bar,number,name,x,y})=>{
        const count=r[y][x],pick=x===probe.predicted&&y===probe.truth;
        bar.visible=shown;name.setText(shown?classNames[y]+' → '+classNames[x]:'');
        number.setText(shown?String(count):'',pick?'#402814':'#fff9ee');
        bar.scale.y=.13+count*.026;bar.position.y=.06+bar.scale.y/2;
        number.mesh.position.y=.074+bar.scale.y;
        bar.material=d.solid(pick?gold:x===y?olive:plum);
        if(shown)targets.push(bar);
      });
      selected.setText(shown?classNames[probe.truth]+' → '+classNames[probe.predicted]+' · '+probe.ids.length:'İşlem adımı bekleniyor');
      const row=probe.record;
      const lines=shown&&row?[row.sample_id,row.group_id,'Güven '+val(row.confidence),'TP '+m.tp+' / FP '+m.fp,'FN '+m.fn+' / TN '+m.tn]:[];
      countLabels.forEach((item,i)=>item.setText(lines[i]??''));
      stats.setText(shown?'Accuracy '+val(result.report.accuracy)+' · Macro F1 '+val(result.report.macroF1):'');
    }else{
      const o=probe.binary,c=result.binary.curve;
      const shown=snapshot.index>0;
      graph.forEach(({pos,marker,beams,count},i)=>{
        const project=row=>i===0?pos(row.recall??0,row.precision??1):pos(row.fpr??0,row.tpr??0);
        marker.visible=shown;
        marker.position.copy(project(o));
        marker.position.y=-.059;
        beams.forEach((beam,j)=>beam.join(project(c.points[j]??c.points[0]),project(c.points[j+1]??c.points[0]),shown&&j<c.points.length-1?1:0));
        count.setText(shown?(i===0?'AP '+val(c.ap)+' · TP '+o.tp+' / FP '+o.fp:'AUC '+val(c.auc)+' · FN '+o.fn+' / TN '+o.tn):'Eşik bekleniyor');
      });
    }
  }
  function detailAt(on){near=on;detail.visible=on;overview.visible=!on;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});resources.forEach(item=>item.dispose());root.removeFromParent();}};
}
