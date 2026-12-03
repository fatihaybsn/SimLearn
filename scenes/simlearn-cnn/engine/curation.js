const stable = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const present = (value) => typeof value === 'string' && value.trim() !== '';
const digest = /^[0-9a-f]{64}$/i;
const isoTime = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;
export const classNames = Object.freeze(['cıvata','somun','pul']);
export const metadataFields = Object.freeze([
  'physical_part_id','capture_session','camera','timestamp','lighting','source','content_hash',
]);
export const captureDimensions = Object.freeze(['camera','distance','angle','background','lighting','material']);

export function defineTask() {
  return Object.freeze({
    op_id:'O01',
    class_map:classNames,
    class_ids:Object.freeze([0,1,2]),
    capture_plan:Object.freeze({ color:'RGB', targetCount:1, dimensions:captureDimensions, ambiguous:'review' }),
  });
}

const validLabel = (id) => Number.isInteger(id) && id >= 0 && id < classNames.length;
export function oneHot(id) {
  if (!validLabel(id)) throw new RangeError('Sınıf 0, 1 veya 2 olmalı.');
  return Object.freeze(classNames.map((_,i)=>Number(i===id)));
}

function missingMetadata(row) {
  return [
    ...metadataFields.filter((field)=>!present(row[field])),
    ...(present(row.timestamp) && (!isoTime.test(row.timestamp) || !Number.isFinite(Date.parse(row.timestamp))) ? ['timestamp_format'] : []),
    ...(present(row.content_hash) && !digest.test(row.content_hash) ? ['content_hash_format'] : []),
    ...(row.usage_permission === 'granted' || row.usage_permission === 'denied' ? [] : ['usage_permission']),
  ];
}

export function registerManifest({ dataset_version, samples, near_pairs = [] }) {
  if (!present(dataset_version) || !Array.isArray(samples) || !Array.isArray(near_pairs)) {
    throw new TypeError('dataset_version, samples ve isteğe bağlı near_pairs gerekli.');
  }
  const seen = new Set();
  const raw = samples.map((entry) => {
    if (!present(entry?.sample_id) || seen.has(entry.sample_id)) throw new Error('sample_id boş veya yinelenmiş.');
    seen.add(entry.sample_id);
    const fields = ['sample_id','rgb_source_id',...metadataFields,'usage_permission',...captureDimensions.slice(1,4),'material','site'];
    const row = Object.fromEntries(fields.map((key)=>[key,typeof entry[key]==='string' ? entry[key] : null]));
    const checks = entry.checks ?? {};
    row.content_hash = row.content_hash?.toLowerCase() ?? null;
    row.ratings = Object.freeze(Array.isArray(entry.labels_from_reviewers) ? [...entry.labels_from_reviewers] : []);
    row.adjudicated_label = entry.adjudicated_label ?? null;
    row.checks = Object.freeze({
      decodable:checks.decodable, channels:checks.channels, orientation:checks.orientation, integrity:checks.integrity,
      orientation_checked:checks.orientation_checked, orientation_note:checks.orientation_note,
      parts:checks.parts, visible:checks.visible, blur:checks.blur, inspection:checks.inspection,
    });
    row.missing = Object.freeze(missingMetadata(row));
    return Object.freeze(row);
  });
  const pairs = near_pairs.map((pair)=>{
    if (!Array.isArray(pair) || pair.length!==2 || pair[0]===pair[1] || !pair.every((id)=>seen.has(id))) {
      throw new Error('Yakın kopya çifti iki farklı kayıt kimliği içermeli.');
    }
    return Object.freeze([...pair]);
  });
  return Object.freeze({ op_id:'O02', dataset_version, raw:Object.freeze(raw), pairs:Object.freeze(pairs) });
}

