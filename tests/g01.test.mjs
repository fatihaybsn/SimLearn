import test from 'node:test';
import assert from 'node:assert/strict';
import { archive, member, scenarioRecords } from './research-archive.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CorrelationInputError, createCorrelation } from '../scenes/simlearn-cnn/engine/correlation.js';
import { correlationFor, defaults, presets, connections, scenario } from '../scenes/simlearn-cnn/state/contract.js';
import { createWindowRun } from '../scenes/simlearn-cnn/state/window-run.js';

const oracle = scenarioRecords().find(({ id }) => id==='S04');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

test('G01 kaynak kesitleri arşivle aynı ve hesaplama beklenen sonuçları yüklemiyor', () => {
  const assets = new URL('../scenes/simlearn-cnn/assets/',import.meta.url);
  for (const name of ['concepts.json','scenarios.json','mechanisms.json','simulation.json']) {
    const copy = JSON.parse(readFileSync(new URL(name,assets),'utf8'));
    const original = member(name);
    assert.equal(copy.source.sha256,hash(readFileSync(archive)));
    assert.equal(copy.source.member_sha256,hash(original));
    const source = JSON.parse(original);
    assert.equal(copy.schema_version,source.schema_version);
    for (const [key,sourceRecords] of Object.entries(source)) {
      if (!Array.isArray(sourceRecords)) continue;
      const records=copy[key];
      assert.deepEqual(records.map(({ id })=>id).sort(),sourceRecords.map(({ id })=>id).sort(),name+'/'+key);
      for (const record of records) {
        const expected = structuredClone(source[key].find(({ id })=>id===record.id));
        if (key==='scenarios') delete expected.expected_results;
        assert.deepEqual(record,expected);
      }
    }
  }
  assert.equal(scenario.expected_results,undefined);
  assert.equal(connections.L018.target_field,'batch.X');
  assert.equal(connections.L029.source_field,'fwd.conv');
});

for (const [preset, expected] of Object.entries({ default:'Z',stride:'stride2',padding:'padding1',dilation:'dilation2' })) {
  test('S04 tam Z · '+preset, () => {
    const model = correlationFor(presets[preset]);
    const reference = oracle.expected_results[expected];
    assert.deepEqual(model.shape,[1,reference.length,reference[0].length,reference[0][0].length]);
    assert.deepEqual(Array.from(model.evaluate()),reference.flat(2));
  });
}

test('O09 seçili hücrenin iki kanal ürünü, alt toplamları ve tek bias', () => {
  const engine=correlationFor(defaults);
  const cell=engine.window([0,0,0,0]);
  assert.deepEqual(cell.channels.map((c)=>c.terms.map(({ product })=>product===0?0:product)),[[0,0,0,-2],[0,0,0,0]]);
  assert.deepEqual(cell.channels.map(({ subtotal })=>subtotal),[-2,0]);
  assert.equal(cell.bias,.5);
  assert.equal(cell.value,-1.5);
  assert.equal(engine.parameters,18);
  assert.equal(engine.macsPerSample,64);
  const border=correlationFor(presets.padding).window([0,0,0,0]);
  assert.deepEqual(border.origin,[-1,-1]);
  assert.equal(border.channels[0].terms.filter(({ padded })=>padded).length,3);
  const dilated=correlationFor(presets.dilation).window([0,0,0,0]);
  assert.deepEqual(dilated.channels[0].terms.map(({ h,w })=>[h,w]),[[0,0],[0,2],[2,0],[2,2]]);
});

test('Groups 2 kanalları ayırır, 1×1 aynı konumda kanalları toplar', () => {
  const grouped=correlationFor(presets.grouped);
  assert.deepEqual(grouped.kernelShape,[2,1,2,2]);
  assert.deepEqual(grouped.window([0,0,1,1]).channels.map(({ channel })=>channel),[0]);
  assert.deepEqual(grouped.window([0,1,1,1]).channels.map(({ channel })=>channel),[1]);
  assert.deepEqual(Array.from(grouped.evaluate()),[-1.5,1.5,1.5,1.5,1.5,-.5,-.5,1.5]);
  const pointwise=correlationFor(presets.pointwise);
  assert.deepEqual(pointwise.shape,[1,2,3,3]);
  const window=pointwise.window([0,0,1,1]);
  assert.deepEqual(window.channels.map(({ terms })=>terms[0].product),[2,1]);
  assert.equal(window.value,3.5);
  assert.deepEqual(correlationFor({...defaults,sh:2,sw:1}).shape,[1,2,1,2]);
});

