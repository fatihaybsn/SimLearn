import scenarios from '../assets/scenarios.json' with {type:'json'};
import mechanisms from '../assets/mechanisms.json' with {type:'json'};
import { sampleAccess } from '../engine/group-split.js';
import { augmentation, chwTensor, makeAnalyticFrame, rawAddress, resizeRGB, RGBInputError, stackTensors, standardize, statsFitter } from '../engine/rgb.js';

const freeze=Object.freeze;
const scenario=scenarios.scenarios.find(({id})=>id==='S02');
const spec=scenario.initial_conditions.preprocess;
const {example_data:example}=scenario;
const fixture=makeAnalyticFrame(example.procedural_rgb_fixture);
const subject=freeze([44,23,117,78]);
const cropOptions=freeze({safe:freeze([40,20,120,80]),unsafe:freeze([65,30,120,80])});
const baseAug=mechanisms.mechanisms.find(({id})=>id==='M06').parameters;
export const rgbDefaults=freeze({source:'fixture',purpose:'train',geometry:'fit',policy:'fixture',crop:'none',seed:17,epoch:1,
  probability:baseAug.flip_probability,lo:baseAug.brightness_interval[0],hi:baseAug.brightness_interval[1],start:'',count:1,targets:true,batchSource:'manual'});
const phases=[
  ['O31','source'],['O06','crop'],['O06','flip'],['O06','light'],['O05','fit'],
  ['O05','geometry'],['O05','scale'],['O05','normalize'],['O05','layout'],['O27','publish'],
];

function recipeFor(mode,revision) {
  return freeze({id:'rgb64-v1/'+mode+'/'+revision,size:spec.longest_edge,mode,padRGB:freeze([...spec.pad_rgb]),divisor:spec.scale_divisor,floor:spec.std_floor});
}

function validation(config) {
  if (!['fixture','local'].includes(config.source) || !['manual','o15'].includes(config.batchSource) ||
    !['train','selection','calibration','test'].includes(config.purpose) ||
    !['fit','stretch','center'].includes(config.geometry) || !['fixture','seeded','off'].includes(config.policy) ||
    !['none','safe','unsafe'].includes(config.crop) || !Number.isInteger(config.count) || config.count<1 ||
    !Number.isInteger(config.seed) || config.seed<0 || config.seed>0xffffffff ||
    !Number.isSafeInteger(config.epoch) || config.epoch<1 ||
    !Number.isFinite(config.probability) || config.probability<0 || config.probability>1 ||
    !Number.isFinite(config.lo) || !Number.isFinite(config.hi) || config.lo<=0 || config.hi<config.lo) {
    throw new RGBInputError('Deney ayarları geçersiz.');
  }
  if (config.source==='local' && config.purpose==='train' && config.policy==='fixture') {
    throw new RGBInputError('Yerel train karesi için seed’li artırma veya kapalı seçin.');
  }
}

function process(input,ref,config,stats,recipe,split) {
  const crop=config.crop==='none'?null:cropOptions[config.crop];
  const augment=augmentation(input.image,{
    sampleId:ref.sample_id,truth:ref.truth,split,policy:config.policy,seed:config.seed,epoch:config.epoch,
    probability:config.probability,range:[config.lo,config.hi],fixed:example.aug_draw,crop,
    subject:config.source==='fixture'?subject:null,
  });
  const resize=resizeRGB(augment.image,recipe);
  const tensor=chwTensor(resize.image,stats,recipe);
  return freeze({input,ref,augment,resize,tensor});
}

function fixtureRun(config) {
  validation(config);
  const ref=freeze({sample_id:'S02:procedural_rgb_fixture'});
  const recipe=recipeFor(config.geometry,'S02');
  const stats=freeze({recipeId:recipe.id,origin:'S02:stats_fixture',mean:freeze([...spec.mean]),std:freeze([...spec.std])});
  const split=config.purpose==='train'?'train':config.purpose==='test'?'test':'val';
  const input=freeze({image:fixture,orientation:1,rawSize:freeze([fixture.width,fixture.height]),sourceId:ref.sample_id});
  const items=freeze([process(input,ref,config,stats,recipe,split)]);
  return finish(items,config,stats,recipe,split,'S02',false);
}

export function eligible(port,purpose) {
  const split=port?.split;
  if (!split?.disjoint_verified || purpose==='test') return [];
  if (purpose==='train') return split.members.train;
  return split.val_purposes[purpose]??[];
}

