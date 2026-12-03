import { correlationFor, defaults, scenario, operation, connections } from './contract.js';
import { CorrelationInputError } from '../engine/correlation.js';

function phaseAt(offset, operationWindow, kernelArea) {
  if (offset === 0) return { type: 'window' };
  const channel = Math.floor((offset - 1) / (kernelArea + 1));
  const term = (offset - 1) % (kernelArea + 1);
  if (channel < operationWindow.channels.length) {
    return { type: term === kernelArea ? 'subtotal' : 'multiply', channel, term };
  }
  return { type: offset === operationWindow.channels.length * (kernelArea + 1) + 1 ? 'bias' : 'commit' };
}

export function createWindowRun({ input, initial = defaults, microEngine = null } = {}) {
  let serial = 0;
  const runs = [];
  let active;
  let view;
  let lastViewEvent;

  function fork(config, event) {
    let engine = null;
    let error = null;
    try {
      engine = microEngine??correlationFor(config, input);
    } catch (failure) {
      if (!(failure instanceof CorrelationInputError)) throw failure;
      error = failure.message;
    }
    const kernelArea = engine ? engine.kernelShape[2] * engine.kernelShape[3] : 0;
    const phases = engine ? 3 + engine.kernelShape[1] * (kernelArea + 1) : 0;
    const scenarioId=microEngine?'S07':scenario.id;
    const branch_id = (microEngine?'S07-CONV':'S04')+'-' + String(++serial).padStart(3, '0');
    const address = Object.freeze({
      run_id:scenarioId,branch_id,scenario_id:scenarioId,provenance:scenario.mode,
      op_id:operation.id,layer_id:'O09',sample_id:microEngine?'S07/sample/0':'S04:X:0',
      tensor_revision:branch_id+'/X',weight_version:microEngine?'S07/before/K':branch_id+'/K',
    });
    active = {
      address, config: Object.freeze({ ...config }), engine, kernelArea, phases, error,
      snapshots: [Object.freeze({
        ...address, snapshot_id: branch_id + '/0', event_id: event, index: 0,
        state: engine ? 'Q02' : 'Q01', committed: 0, windowIndex: 0,
        phase: Object.freeze({ type: 'ready' }),
      })],
      windows: [],
      outputs: [],
    };
    runs.push(active);
    follow();
  }

  function follow() {
    view = { run: active, cursor: null, selected: null };
  }

  function step(expectedSnapshotId) {
    if (expectedSnapshotId != null && expectedSnapshotId !== active.snapshots.at(-1).snapshot_id) return false;
    const { engine, phases, kernelArea, snapshots, windows, outputs, address } = active;
    if (!engine || snapshots.length > engine.size * phases) return false;
    const index = snapshots.length;
    const windowIndex = Math.floor((index - 1) / phases);
    const offset = (index - 1) % phases;
    const record = offset === 0 ? engine.window(engine.addressAt(windowIndex)) : windows[windowIndex];
    const phase = phaseAt(offset, record, kernelArea);
    if (offset === 0) windows.push(record);
    if (phase.type === 'commit') outputs.push(record.value);
    const state = index === engine.size * phases ? 'Q08' : 'Q03';
    snapshots.push(Object.freeze({
      ...address, snapshot_id: address.branch_id + '/' + index, event_id: 'E03', index, state,
      committed: outputs.length, windowIndex, coordinate: record.address, phase: Object.freeze(phase),
    }));
    return true;
  }

  function frame() {
    const { run, cursor, selected } = view;
    const { engine, snapshots, windows, outputs } = run;
    const snapshot = cursor == null ? snapshots.at(-1) : snapshots[cursor];
    const windowIndex = selected ?? snapshot.windowIndex;
    // A future cell can show its operand addresses, but published products are gated by snapshot.
    const record = engine
      ? windows[windowIndex] ?? engine.window(engine.addressAt(windowIndex), { operandsOnly:true })
      : null;
    const inspected = snapshot.windowIndex !== windowIndex;
    const phase = !inspected ? snapshot.phase
      : { type: windowIndex < snapshot.committed ? 'commit' : 'window' };
    return Object.freeze({
      engine, record, phase, windowIndex, snapshot, config: run.config, error: run.error,
      outputs: Object.freeze(outputs.slice(0, snapshot.committed)),
      totalSteps: engine ? engine.size * run.phases : 0, latestIndex: snapshots.length - 1,
      inspecting: run !== active || cursor != null || selected != null,
      historical: run !== active || cursor != null,
      viewEvent: lastViewEvent, activeBranch: active.address.branch_id,
    });
  }

  function select(index) {
    const { engine } = view.run;
    if (!engine || !Number.isInteger(index) || index < 0 || index >= engine.size) return false;
    view.selected = index;
    lastViewEvent = 'E13';
    return true;
  }

  function seek(index, branchId = view.run.address.branch_id) {
    const run = runs.find(({ address }) => address.branch_id === branchId);
    if (!run || !Number.isInteger(index) || index < 0 || index >= run.snapshots.length) return false;
    view = { run, cursor: index, selected: null };
    lastViewEvent = 'E13';
    return true;
  }

  function branches() {
    return runs.map(({ address, snapshots }) => Object.freeze({
      id: address.branch_id, latest: snapshots.length - 1, active: address.branch_id === active.address.branch_id,
    }));
  }

  function outputPort() {
    const last = active.snapshots.at(-1);
    if (last.state !== 'Q08') return null;
    return Object.freeze({
      id: connections.L029.source_field, from: operation.id, connection: connections.L029.id,
      ...active.address, snapshot_id: last.snapshot_id,
      shape:active.engine.shape,values:Object.freeze([...active.outputs]),
      ...(microEngine?{micro_engine:active.engine}:{}),
    });
  }

  fork(initial, 'E01');
  return Object.freeze({
    step, frame, select, seek, follow, branches, outputPort,
    configure: (config) => fork(config, 'E11'),
    reset: () => fork(defaults, 'E15'),
  });
}