test('Genel motor N>1 ve bias yok seçeneklerini destekler', () => {
  const engine = createCorrelation({ X:{shape:[2,2,1,1],values:[1,2,-2,5]},
    K:{shape:[1,2,1,1],values:[2,3]} });
  assert.deepEqual(Array.from(engine.evaluate()),[8,11]);
  assert.equal(engine.window([1,0,0,0]).hasBias,false);
  assert.throws(()=>engine.window([2,0,0,0]),RangeError);
});

test('Geçersiz şekil, grup, tensör ve negatif sınır reddedilir', () => {
  for (const [patch,field] of [[{dh:4},'shape'],[{groups:3},'CONV_GROUPS'],[{sh:0},'CONV_STRIDE'],
    [{pw:-1},'CONV_PADDING'],[{dw:1.5},'CONV_DILATION']]) {
    assert.throws(()=>correlationFor({...defaults,...patch}),
      (error)=>error instanceof CorrelationInputError && error.field===field);
  }
  assert.throws(()=>createCorrelation({X:{shape:[1,1,1,2],values:[1]},K:null}),CorrelationInputError);
  assert.throws(()=>createCorrelation({X:{shape:[1,1,1,1],values:[NaN]},K:null}),CorrelationInputError);
});

test('E03 yayın, E13 salt okunur ve L029 yalnız tam çıkışı yayımlar', () => {
  const run=createWindowRun();
  const id=run.frame().snapshot.snapshot_id;
  assert.equal(run.frame().snapshot.state,'Q02');
  assert.equal(run.outputPort(),null);
  run.select(7);
  assert.equal(run.frame().record.value,undefined);
  assert.equal(run.frame().viewEvent,'E13');
  assert.equal(run.frame().snapshot.snapshot_id,id);
  run.follow();
  assert.equal(run.step(id),true);
  assert.equal(run.step(id),false);
  assert.equal(run.frame().phase.type,'window');
  const types=[];
  for (let i=0;i<12;i++) {
    assert.equal(run.step(),true);
    types.push(run.frame().phase.type);
  }
  assert.deepEqual(types,['multiply','multiply','multiply','multiply','subtotal','multiply','multiply','multiply','multiply','subtotal','bias','commit']);
  assert.deepEqual(run.frame().outputs,[-1.5]);
  assert.equal(run.outputPort(),null);
  while(run.step()) {}
  const output=run.outputPort();
  assert.deepEqual(output.values,oracle.expected_results.Z.flat(2));
  assert.equal(output.id,'fwd.conv');
  assert.equal(output.connection,'L029');
  assert.equal(run.frame().snapshot.state,'Q08');
  run.seek(1);
  assert.equal(run.frame().outputs.length,0);
  assert.deepEqual(run.outputPort().values,output.values);
});

test('E11 yeni dal, Q01 eksik girdi, E15 varsayılan ve eski dal korunur', () => {
  const run=createWindowRun();
  while(run.step()) {}
  const original=run.frame();
  run.configure({...defaults,dh:4});
  assert.equal(run.frame().snapshot.state,'Q01');
  assert.equal(run.frame().snapshot.event_id,'E11');
  assert.equal(run.step(),false);
  assert.equal(run.outputPort(),null);
  run.seek(original.snapshot.index,original.snapshot.branch_id);
  assert.equal(run.frame().historical,true);
  assert.deepEqual(run.frame().outputs,original.outputs);
  run.reset();
  assert.equal(run.frame().snapshot.event_id,'E15');
  assert.equal(run.frame().snapshot.state,'Q02');
  assert.deepEqual(run.frame().config,defaults);
  assert.equal(run.branches().length,3);
  const missing=createWindowRun({ input:{} });
  assert.equal(missing.frame().snapshot.state,'Q01');
  assert.equal(missing.step(),false);
});
