import scenarios from '../assets/scenarios.json' with { type:'json' };
import simulation from '../assets/simulation.json' with { type:'json' };
import concepts from '../assets/concepts.json' with { type:'json' };
import mechanisms from '../assets/mechanisms.json' with { type:'json' };
import { defineTask, expandQuota, inspectRecordedCase, registerManifest, curateManifest } from '../engine/curation.js';

export const intakeScenario = scenarios.scenarios.find(({ id })=>id==='S01');
const mechanismIds = new Set(mechanisms.mechanisms.map(({ id })=>id));
const conceptIds = new Set(concepts.nodes.map(({ id })=>id));
const relationIds = new Set(simulation.connections.map(({ id })=>id));
export const intakeOps = Object.freeze(intakeScenario.operations.filter((id)=>id!=='O04'));
if (intakeOps.join()!=='O01,O02,O03' || !intakeOps.every((id)=>simulation.operations.some((op)=>op.id===id))
  || !['M01','M02','M03'].every((id)=>mechanismIds.has(id)) || !['C01','C02','C03'].every((id)=>conceptIds.has(id))
  || !['L001','L002','L003','L004','L005'].every((id)=>relationIds.has(id))) throw new Error('S01 kaynak sözleşmesi eksik.');

export function prepareIntake(source) {
  const task=defineTask();
  if (source) {
    const manifest=registerManifest(source);
    const product=curateManifest(manifest);
    const groups=new Map();
    for (const row of product.accepted) {
      if (!groups.has(row.physical_part_id)) groups.set(row.physical_part_id,{ id:row.physical_part_id,truth:row.truth,samples:[] });
      const group=groups.get(row.physical_part_id);
      if (group.truth!==row.truth) group.truth=null;
      group.samples.push(row);
    }
    const cases=manifest.raw.map((raw,i)=>Object.freeze({ sample_id:raw.sample_id, raw, decision:product.quality_log[i] }));
    return Object.freeze({
      task,manifest,product, cases:Object.freeze(cases),groups:Object.freeze([...groups.values()].map((g)=>Object.freeze({ ...g,samples:Object.freeze(g.samples) }))),
      version:manifest.dataset_version, provenance:'local_manifest', probe:null,
    });
  }
  const { manifest_fixture_recipe, review_examples, leakage_probe } = intakeScenario.example_data;
  const version=intakeScenario.initial_conditions.manifest_version;
  const { groups,accepted }=expandQuota(manifest_fixture_recipe);
  const cases=review_examples.map((record)=>Object.freeze({ sample_id:record.sample_id, raw:Object.freeze({ ...record }),
    decision:inspectRecordedCase(record) }));
  return Object.freeze({ task,groups,cases:Object.freeze(cases), manifest:null, version, provenance:intakeScenario.mode,
    product:Object.freeze({ op_id:'O03', dataset_version:version, accepted,quality_log:Object.freeze(cases.map(({ decision })=>decision)), near_edges:Object.freeze([]) }),
    probe:Object.freeze({ kind:'near_duplicate',physical_part_ids:Object.freeze([...leakage_probe.groups]), proposed_split:Object.freeze([...leakage_probe.proposed_split]), provenance:'S01:leakage_probe' }),
  });
}
