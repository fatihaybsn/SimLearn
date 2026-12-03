import { canonicalJSON, fingerprint, verifyEnvelope } from './checkpoint.js';
import { calibratedLogits, calibrationReport, decisionPolicy, DEFAULT_BINS, freezeDecisionPolicy } from './calibration.js';
import { classificationReport } from './metrics.js';
import { deepSnapshot } from './validation.js';
import { chwTensor, resizeRGB, stackTensors } from './rgb.js';
import { forwardBackbone } from './backbone.js';

const freeze=Object.freeze;
const testFormat='simlearn.frozen-protocol/v1';
const classified=new WeakSet();
const classOrder=freeze([0,1,2]);
export class InferenceInputError extends Error {}
function check(ok,message){if(!ok)throw new InferenceInputError(message);}

export function inferenceDecision(input,policy){
  check(input&&typeof input.sample_id==='string'&&input.sample_id.length>0&&
    !Object.hasOwn(input,'truth')&&!Object.hasOwn(input,'y_true')&&!Object.hasOwn(input,'target')&&
    !Object.hasOwn(input,'labels')&&!Object.hasOwn(input,'targets'),
  'O22 · Gerçek etiket yalnız karar sonrasında bağlanabilir.');
  const {temperature,rejectThreshold}=decisionPolicy(policy.temperature,policy.rejectThreshold);
  const result=calibratedLogits(input.logits,temperature);
  const decision=freeze({sample_id:input.sample_id,group_id:input.group_id??null,logits:result.logits,
    y_pred:result.y_pred,p:result.p,confidence:result.confidence,logProb:result.logProb,
    accepted:rejectThreshold===null||result.confidence>=rejectThreshold});
  classified.add(decision);
  return decision;
}

export function attachTruth(decision,member){
  check(classified.has(decision)&&member?.sample_id===decision.sample_id&&member.group_id===decision.group_id&&
    classOrder.includes(member.truth),'O22 · Önce karar ve aynı yetkili örnek/grup gerekli.');
  return freeze({...decision,y_true:member.truth,correct:decision.y_pred===member.truth,labelPhase:'after_decision'});
}

function membersIdentity(members){
  check(Array.isArray(members)&&members.length>0,'O22 · Test üyeleri gerekli.');
  const ids=new Set();
  return members.map(({sample_id,group_id,truth,rgb_source_id,content_hash})=>{
    check(typeof sample_id==='string'&&sample_id.length>0&&!ids.has(sample_id)&&typeof group_id==='string'&&
      group_id.length>0&&classOrder.includes(truth),'O22 · Test üyesi eksik veya yinelenmiş.');
    ids.add(sample_id);
    return {sample_id,group_id,truth,rgb_source_id:rgb_source_id??null,content_hash:content_hash??null};
  });
}

function validateProtocol(spec){
  check(spec&&['protocol_fixture','live'].includes(spec.provenance)&&typeof spec.protocolId==='string'&&spec.protocolId.length>0&&
    typeof spec.datasetVersion==='string'&&spec.datasetVersion.length>0&&typeof spec.splitVersion==='string'&&spec.splitVersion.length>0&&
    typeof spec.recipeId==='string'&&spec.recipeId.length>0&&typeof spec.weightsVersion==='string'&&spec.weightsVersion.length>0&&
    canonicalJSON(spec.classOrder)===canonicalJSON(classOrder)&&spec.metricProtocol?.version==='o23-classification/v1'&&
    spec.metricProtocol.topK===3&&spec.metricProtocol.includeRejectedInArgmax===true&&Array.isArray(spec.metricProtocol.binEdges),
  'O26 · Model, split, sınıf sırası, reçete ve metrik protokolü gerekli.');
  const edges=spec.metricProtocol.binEdges;
  check(edges.length>1&&edges[0]===0&&edges.at(-1)===1&&edges.every((x,i)=>Number.isFinite(x)&&(i===0||x>edges[i-1])),
    'O26 · Reliability kova kenarları geçersiz.');
}

