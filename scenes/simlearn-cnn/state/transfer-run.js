import scenarios from '../assets/scenarios.json' with {type:'json'};

const freeze=Object.freeze;
const {example_data:source,initial_conditions:conditions}=scenarios.scenarios.find(row=>row.id==='S11');
export const transferDefaults=freeze({phase:1});

export function transferPlan(phase){
  if(![1,2].includes(phase))throw new RangeError('O20 · Transfer fazı 1 veya 2 olmalı.');
  const layers=[
    {id:'stem',input:[3,224,224],output:[64,56,56],path:'7×7 conv s2 → BN → ReLU → 3×3 maxpool s2',blocks:1,projection:false,trainable:false},
    ...[64,128,256,512].map((channels,i)=>({id:'layer'+(i+1),input:[i?channels/2:64,56/2**Math.max(0,i-1),56/2**Math.max(0,i-1)],
      output:[channels,56/2**i,56/2**i],path:i?'İlk blok 1×1 s2 projeksiyon':'İki kimlik shortcut',blocks:2,
      projection:i>0,trainable:i===3&&phase===2})),
    {id:'GAP',input:[512,7,7],output:[512,1,1],path:'7×7 uzamsal ortalama',blocks:1,projection:false,trainable:false},
    {id:'head',input:[source.features,1,1],output:[conditions.head_classes,1,1],path:'Affine · 512 → 3',blocks:1,projection:false,trainable:true},
  ].map(row=>freeze({...row,input:freeze(row.input),output:freeze(row.output)}));
  const head=source.features*conditions.head_classes+conditions.head_classes;
  const groups=[freeze({id:'head',lr:source.phase_1.head_lr,count:head})];
  if(phase===2){
    const count=256*512*9+3*512*512*9+256*512;
    groups.push(freeze({id:'layer4_non_bn',lr:source.phase_2.layer4_lr,count}));
  }
  return freeze({layers:freeze(layers),groups:freeze(groups),phase,head,weightsId:conditions.weights_variant,
    normalization:freeze({...source.normalization,mean:freeze([...source.normalization.mean]),
      std:freeze([...source.normalization.std])}),bnFrozen:true});
}

export function createTransferRun(){
  const archive=[];
  let active,view,cursor=null,picked=null;
  const current=()=>view.history[cursor??view.latest];
  function follow(){view=active;cursor=null;picked=null;}
  function fork(values,event){
    const config=freeze({...transferDefaults,...values}),id='TR-'+String(archive.length+1).padStart(3,'0');
    let result,error;
    try{result=transferPlan(config.phase);}catch(err){if(!(err instanceof RangeError))throw err;error=err.message;}
    const phases=error?['blocked']:['ready','prep','stem','layer1','layer2','layer3','layer4','gap','head','policy','publish'];
    const history=phases.map((type,index)=>freeze({type,index,op_id:type==='prep'?'O05':type==='gap'?'O18':
      type==='head'?'O07':index>=2&&index<=6?'O28':'O20',event_id:index?'E03':event,
      scenario_id:'S11',provenance:'architecture_plan',state:error?'Q01':index===0?'Q02':type==='publish'?'Q08':'Q03',
      branch_id:id,snapshot_id:id+'/'+index}));
    active={id,config,result,error,history,latest:0};archive.push(active);follow();
  }
  function step(expected){
    if(active.latest+1===active.history.length||expected!=null&&expected!==active.history[active.latest].snapshot_id)return false;
    active.latest++;return true;
  }
  function seek(index,id=view.id){
    const branch=archive.find(row=>row.id===id);
    if(!branch||!Number.isInteger(index)||index<0||index>branch.latest)return false;
    view=branch;cursor=index;picked=null;return true;
  }
  function select(index){
    if(!Number.isInteger(index)||index<0||index>=Math.min(view.result?.layers.length??0,current().index-1))return false;
    picked=index;return true;
  }
  function frame(){
    const snapshot=current(),historical=view!==active||cursor!==null;
    return freeze({snapshot,config:view.config,result:view.result,selection:picked,historical,inspecting:historical,error:view.error,
      totalSteps:view.history.length-1,latestIndex:view.latest,activeBranch:active.id});
  }
  fork(transferDefaults,'E01');
  return freeze({frame,step,seek,select,follow,configure:values=>fork(values,'E11'),
    reset:()=>fork(active.config,'E15'),branches:()=>archive.map(({id,latest})=>({id,latest}))});
}