function assess({ sample_id, ratings, adjudicated_label, checks, missing, usage_permission }, observed = false) {
  const trace = [];
  const record = (gate, state, note) => trace.push(Object.freeze({ gate,state,note }));
  const stop = (status,reason) => {
    record('route',status,reason);
    return { sample_id, status, reason, truth:null, trace };
  };
  const { decodable, channels, orientation, orientation_checked, parts, visible, blur } = checks;
  if (checks.integrity===false) {
    record('quality','rejected','integrity_mismatch');
    return stop('rejected','integrity_mismatch');
  }
  if (decodable===false) {
    record('quality','rejected','decode_failed');
    return stop('rejected','decode_failed');
  }
  if (Number.isInteger(parts) && parts!==1) {
    record('task','review',parts===0?'empty_frame':'multiple_parts');
    return stop('review',parts===0?'empty_frame':'multiple_parts');
  }
  if (visible===false) {
    record('task','review','occluded');
    return stop('review','occluded');
  }
  record('task',parts===1 && visible===true?'passed':'unknown','single_rgb');
  if (usage_permission==='denied') {
    record('origin','rejected','permission_denied');
    return stop('rejected','permission_denied');
  }
  if (!observed && missing.length) {
    record('origin','review',missing.join(', '));
    return stop('review','missing_metadata');
  }
  record('origin',observed?'unknown':'passed',observed?'metadata_unavailable':'provenance_recorded');
  if (Number.isInteger(channels) && channels!==3) {
    record('quality','rejected','unexpected_channels');
    return stop('rejected','unexpected_channels');
  }
  if (blur==='blurred') {
    record('quality','review','blurred');
    return stop('review','blurred');
  }
  const orientationOK = orientation_checked===true && (orientation===null || Number.isInteger(orientation)&&orientation>=1&&orientation<=8);
  const qualityOK = decodable===true && channels===3 && orientationOK && parts===1 && visible===true && blur==='clear';
  if (!observed && !qualityOK) {
    record('quality','review','quality_unverified');
    return stop('review','quality_unverified');
  }
  record('quality',qualityOK?'passed':'unknown',qualityOK?'checks_pass':'metadata_unavailable');
  if (ratings.length!==2 || !ratings.every(validLabel)) {
    record('votes','review','two_valid_votes');
    return stop('review','two_valid_votes');
  }
  const disagreement = ratings[0]!==ratings[1];
  record('votes',disagreement?'review':'passed',ratings.join(' / '));
  if (disagreement && !validLabel(adjudicated_label)) {
    record('adjudication','review','label_disagreement');
    return stop('review','label_disagreement');
  }
  const truth = disagreement ? adjudicated_label : ratings[0];
  if (disagreement) record('adjudication','passed',String(truth));
  record('route','accepted',disagreement?'adjudicated':'label_agreement');
  return { sample_id, status:'accepted', reason:disagreement?'adjudicated':'label_agreement', truth, trace };
}

const finalize = (decision)=>Object.freeze({ ...decision, trace:Object.freeze(decision.trace) });
const redirect = (old,status,reason,canonical_id) => ({
  ...old,status,reason,canonical_id,truth:null,
  trace:[...old.trace.slice(0,-1),Object.freeze({ gate:'duplicates',state:status,note:reason }),
    Object.freeze({ gate:'route',state:status,note:reason })],
});