export async function lockTestProtocol(spec,members,{policy,policyDraft,fixtureRows=null,model=null}={}){
  validateProtocol(spec);
  check(spec.provenance==='protocol_fixture'?!!fixtureRows&&!model:!!model&&model.weights?.version===spec.weightsVersion&&
    model.recipe?.id===spec.recipeId&&model.stats?.recipeId===spec.recipeId&&!fixtureRows,'O26 · Model veya temsili kayıt kaynağı geçersiz.');
  const readonlySpec=deepSnapshot(spec);
  const memberSnapshot=membersIdentity(members);
  const fixture=fixtureRows?deepSnapshot(fixtureRows):null, modelSnapshot=model?deepSnapshot(model):null;
  const resolved=policyDraft?freezeDecisionPolicy(policyDraft,spec):decisionPolicy(policy?.temperature,policy?.rejectThreshold);
  check(!policyDraft||canonicalJSON(resolved.binEdges)===canonicalJSON(spec.metricProtocol.binEdges),
    'O26 · Politika ve metrik kovaları uyuşmuyor.');
  const payload=freeze({...readonlySpec,model:modelSnapshot,policy:resolved,
    membersDigest:await fingerprint(memberSnapshot),rowsDigest:fixture?await fingerprint(fixture):null,testLock:false,readOnly:true});
  return freeze({format:testFormat,payload,fingerprint:await fingerprint({format:testFormat,payload})});
}

export async function validateTestProtocol(bundle,expectedFingerprint,scope,members){
  const checked=await verifyEnvelope(bundle,testFormat);
  check(checked.fingerprint===expectedFingerprint,'O22 · Beklenen protokol fingerprint’i gerekli.');
  const spec=checked.payload;
  validateProtocol(spec);
  check(spec.testLock===false&&spec.readOnly===true,'O22 · Test kilidi açık bir Q06 fingerprint’i gerekli.');
  check(scope&&spec.datasetVersion===scope.datasetVersion&&spec.splitVersion===scope.splitVersion&&
    spec.recipeId===scope.recipeId&&spec.protocolId===scope.protocolId&&spec.weightsVersion===scope.weightsVersion&&
    await fingerprint(membersIdentity(members))===spec.membersDigest,'O22 · Test split, reçete veya üyelik uyuşmuyor.');
  return checked;
}

export function inferRGB(input,model,policy){
  check(input&&input.image&&typeof input.sample_id==='string'&&
    ['truth','y_true','targets','target','labels'].every(name=>!Object.hasOwn(input,name)),
  'O22 · Tek kare modeli etiketsiz RGB bekler.');
  const {plan,weights,stats,recipe}=model;
  check(plan&&weights?.version&&recipe?.id===stats?.recipeId,'O22 · Model ve train-fit giriş reçetesi gerekli.');
  const resized=resizeRGB(input.image,recipe);
  const tensor=chwTensor(resized.image,stats,recipe);
  const batch=stackTensors([{id:input.sample_id,groupId:input.group_id,revision:weights.version,tensor}]);
  const forward=forwardBackbone(plan,batch,weights,{mode:'eval',revision:input.sample_id+'/O22'});
  check(!forward.pending&&forward.heads.length===1,'O22 · Eval aday güncellemesi üretmemeli.');
  const preview=freeze(Array.from({length:64},(_,i)=>freeze(resized.image.pixel(
    Math.floor((i%8+.5)*resized.image.width/8),Math.floor((Math.floor(i/8)+.5)*resized.image.height/8)))));
  return freeze({decision:inferenceDecision({sample_id:input.sample_id,group_id:input.group_id,logits:forward.heads[0].logits},policy),
    input:freeze({rawSize:input.rawSize??freeze([input.image.width,input.image.height]),sourceId:input.sourceId,
      inputShape:freeze([...tensor.shape]),firstValues:freeze(tensor.values.slice(0,3)),preview}),
    order:freeze(['O31','O05','O27','O28','O18','O07','O14']),weightsVersion:weights.version,
    noGrad:true,provenance:input.provenance});
}

