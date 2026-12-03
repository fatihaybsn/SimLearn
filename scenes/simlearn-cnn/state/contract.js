import concepts from '../assets/concepts.json' with { type: 'json' };
import scenarios from '../assets/scenarios.json' with { type: 'json' };
import mechanisms from '../assets/mechanisms.json' with { type: 'json' };
import simulation from '../assets/simulation.json' with { type: 'json' };
import { createCorrelation } from '../engine/correlation.js';

export const scenario = scenarios.scenarios[0];
export const operation = simulation.operations[0];
export const connections = Object.freeze(Object.fromEntries(simulation.connections.map((edge) => [edge.id, Object.freeze(edge)])));
const events = new Set(simulation.events.map(({ id }) => id));
const contractReady = scenario.id === 'S04' && scenario.mode === 'analytic'
  && concepts.nodes[0]?.id === 'C09' && mechanisms.mechanisms[0]?.id === 'M09'
  && operation?.id === 'O09' && scenario.operations.includes(operation.id)
  && mechanisms.mechanisms[0].operation_ids.includes(operation.id)
  && operation.reads.includes(connections.L018?.target_field)
  && operation.writes.includes(connections.L029?.source_field)
  && ['E01', 'E03', 'E11', 'E13', 'E15'].every((id) => events.has(id));

export const presetNames = Object.freeze({
  default: 'S04 · Varsayılan', stride: 'S04 · Stride 2', padding: 'S04 · Padding 1',
  dilation: 'S04 · Dilation 2', grouped: 'S04 türevi · Groups 2', pointwise: 'S04 türevi · 1×1',
  custom: 'Özel eksenler',
});

const { X, K, b, variants } = scenario.example_data;
const axisConfig = ({ stride, padding, dilation }, groups = 1, kernel = '2×2') =>
  Object.freeze({ sh: stride, sw: stride, ph: padding, pw: padding, dh: dilation, dw: dilation, groups, kernel });

export const presets = Object.freeze({
  default: axisConfig(variants[0]), stride: axisConfig(variants[1]), padding: axisConfig(variants[2]),
  dilation: axisConfig(variants[3]), grouped: axisConfig(variants[0], 2), pointwise: axisConfig(variants[0], 1, '1×1'),
});
export const defaults = presets.default;
export const technicalKeys = Object.freeze(Object.keys(defaults));

export function correlationFor(config, input = { X, K, b }) {
  if (!contractReady) throw new Error('S04 / O09 kaynak sözleşmesi çözülemedi.');
  if (input?.X == null || input?.K == null) return null;
  const channels = input.X.length;
  const filters = input.K.length;
  const groupChannels = channels / config.groups;
  const pointwise = config.kernel === '1×1';
  // Grouped projection takes only the original coefficient planes of the filter's own group.
  const projected = config.groups === 1 || config.groups === 2
    ? input.K.map((planes, filter) => {
      const start = Math.floor(filter / (filters / config.groups)) * groupChannels;
      return planes.slice(start, start + groupChannels).map((plane) =>
        pointwise ? [[plane[0].reduce((sum, value) => sum + value, 0)]] : plane);
    })
    : input.K;
  const [height, width] = [input.X[0].length, input.X[0][0].length];
  const [kh, kw] = [projected[0][0].length, projected[0][0][0].length];
  return createCorrelation({
    X: { shape: [1, channels, height, width], values: input.X.flat(2) },
    K: { shape: [filters, projected[0].length, kh, kw], values: projected.flat(3) },
    bias: input.b,
    stride: [config.sh, config.sw], padding: [config.ph, config.pw], dilation: [config.dh, config.dw],
    groups: config.groups,
  });
}

export function isDerived(config) {
  return config.groups !== 1 || config.kernel !== '2×2';
}
