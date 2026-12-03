import scenarios from '../assets/scenarios.json' with {type:'json'};
import { makeAnalyticFrame } from '../engine/rgb.js';
import { sha256 } from './local-intake.js';

const frame=makeAnalyticFrame(scenarios.scenarios.find(row=>row.id==='S02').example_data.procedural_rgb_fixture);
const parts=['train','val','test'];

export async function analyticLiveInputs(){
  const members={},files=new Map();
  const counts=[6,3,3];
  for(const [laneIndex,lane] of parts.entries()){
    members[lane]=[];
    for(let i=0;i<counts[laneIndex];i++){
      const width=56+i,height=35+laneIndex,truth=i%3;
      const canvas=new OffscreenCanvas(width,height),ctx=canvas.getContext('2d');
      const image=ctx.createImageData(width,height);
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const rgb=frame.pixel(24+truth*17+x,14+laneIndex*7+y);
        image.data.set([...rgb,255],(y*width+x)*4);
      }
      ctx.putImageData(image,0,0);
      const blob=await canvas.convertToBlob({type:'image/png'});
      const sample_id='S02/QA/'+lane+'/'+i,content_hash=await sha256(await blob.arrayBuffer());
      members[lane].push({sample_id,group_id:'S02/QA-group/'+lane+'/'+i,truth,content_hash,
        sourceId:sample_id,slices:{camera:'S02-geometri',light:'analitik'}});
      files.set(sample_id,blob);
    }
  }
  return {datasetVersion:'S02/QA-geometry-v1',splitVersion:'S02/QA-holdout-v1',provenance:'analytic',members,files};
}

export function localLiveInputs(port,resolve){
  const split=port?.split;
  if(!split?.disjoint_verified||!split.test_locked||split.scope!=='holdout')throw new Error('O04 · Yetkili holdout ve yerel dosyalar gerekli.');
  const members={train:split.members.train,val:split.val_purposes.selection,test:split.members.test};
  const files=new Map(),mapped={};
  for(const [lane,rows] of Object.entries(members)){
    mapped[lane]=rows.map(row=>{
      const file=resolve(split.source_snapshot_id,row.rgb_source_id);
      if(!file)throw new Error(row.sample_id+' · Yerel kare bağlı değil.');
      files.set(row.sample_id,file);
      return {sample_id:row.sample_id,group_id:row.group_id,truth:row.truth,content_hash:row.content_hash,
        orientation:row.orientation,sourceId:row.rgb_source_id,slices:{camera:row.camera??null,light:row.lighting??null,background:row.background??null}};
    });
  }
  return {datasetVersion:split.dataset_version,splitVersion:split.split_version,provenance:'live',members:mapped,files};
}