async function localRun(config,port,resolve,activeBranch,plan) {
  validation(config);
  const split=port?.split;
  if (!split?.disjoint_verified) throw new RGBInputError('G03’te O04 çıkışını yayımlayın.');
  if (config.purpose==='test') throw new RGBInputError('Test protokolü kilitli.');
  if (config.crop!=='none' && config.purpose==='train' && config.policy!=='off') {
    throw new RGBInputError('Yerel karede nesne sınırı doğrulanmadığı için train crop kapalı.');
  }
  const rows=eligible(port,config.purpose);
  let batch;
  if(config.batchSource==='o15'){
    if(config.purpose!=='train'||plan?.id!=='batch.sample_refs'||plan.splitVersion!==split.split_version) {
      throw new RGBInputError('L016 · O15 aynı train split üzerinde batch yayımlamalı.');
    }
    const byId=new Map(rows.map(ref=>[ref.sample_id,ref]));
    const ordered=plan.batch.rows;
    const replacement=!!plan.samplerSnapshot;
    const addresses=ordered.map(row=>replacement?row.draw_id:row.sample_id);
    batch=ordered.map(row=>byId.get(row.sample_id));
    if(!batch.length||addresses.some(id=>!id)||new Set(addresses).size!==addresses.length||
      batch.some((ref,i)=>!ref||ref.truth!==ordered[i].truth||ref.group_id!==ordered[i].group_id)) {
      throw new RGBInputError('L016 · Batch örnek adresleri ve hedefleri O04 ile uyuşmuyor.');
    }
    if(replacement) batch=batch.map((row,i)=>freeze({...row,draw_id:ordered[i].draw_id}));
    config=freeze({...config,epoch:plan.epoch,seed:plan.seed});
  }else{
    const start=config.start?rows.findIndex(({sample_id})=>sample_id===config.start):0;
    batch=rows.slice(start,start+config.count);
    if (start<0 || batch.length!==config.count) throw new RGBInputError('Seçili bölümde istenen sırada yeterli izinli örnek yok.');
  }
  const recipe=recipeFor(config.geometry,[split.dataset_version,split.split_version].map(encodeURIComponent).join('/'));
  const resolved=new Map();
  async function fetch(ref,purpose) {
    if (!activeBranch()) throw new RGBInputError('Önceki yerel çözümleme durduruldu.');
    const access=sampleAccess(port,ref.sample_id,purpose);
    if (!access.allowed) throw new RGBInputError(access.reason);
    if (!resolved.has(ref.sample_id)) resolved.set(ref.sample_id,await resolve(split,ref));
    if (!activeBranch()) throw new RGBInputError('Önceki yerel çözümleme durduruldu.');
    return resolved.get(ref.sample_id);
  }
  const fit=statsFitter(recipe.id);
  const keep=new Set(batch.map(({sample_id})=>sample_id));
  for (const ref of split.members.train) {
    const input=await fetch(ref,'fit');
    fit.add(resizeRGB(input.image,recipe).image,ref.sample_id);
    if (!keep.has(ref.sample_id)) resolved.delete(ref.sample_id);
  }
  const stats=fit.result();
  const items=[];
  const lane=config.purpose==='train'?'train':'val';
  for (const ref of batch) items.push(process(await fetch(ref,config.purpose),ref,config,stats,recipe,lane));
  return finish(freeze(items),config,stats,recipe,lane,split.split_version,config.purpose!=='calibration' && config.targets);
}

function finish(items,config,stats,recipe,lane,revision,targets) {
  const batch=stackTensors(items.map(({ref,tensor})=>({id:ref.sample_id,groupId:ref.group_id,truth:ref.truth,revision,tensor,
    drawId:ref.draw_id})),{targets});
  return freeze({items,stats,recipe,lane,revision,batch,config,origin:config.source==='local'?'Yerel dosya · train-fit':'S02 · Analitik RGB'});
}

export function pixelEvidence(result,item,selection) {
  if (!result || !item) return null;
  const {input,augment,resize,tensor}=item;
  const probe=result.config.source==='fixture'?example.procedural_rgb_fixture.probe.xy:
    [Math.floor(input.image.width/2),Math.floor(input.image.height/2)];
  const sourceXY=selection?.surface==='source'?[selection.x,selection.y]:probe;
  const dest=augment.trace?augment.trace.forward(...sourceXY):sourceXY;
  const inRGB=input.image.pixel(...sourceXY);
  const augRGB=dest?augment.image.pixel(...dest):null;
  const beforeLight=dest?(augment.flipped??augment.image).pixel(...dest):null;
  const [left,top]=resize.pad;
  const [trimX,trimY]=resize.trim;
  const [w,h]=resize.resized;
  const outXY=selection?.surface==='output'?[selection.x,selection.y]:[
    Math.min(resize.image.width-1,Math.max(0,(dest?Math.floor((dest[0]+0.5)*w/augment.image.width):w>>1)+left-trimX)),
    Math.min(resize.image.height-1,Math.max(0,(dest?Math.floor((dest[1]+0.5)*h/augment.image.height):h>>1)+top-trimY)),
  ];
  const trace=resize.pixelTrace(...outXY);
  const area=resize.image.width*resize.image.height;
  const ix=outXY[1]*resize.image.width+outXY[0];
  const normalized=freeze([0,1,2].map(c=>tensor.values[ix+c*area]));
  return freeze({sourceXY,rawXY:rawAddress(...input.rawSize,input.orientation,...sourceXY),dest,inRGB,augRGB,beforeLight,trace,normalized,layoutIndex:ix,
    normalizedProbe:standardize(inRGB,result.stats,result.recipe),
    tapOrigin:xy=>augment.trace?augment.trace.address(...xy):xy});
}

