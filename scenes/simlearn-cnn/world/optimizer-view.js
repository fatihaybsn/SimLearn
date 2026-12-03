import * as THREE from 'three';
import { optimizerSelection, meth } from './optimizer-controls.js';
import { color, valueText as val } from './design.js';

export const OPTIMIZER_TARGET=[-7.3,.58,20.5];
export const OPTIMIZER_EYE=[-8.3,24.7,37.3];
const plum=0x685089,olive=0x5b6b40,gold=0xe4a94f;
const palette=[color.data,olive,plum,0x534158];
const vector=xs=>xs.map(val).join(' / ');

export function buildOptimizerView(scene,d) {
  const root=new THREE.Group(),detail=new THREE.Group(),overview=new THREE.Group();
  root.name='O17 / Optimizer ve öğrenme oranı';
  root.position.set(OPTIMIZER_TARGET[0],0,OPTIMIZER_TARGET[2]);
  root.add(detail,overview);
  scene.add(root);
  const labels=[],resources=[];
  const box=(parent,x,y,z,w,h,l,hex)=>d.box(parent,[x,y,z],[w,h,l],hex);
  function label(parent,x,z,w,h,text='',y=-.336) {
    const item=d.inscription(parent,[x,y,z],w,h,{text,font:'740 74px Arial',ink:'#3a3024'});
    labels.push(item);
    return item;
  }
  function wire(parent,points,hex,dashed=false) {
    const line=d.segmented(parent,points,hex,dashed);
    resources.push(line.geometry,line.material);
    return line;
  }
  box(root,0,-.64,0,17.85,.22,12,color.graphite);
  box(root,0,-.49,0,17.65,.09,11.8,color.stone);
  box(root,0,-.405,0,17.48,.07,11.63,color.paper);
  label(root,-4.14,-5.11,8.66,1.06,'CNN / Optimizer ve LR');
  const title=label(root,4.7,-5.1,7.42,.62);
  const summary=label(detail,0,4.30,16.38,.77);
  const linkLabel=label(root,0,5.35,16.73,.57,'L043 · Gradyan  /  O17 · Δθ  /  L045 · Yeni ağırlık');
  const waiting=label(detail,0,0,15.97,1.15);
  const inputRoute=[[8.77,-.30,2.33],[9.55,-.61,2.33],[10.18,-.61,4.60],[12.5,-.61,4.60]];
  const replayRoute=[[-8.75,-.28,-3.68],[-9.3,-.62,-3.68],[-10.45,-.62,-6.26],[-15.61,-.62,-8.28],[-16.04,-.35,-20.5]];
  const inlet=wire(root,inputRoute,plum),outlet=wire(root,replayRoute,olive);
  wire(root,inputRoute,plum,true);wire(root,replayRoute,olive,true);
  const stations=Array.from({length:7},(_,i)=>{
    const x=(i-3)*2.37;
    box(overview,x,-.16,0,1.91,.41,5.08,palette[i%4]);
    const base=box(detail,x,-.24,-.17,1.94,.18,5.15,color.stone);
    const name=label(detail,x,-3.55,2.24,.68);
    const old=box(detail,x,.2,.88,1.12,.40,1.05,color.stone);
    const priorValue=label(detail,x,.88,1.08,.47,'',.52);
    const current=box(detail,x,.2,-.69,1.24,.4,1.13,plum);
    const value=label(detail,x,-.69,1.18,.54,'',.52);
    const detailText=label(detail,x,2.54,2.27,.51);
    return {base,name,old,priorValue,current,value,detailText};
  });
  let near=false,targets=[];
  function paint(frame) {
    const {snapshot,config,result,error}=frame;
    targets=[];
    title.setText(snapshot.scenario_id+' · '+(snapshot.scenario_id==='S10'?'Temsili val':'O17'));
    waiting.setText(error?'Q01 · '+error:'');
    inlet.visible=!!result?.next&&!error&&config.source==='linked'&&!frame.historical;
    const committed=!!result?.next&&['commit','forward','loss','publish'].includes(snapshot.type)&&!error;
    outlet.visible=committed&&!frame.historical;
    linkLabel.setText(committed?'L045 · '+result.next.version:'L043 · Gradyan  /  O17 · Δθ  /  L045 · Yeni ağırlık');
    const info=result&&!error?optimizerSelection(frame):null;
    let columns=[],text='';
    if (info&&result.moments) {
      const index=snapshot.operand??(snapshot.type==='publish'?1:0);
      const updated=['delta','publish'].includes(snapshot.type);
      columns=Object.entries(result.moments).map(([method,rows])=>{
        const row=rows[index];
        return {name:meth[method],value:updated?row.next:snapshot.type==='moments'?row.mHat:row.raw,
          old:updated?row.weight:null,label:updated?'Δ '+val(row.delta):snapshot.type==='moments'?'v̂ '+val(row.vHat):'g',
          item:{method},selected:method===info.method};
      });
      text=updated?'Adım '+(index+1)+' · θ + Δθ':snapshot.type==='moments'?'m̂ ve v̂ · t = '+(index+1):'S08 · Aynı θ ve gradyan';
    } else if (info&&result.quadratic) {
      const index=snapshot.operand??(snapshot.type==='publish'?2:0);
      columns=result.quadratic.map(({lr,steps},i)=>({name:'η='+val(lr),value:snapshot.type==='ready'?steps[0].weight:steps[index].next,
        old:steps[index].weight,label:'Adım '+(index+1),item:{index:i},selected:i===info.index}));
      text='L = θ²/2  ·  Δθ = −ηθ';
    } else if (info&&result.schedule) {
      const visible=snapshot.operand??(snapshot.type==='publish'?result.schedule.length-1:-1);
      columns=result.schedule.map((row,i)=>({name:row.unit+' '+(row.epoch??row.index),value:i<=visible?row.lr??row.value:null,
        label:i<=visible?(row.phase??(row.reduced?'Düşür':'Sayaç '+row.bad)):'',selected:i===visible}));
      text=config.scheduler==='plateau'?'S10 val CE · patience 1 · η × 0,5':
        config.scheduler==='constant'?'Sabit η':'Warm-up 2 / cosine 6 · taban η';
    } else if (info) {
      const row=info.row;
      const draft=!!row&&['draft','commit','forward','loss','publish'].includes(snapshot.type);
      const replay=['forward','loss','publish'].includes(snapshot.type);
      const weight=result.initial.parameters.find(row=>row.id===info.param).values[info.index];
      columns=[{name:info.param+' önce',value:weight,label:result.initial.version},
        {name:'g',value:row?.gradient??null,label:info.trace.frozen?'Freeze':''},
        {name:'m̂',value:draft?row.mHat:null,label:'An'},
        {name:'Δθ',value:draft?row.delta:null,label:'O17'},
        {name:info.param+' sonra',value:committed?result.params[info.param].values[info.index]:null,label:committed?'L045':''},
        {name:'CE önce',value:replay?result.original.loss:null,label:replay?'Sınıf '+result.original.prediction:''},
        {name:'CE sonra',value:snapshot.type==='loss'||snapshot.type==='publish'?result.loss.rows[0].loss:null,
          label:snapshot.type==='loss'||snapshot.type==='publish'?'Sınıf '+result.loss.rows[0].prediction:''}];
      text=replay?'Aynı girdi · Logit '+vector(result.updated.logits):
        (draft?'θ + Δθ · '+info.param+'['+info.index+']':'L043 · '+result.gradient.snapshot_id);
    }
    summary.setText(text);
    const scale=columns.reduce((max,row)=>Math.max(max,Math.abs(row.value??0),Math.abs(row.old??0)),.1);
    const start=(stations.length-columns.length)/2;
    stations.forEach(({base,name,old,priorValue,current,value,detailText},i)=>{
      const offset=Math.floor(start),row=columns[i-offset];
      const visible=!!row;
      base.visible=visible;old.visible=visible&&row.old!=null;current.visible=visible&&row.value!=null;
      name.setText(visible?row.name:'');
      value.setText(current.visible?val(row.value):'',row?.selected?'#51341a':'#fff9ef');
      priorValue.setText(old.visible?val(row.old):'');
      detailText.setText(visible?row.label??'':'');
      if(old.visible) {
        old.scale.y=.12+1.12*Math.abs(row.old)/scale;
        old.position.y=.085+old.scale.y/2;
        priorValue.mesh.position.y=.098+old.scale.y;
      }
      if(current.visible){
        current.scale.y=.12+1.12*Math.abs(row.value)/scale;
        current.position.y=.085+current.scale.y/2;
        current.material=d.solid(row.selected?gold:row.value<0?plum:palette[i%4]);
        value.mesh.position.y=.098+current.scale.y;
        if(row.item){current.userData.selection=row.item;targets.push(current);}
      }
    });
  }
  function detailAt(visible){near=visible;detail.visible=near;overview.visible=!near;}
  detailAt(false);
  return {paint,detailAt,animate(){},targets:()=>near?targets:[],hit:({object})=>object.userData.selection,
    dispose(){
      labels.forEach(({mesh})=>{mesh.material.map.dispose();mesh.material.dispose();});
      resources.forEach(item=>item.dispose());root.removeFromParent();
    }};
}
