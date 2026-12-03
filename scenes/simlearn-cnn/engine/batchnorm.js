const freeze = Object.freeze;
export class NormInputError extends Error {}

function requireValue(ok, message) {
  if (!ok) throw new NormInputError(message);
}

function finiteVector(values, length, name) {
  requireValue(values?.length === length, name + ' boyutu uyuşmuyor.');
  const copy = Array.from(values);
  requireValue(copy.every(Number.isFinite), name + ' sonlu değerler içermeli.');
  return freeze(copy);
}

export function createRunning(channels, { mean, variance, version = 'initial', count = 0 } = {}) {
  requireValue(Number.isSafeInteger(channels) && channels > 0 &&
    Number.isSafeInteger(count) && count >= 0 && typeof version === 'string' && version.length > 0, 'Running buffer adresi geçersiz.');
  const mu = finiteVector(mean ?? Array(channels).fill(0), channels, 'Running μ');
  const v = finiteVector(variance ?? Array(channels).fill(1), channels, 'Running varyans');
  requireValue(v.every(value => value >= 0), 'Running varyans negatif olamaz.');
  return freeze({ mean:mu, variance:v, version, count });
}

export function normalize2d(input, options = {}) {
  const { mode = 'train', method = 'batch', epsilon = 1e-5, momentum = .1, groups = 1,
    version = 'next' } = options;
  const shape = input?.shape;
  requireValue(Array.isArray(shape) && shape.length === 4 && shape.every(v => Number.isSafeInteger(v) && v > 0),
    'Norm girişi NCHW olmalı.');
  const [N,C,H,W] = shape;
  const area = H * W;
  const size = N * C * area;
  requireValue(Number.isSafeInteger(size), 'NCHW boyut sınırı aşıldı.');
  const x = finiteVector(input.values, size, 'NCHW');
  requireValue(['train','eval'].includes(mode) && ['batch','group'].includes(method) &&
    Number.isFinite(epsilon) && epsilon > 0 && Number.isFinite(momentum) && momentum >= 0 && momentum <= 1,
    'Norm modu, epsilon veya momentum geçersiz.');
  const gamma = finiteVector(options.gamma ?? Array(C).fill(1), C, 'γ');
  const beta = finiteVector(options.beta ?? Array(C).fill(0), C, 'β');
  const isBatch = method === 'batch';
  const usesBatch = isBatch && mode === 'train';
  requireValue(!usesBatch || N * area > 1, 'Train BatchNorm kanal başına n > 1 gerektirir.');
  requireValue(isBatch || Number.isSafeInteger(groups) && groups > 0 && C % groups === 0,
    'GroupNorm grup sayısı kanal sayısını bölmeli.');
  let running = isBatch ? options.running : null;
  if (isBatch) {
    requireValue(running && running.mean && running.variance, 'BatchNorm running buffer gerekli.');
    const checked = createRunning(C, running);
    if (!Object.isFrozen(running) || !Array.isArray(running.mean) || !Object.isFrozen(running.mean) ||
      !Array.isArray(running.variance) || !Object.isFrozen(running.variance)) running = checked;
    requireValue(!usesBatch || version !== running.version, 'Train adayı yeni running sürümü gerektirir.');
  }

  const unitCount = isBatch ? C : N * groups;
  const groupWidth = C / groups;
  const indices = Array.from({length:unitCount}, () => []);
  const cells = Array(size);
  for (let i = 0; i < size; i++) {
    const c = Math.floor(i / area) % C;
    const n = Math.floor(i / (C * area));
    const unit = isBatch ? c : n * groups + Math.floor(c / groupWidth);
    indices[unit].push(i);
  }
  const units = freeze(indices.map((members, unit) => {
    const count = members.length;
    const fixed = isBatch && mode === 'eval';
    let mean = fixed ? running.mean[unit] : 0;
    if (!fixed) members.forEach((i,j) => { mean += (x[i] - mean) / (j + 1); });
    const squares = fixed ? null : freeze(members.map(i => (x[i] - mean) ** 2));
    const squareSum = squares?.reduce((sum,v) => sum + v, 0) ?? null;
    const variance = fixed ? running.variance[unit] : squareSum / count;
    const unbiased = usesBatch ? squareSum / (count - 1) : null;
    const invstd = 1 / Math.sqrt(variance + epsilon);
    for (const i of members) {
      const c = Math.floor(i / area) % C;
      const centered = x[i] - mean;
      const hat = centered * invstd;
      const y = gamma[c] * hat + beta[c];
      cells[i] = freeze({ i, c, unit, x:x[i], centered, hat, gamma:gamma[c], beta:beta[c], y });
    }
    requireValue(Number.isFinite(mean) && Number.isFinite(variance) && (unbiased === null || Number.isFinite(unbiased)),
      'Norm istatistiği Float64 sınırını aştı.');
    return freeze({ unit, indices:freeze(members), count, mean, variance, unbiased, squareSum, invstd, fixed });
  }));
  const values = freeze(cells.map(cell => cell.y));
  requireValue(values.every(Number.isFinite), 'Norm çıktısı Float64 sınırını aştı.');
  const pending = usesBatch ? createRunning(C, {
    mean:units.map((unit,c) => (1-momentum)*running.mean[c] + momentum*unit.mean),
    variance:units.map((unit,c) => (1-momentum)*running.variance[c] + momentum*unit.unbiased),
    count:running.count + 1, version,
  }) : null;
  return freeze({ shape:freeze([...shape]), values, cells:freeze(cells), units, mode, method, epsilon, momentum, groups,
    running, pending, gamma, beta });
}

export function normBackward(cache, upstream, { evalInputOnly = false } = {}) {
  requireValue(cache?.cells && cache.units, 'İleri norm izi gerekli.');
  requireValue(cache.mode !== 'eval' || evalInputOnly && cache.method === 'batch',
    'Eval otomatik gradyan kaydetmez. Dondurulmuş BN için açık giriş türevi gerekir.');
  const dy = finiteVector(upstream, cache.cells.length, 'dY');
  const dx = Array(dy.length), terms = Array(dy.length);
  const dgamma = Array(cache.gamma.length).fill(0), dbeta = Array(cache.beta.length).fill(0);
  const totals = freeze(cache.units.map(unit => {
    const sum = unit.indices.reduce((s,i) => s + dy[i]*cache.cells[i].gamma, 0);
    const sumHat = unit.indices.reduce((s,i) => s + dy[i]*cache.cells[i].gamma*cache.cells[i].hat, 0);
    for (const i of unit.indices) {
      const { c, gamma, hat } = cache.cells[i];
      const dHat = dy[i]*gamma;
      const local = unit.fixed ? dHat*unit.invstd :
        unit.invstd/unit.count*(unit.count*dHat - sum - hat*sumHat);
      dx[i] = local;
      if (!evalInputOnly) {
        dgamma[c] += dy[i]*hat;
        dbeta[c] += dy[i];
      }
      terms[i] = freeze({ dy:dy[i], dHat, dx:local, gammaTerm:evalInputOnly?null:dy[i]*hat, betaTerm:evalInputOnly?null:dy[i] });
    }
    return freeze({ sum, sumHat });
  }));
  requireValue([...dx,...dgamma,...dbeta].every(Number.isFinite), 'Norm gradyanı Float64 sınırını aştı.');
  return freeze({ dx:freeze(dx), dgamma:evalInputOnly?null:freeze(dgamma), dbeta:evalInputOnly?null:freeze(dbeta),
    terms:freeze(terms), totals });
}