export function curateManifest(manifest) {
  const { raw,pairs,dataset_version } = manifest;
  const decisions = new Map(raw.map((row)=>[row.sample_id,assess(row)]));
  const byHash = new Map();
  const canonical = new Map();
  for (const row of raw) {
    if (!digest.test(row.content_hash ?? '') || row.checks.integrity===false) continue;
    const members = byHash.get(row.content_hash) ?? [];
    members.push(row.sample_id);
    byHash.set(row.content_hash,members);
  }
  for (const members of byHash.values()) {
    if (members.length<2) continue;
    members.sort(stable);
    const first = members[0];
    const labels = new Set(members.map((id)=>decisions.get(id).truth).filter(validLabel));
    const unresolved = members.some((id)=>decisions.get(id).reason==='label_disagreement');
    const conflict = labels.size>1 || unresolved;
    for (const id of members) {
      canonical.set(id,first);
      const prior = decisions.get(id);
      if (prior.status==='rejected') continue;
      if (conflict) decisions.set(id,redirect(prior,'review','duplicate_label_conflict',first));
      else if (id!==first) decisions.set(id,redirect(prior,'rejected','exact_duplicate',first));
      else if (prior.status==='accepted') decisions.set(id,{ ...prior,canonical_id:first });
    }
  }
  const accepted = [];
  const byAccepted = new Map();
  for (const row of raw) {
    const decision = decisions.get(row.sample_id);
    if (decision.status!=='accepted') continue;
    const result = Object.freeze({
      sample_id:row.sample_id, physical_part_id:row.physical_part_id, group_id:null,
      rgb_source_id:row.rgb_source_id, content_hash:row.content_hash, orientation:row.checks.orientation,
      truth:decision.truth, quality:'accepted', one_hot:oneHot(decision.truth),
      camera:row.camera, lighting:row.lighting, background:row.background,
      timestamp:row.timestamp, capture_session:row.capture_session, site:row.site,
    });
    accepted.push(result);
    byAccepted.set(row.sample_id,result);
  }
  const edges = new Map();
  for (const pair of pairs) {
    const [left,right] = pair.map((id)=>canonical.get(id) ?? id).sort(stable);
    if (left===right || !byAccepted.has(left) || !byAccepted.has(right)) continue;
    const a=byAccepted.get(left), b=byAccepted.get(right);
    edges.set(JSON.stringify([left,right]),Object.freeze({ from:left,to:right, kind:'near_duplicate',
      physical_part_ids:Object.freeze([a.physical_part_id,b.physical_part_id]) }));
  }
  return Object.freeze({
    op_id:'O03', dataset_version,
    accepted:Object.freeze(accepted), quality_log:Object.freeze([...decisions.values()].map(finalize)),
    near_edges:Object.freeze([...edges.values()]),
  });
}

export function inspectRecordedCase(example) {
  return finalize(assess({
    sample_id:example.sample_id,
    checks:{ parts:example.parts_in_frame,decodable:example.decodable },
    ratings:example.labels_from_reviewers ?? [],
    adjudicated_label:example.adjudicated_label ?? null,
  },true));
}

export function expandQuota(recipe) {
  const accepted=[];
  const groups=[];
  const code=(n)=>String(n).padStart(2,'0');
  for (const [lane,counts] of Object.entries(recipe.groups_by_class)) {
    for (const [truth,count] of counts.entries()) {
      for (let g=recipe.indices_start;g<recipe.indices_start+count;g++) {
        const id = recipe.group_id_format.replace('{SPLIT_UPPER}',lane.toUpperCase()).replace('{class_id}',String(truth)).replace('{group_index:02d}',code(g));
        const samples=[];
        for (let i=recipe.indices_start;i<recipe.indices_start+recipe.samples_per_group;i++) {
          const sample_id=recipe.sample_id_format.replace('{group_id}',id).replace('{within_group_index:02d}',code(i));
          const row=Object.freeze({ sample_id,group_id:id,physical_part_id:id,truth,quality:'accepted',
            one_hot:oneHot(truth), source_lane:lane, camera:null, lighting:null, background:null });
          samples.push(row);
          accepted.push(row);
        }
        groups.push(Object.freeze({ id,truth,source_lane:lane,samples:Object.freeze(samples) }));
      }
    }
  }
  return Object.freeze({ accepted:Object.freeze(accepted),groups:Object.freeze(groups) });
}

export function evidenceByClass(rows, field, value) {
  return Object.freeze(classNames.map((_,truth)=>{
    const sameClass=rows.filter((row)=>row.truth===truth);
    const unknown=sameClass.filter((row)=>row[field]==null).length;
    return Object.freeze({ total:sameClass.length,unknown,
      matched:sameClass.filter((row)=>value==='*' ? row[field]!=null : row[field]===value).length });
  }));
}
