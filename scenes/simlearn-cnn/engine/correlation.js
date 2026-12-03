export class CorrelationInputError extends Error {
  constructor(field, message) {
    super(message);
    this.name = 'CorrelationInputError';
    this.field = field;
  }
}

function tensor(record, label) {
  if (record == null) throw new CorrelationInputError(label, label + ' tensörü bekleniyor.');
  const { shape, values } = record;
  if (!Array.isArray(shape) || shape.length !== 4 || shape.some((n) => !Number.isSafeInteger(n) || n < 1)) {
    throw new CorrelationInputError(label, label + ' dört pozitif eksen içermeli.');
  }
  const size = shape.reduce((a, b) => a * b, 1);
  if (!values || size !== values.length || !Array.from(values).every(Number.isFinite)) {
    throw new CorrelationInputError(label, label + ' şekli ve sonlu değer sayısı uyuşmuyor.');
  }
  return { shape: Object.freeze([...shape]), values: Float64Array.from(values) };
}

function axisPair(value, field, minimum) {
  if (!Array.isArray(value) || value.length !== 2 || value.some((n) => !Number.isSafeInteger(n) || n < minimum)) {
    throw new CorrelationInputError(field, field + ' için iki tamsayı gerekli, alt sınır ' + minimum + '.');
  }
  return Object.freeze([...value]);
}

const outputDim = (size, kernel, stride, padding, dilation) =>
  Math.floor((size + 2 * padding - dilation * (kernel - 1) - 1) / stride) + 1;

export function createCorrelation({ X, K, bias = null, stride = [1, 1], padding = [0, 0], dilation = [1, 1], groups = 1 }) {
  const input = tensor(X, 'X');
  const kernel = tensor(K, 'K');
  const [N, Cin, H, W] = input.shape;
  const [Cout, localChannels, KH, KW] = kernel.shape;
  stride = axisPair(stride, 'CONV_STRIDE', 1);
  padding = axisPair(padding, 'CONV_PADDING', 0);
  dilation = axisPair(dilation, 'CONV_DILATION', 1);
  if (!Number.isSafeInteger(groups) || groups < 1 || Cin % groups || Cout % groups || localChannels !== Cin / groups) {
    throw new CorrelationInputError('CONV_GROUPS', 'Groups, Cin ve Cout değerlerini bölmeli. K kanal boyutu Cin/groups olmalı.');
  }
  if (bias != null && (bias.length !== Cout || !Array.from(bias).every(Number.isFinite))) {
    throw new CorrelationInputError('bias', 'Her çıkış kanalı için bir sonlu bias gerekli.');
  }
  const biases = bias == null ? null : Float64Array.from(bias);
  const Hout = outputDim(H, KH, stride[0], padding[0], dilation[0]);
  const Wout = outputDim(W, KW, stride[1], padding[1], dilation[1]);
  const size = N * Cout * Hout * Wout;
  if (Hout < 1 || Wout < 1 || !Number.isSafeInteger(size)) {
    throw new CorrelationInputError('shape', 'Çıkış boyutu geçersiz. Etkin çekirdek, stride ve padding ayarlarını kontrol et.');
  }
  const shape = Object.freeze([N, Cout, Hout, Wout]);
  const effective = Object.freeze([dilation[0] * (KH - 1) + 1, dilation[1] * (KW - 1) + 1]);
  const inputAt = (n, c, h, w) => input.values[((n * Cin + c) * H + h) * W + w];
  const weightAt = (f, c, u, v) => kernel.values[((f * localChannels + c) * KH + u) * KW + v];

  function window(address, { operandsOnly = false } = {}) {
    if (address.length !== 4 || address.some((v, i) => !Number.isInteger(v) || v < 0 || v >= shape[i])) {
      throw new RangeError('Çıkış adresi NCHW sınırları dışında.');
    }
    return calculate(address,true,operandsOnly);
  }

  function calculate(address, trace, operandsOnly = false) {
    const [n, f, i, j] = address;
    const group = Math.floor(f / (Cout / groups));
    const top = i * stride[0] - padding[0], left = j * stride[1] - padding[1];
    const channels = trace ? [] : null;
    let sum = 0;
    for (let local = 0; local < localChannels; local++) {
      const channel = group * localChannels + local;
      const terms = trace ? [] : null;
      let subtotal = 0;
      for (let u = 0; u < KH; u++) {
        for (let v = 0; v < KW; v++) {
          const h = top + u * dilation[0];
          const w = left + v * dilation[1];
          const padded = h < 0 || w < 0 || h >= H || w >= W;
          const x = padded ? 0 : inputAt(n, channel, h, w);
          const k = weightAt(f, local, u, v);
          const product = operandsOnly ? undefined : x * k;
          if (!operandsOnly) subtotal += product;
          if (trace) terms.push(Object.freeze({ h, w, u, v, x, k, product, subtotal: operandsOnly ? undefined : subtotal, padded }));
        }
      }
      sum += subtotal;
      if (trace) channels.push(Object.freeze({ channel, local, subtotal, terms: Object.freeze(terms) }));
    }
    const b = biases?.[f] ?? 0;
    if (!trace) return sum + b;
    return Object.freeze({
      address: Object.freeze([...address]), origin:Object.freeze([top,left]), group,
      channels: Object.freeze(channels), sum: operandsOnly ? undefined : sum, bias: b, hasBias: biases !== null, value: operandsOnly ? undefined : sum + b,
    });
  }

  function addressAt(index) {
    if (!Number.isInteger(index) || index < 0 || index >= size) throw new RangeError('Hücre indeksi geçersiz.');
    return [Math.floor(index / (Cout * Hout * Wout)), Math.floor(index / (Hout * Wout)) % Cout, Math.floor(index / Wout) % Hout, index % Wout];
  }

  function evaluate() {
    const values = new Float64Array(size);
    for (let index = 0; index < size; index++) values[index] = calculate(addressAt(index),false);
    return values;
  }

  return Object.freeze({
    inputShape: input.shape, kernelShape: kernel.shape, shape, size, effective,
    stride, padding, dilation, groups, inputAt, weightAt, window, addressAt, evaluate,
    parameters: kernel.values.length + (biases?.length ?? 0),
    macsPerSample: Cout * Hout * Wout * localChannels * KH * KW,
  });
}