export function createRGBRun(getPort=()=>null,resolve=()=>{throw new RGBInputError('Kare dosyası bağlı değil.');},getBatchPort=()=>null) {
  const branches=[];
  let active,view,cursor=null,selection=null,n=0,closed=false;
  function follow() { view=active; cursor=null; selection=null; n=0; }
  function history(branch,variant) {
    const plan=variant==='loading'?[['O31','loading']]:variant==='blocked'?[['O31','blocked']]:[
      ['O31','ready'],...phases.filter(([,type])=>type!=='crop'||branch.result.items[0].augment.crop),
    ];
    return plan.map(([op_id,type],index)=>freeze({
      op_id,scenario_id:branch.config.source==='fixture'?'S02':null,branch_id:branch.id,
      snapshot_id:branch.id+'/'+variant+'/'+index,dataset_version:branch.port?.split.dataset_version??null,
      split_version:branch.port?.split.split_version??null,index,type,event_id:index?'E03':branch.event_id,
      state:variant==='loading'||variant==='blocked'?'Q01':type==='ready'?'Q02':type==='publish'?'Q08':'Q03',
    }));
  }
  function fork(values,event_id,port=getPort()) {
    const config=freeze({...rgbDefaults,...values});
    const plan=config.source==='local'&&config.batchSource==='o15'?getBatchPort():null;
    const branch={id:'RGB-'+String(branches.length+1).padStart(3,'0'),config,event_id,port,plan,latest:0,result:null,error:null,history:null};
    branches.push(branch);
    active=branch;
    follow();
    function ok(result) {
      if (closed) return;
      branch.result=result;
      branch.history=history(branch,'ready');
    }
    function fail(error) {
      if (closed) return;
      branch.error=error.message || String(error);
      branch.history=history(branch,'blocked');
    }
    if (config.source==='fixture') {
      try { ok(fixtureRun(config)); } catch (error) { fail(error); }
      return null;
    }
    branch.history=history(branch,'loading');
    return localRun(config,port,resolve,()=>!closed && active===branch && !stale(),plan).then(ok,fail).then(() => {
      if (!closed && active===branch && cursor!==null) follow();
    });
  }
  function stale() {
    return active.config.source==='local'&&(active.port!==getPort()||
      !!active.plan&&getBatchPort()?.snapshot_id!==active.plan.snapshot_id);
  }
  function step(expected) {
    if (stale() || !active.result || active.latest+1===active.history.length ||
      (expected!=null && active.history[active.latest].snapshot_id!==expected)) return false;
    active.latest++;
    return true;
  }
  function seek(index,id=view.id) {
    const branch=branches.find(item=>item.id===id);
    if (!branch || !Number.isInteger(index) || index<0 || index>branch.latest) return false;
    view=branch; cursor=index; selection=null; n=0;
    return true;
  }
  function select(item) {
    const sample=view.result?.items[n];
    if (!sample) return false;
    if (item?.surface==='batch' && view.history[cursor??view.latest].type==='publish' && Number.isInteger(item.n) && view.result.items[item.n]) { n=item.n; selection=null; return true; }
    const source=item?.surface==='source';
    const output=item?.surface==='output';
    if ((source||output) && Number.isInteger(item.x) && Number.isInteger(item.y)) {
      const image=source?sample.input.image:sample.resize.image;
      const reached=view.history[cursor??view.latest].type;
      if (item.x>=0 && item.y>=0 && item.x<image.width && item.y<image.height && reached!=='ready' &&
        (!output || ['geometry','scale','normalize','layout','publish'].includes(reached))) {
        selection=freeze({...item});
        return true;
      }
    }
    return false;
  }
  function frame() {
    const {history,result,config,latest,error}=view;
    const snapshot=history[cursor??latest];
    return freeze({snapshot,result,config,error:stale()&&view===active?'O04 veya O15 sürümü değişti. Güncel girdiyi yeni dala bağlayın.':error,
      stale:stale()&&view===active,n,selection,
      historical:view!==active||cursor!==null,inspecting:view!==active||cursor!==null,
      totalSteps:history.length-1,latestIndex:latest,activeBranch:active.id});
  }
  fork(rgbDefaults,'E01',null);
  return freeze({frame,step,seek,select,follow,
    preview(revision,n){
      const branch=branches.find(item=>item.history?.[item.latest]?.snapshot_id===revision&&item.history[item.latest].type==='publish');
      return branch?.result.items[n]??null;
    },
    reset:()=>fork(active.config,'E15'),configure:config=>fork(config,'E11'),dispose:()=>{closed=true;},
    branches:()=>branches.map(({id,latest})=>({id,latest})),
    outputPort:()=>!stale()&&active.history[active.latest].type==='publish'?freeze({
      op_id:'O27',snapshot_id:active.history[active.latest].snapshot_id,provenance:active.result.origin,
      recipe_id:active.result.recipe.id,split_version:active.port?.split.split_version??null,
      recipe:active.result.recipe,stats:active.result.stats,
      purpose:active.result.config.purpose,batch_plan_snapshot:active.plan?.snapshot_id??null,
      sampler_snapshot:active.plan?.samplerSnapshot??null,batch:active.result.batch,
    }):null,
  });
}