export async function executeLockedTest(envelope,{expectedFingerprint,scope,members,fixtureRows=null,
  mutableState=null,resolve=null}){
  const fixed=await validateTestProtocol(envelope,expectedFingerprint,scope,members);
  const spec=fixed.payload;
  const fixtures=fixtureRows?deepSnapshot(fixtureRows):null;
  const proof=membersIdentity(members);
  check(await fingerprint(proof)===spec.membersDigest,'O22 · Üyelik işlem sırasında değişti.');
  if(spec.provenance==='protocol_fixture'){
    check(fixtures?.length===proof.length&&await fingerprint(fixtures)===spec.rowsDigest,'O22 · Fixture kayıt fingerprint’i uyuşmuyor.');
  }else check(typeof resolve==='function'&&!fixtures&&spec.model,'O22 · Yetkili kare veya model eksik.');
  const state=()=>({model:spec.model,policy:spec.policy,mutable:mutableState??null});
  const before=await fingerprint(state()),rows=[];
  const source=fixtures?new Map(fixtures.map(row=>[row.sample_id,row])):null;
  const authorized=new Map(proof.map(row=>[row.sample_id,row]));
  const ordered=source?fixtures.map(row=>authorized.get(row.sample_id)):proof;
  check(ordered.every(Boolean)&&(!source||source.size===proof.length),'O22 · Fixture ve test üyeliği eşleşmiyor.');
  for(const member of ordered){
    const {sample_id,group_id,rgb_source_id,content_hash}=member;
    let score,slices,sourceId,fixtureEvidence;
    if(source){
      const stored=source.get(sample_id);
      check(stored?.group_id===group_id&&stored.weights_version===spec.weightsVersion&&stored.protocol_id===spec.protocolId,
        'O22 · Temsili kayıt ve yetkili örnek uyuşmuyor.');
      score=inferenceDecision({sample_id,group_id,logits:stored.logits},spec.policy);
      check(stored.y_pred===score.y_pred&&stored.accepted===score.accepted&&Math.abs(stored.confidence-score.confidence)<=1e-12&&
        stored.p.every((value,k)=>Math.abs(value-score.p[k])<=1e-12),'O22 · Temsili karar ve politika uyuşmuyor.');
      slices=stored.slices;sourceId=rgb_source_id??'S01:/example_data/manifest_fixture_recipe#'+sample_id;
      fixtureEvidence={p:stored.p,confidence:stored.confidence};
    }else{
      const input=await resolve(freeze({sample_id,group_id,rgb_source_id,content_hash}));
      check(input?.image&&input.hash===content_hash,'O22 · Kaynak dosya kimliği veya SHA-256 uyuşmuyor.');
      const scored=inferRGB({...input,sample_id,group_id},spec.model,spec.policy);
      score=scored.decision;slices=deepSnapshot(input.slices??{});sourceId=scored.input.sourceId??rgb_source_id;
    }
    rows.push(freeze({...attachTruth(score,member),...fixtureEvidence,slices,sourceId,protocol_id:spec.protocolId,
      weights_version:spec.weightsVersion,provenance:spec.provenance}));
  }
  const after=await fingerprint(state());
  check(before===after,'O22 · Test sonu ağırlık, BN, optimizer veya scheduler digest’i değişti.');
  const predictions=freeze(rows);
  const metrics=classificationReport(predictions,{topK:spec.metricProtocol.topK});
  const calibration=calibrationReport(predictions,spec.metricProtocol.binEdges,spec.policy.rejectThreshold);
  return freeze({rows:predictions,metrics,calibration,policy:spec.policy,metricProtocol:spec.metricProtocol,
    protocolId:spec.protocolId,audit:freeze({before,after,noGrad:true,updates:0,labelsAfterDecision:true,support:rows.length}),
    fingerprint:fixed.fingerprint,weightsVersion:spec.weightsVersion,provenance:spec.provenance,splitVersion:spec.splitVersion});
}

export function metricProtocol(binEdges=DEFAULT_BINS){
  return freeze({version:'o23-classification/v1',topK:3,binEdges:freeze([...binEdges]),includeRejectedInArgmax:true});
}
