import * as THREE from 'three';
import { color, valueText } from './design.js';

const xIn = -17.7;
const xK = [-10.9, -6.6];
const xProducts = -1.85;
const xSubtotal = 3.05;
const xSum = 7.2;
const xBias = 10.65;
const xOut = 17.6;
const lanes = [-3.34, 3.34];
const capacity = 7;

function grid(d, root, x, z, y, hex, { output = false } = {}) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  root.add(group);
  const under = d.box(group,[0,-0.11,0],[0,0.20,0],color.graphite);
  const footing = d.box(group,[0,-y/2-0.20,0],[0.65,y+0.25,0.65],hex);
  const tiles = new THREE.InstancedMesh(d.boxGeometry,d.solid(0xffffff),capacity ** 2);
  tiles.count = 0;
  tiles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tiles.frustumCulled = false;
  group.add(tiles);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const ink = new THREE.Mesh(d.panelGeometry,new THREE.MeshBasicMaterial({
    map, transparent:true, depthWrite:false, toneMapped:false,
  }));
  ink.rotation.x = -Math.PI / 2;
  ink.position.y = 0.186;
  ink.renderOrder = 4;
  group.add(ink);
  const matrix = new THREE.Matrix4();
  const shade = new THREE.Color();
  const cells = Array.from({ length:capacity ** 2 },()=>({ point:new THREE.Vector3() }));
  let rows = 0;
  let cols = 0;
  let spacing = 1;
  let dirty = true;

  function configure(height, width) {
    if (height === rows && width === cols) return;
    rows = height;
    cols = width;
    spacing = Math.min(1.08,5.15/Math.max(rows,cols));
    tiles.count = rows * cols;
    tiles.boundingSphere = null;
    under.scale.set(cols*spacing+0.15,0.20,rows*spacing+0.15);
    footing.scale.x = Math.max(0.65,cols*spacing*0.58);
    footing.scale.z = Math.max(0.65,rows*spacing*0.58);
    ink.scale.set(cols*spacing,rows*spacing,1);
    for (let index = 0; index < tiles.count; index++) {
      const dx = (index % cols-(cols-1)/2)*spacing;
      const dz = (Math.floor(index/cols)-(rows-1)/2)*spacing;
      cells[index].point.set(x+dx,y+0.17,z+dz);
      cells[index].shade = undefined;
    }
    dirty = true;
  }

  function cell(row, col, value, state = {}) {
    const index = row*cols+col;
    const item = cells[index];
    const nextShade = state.hot ? hex : state.active ? state.tint : state.padded ? color.stone : color.tile;
    if (nextShade !== item.shade || state.hot !== item.hot) {
      const thickness = state.hot ? 0.35 : 0.24;
      matrix.makeScale(spacing*0.90,thickness,spacing*0.90).setPosition(item.point.x-x,0,item.point.z-z);
      tiles.setMatrixAt(index,matrix);
      tiles.setColorAt(index,shade.setHex(nextShade));
      tiles.instanceMatrix.needsUpdate = true;
      tiles.instanceColor.needsUpdate = true;
      item.shade = nextShade;
    }
    const text = valueText(value);
    const foreground = state.hot ? '#fff8eb' : state.padded ? '#756456' : '#292728';
    dirty ||= item.text !== text || item.foreground !== foreground;
    item.text = text;
    item.foreground = foreground;
    item.hot = state.hot;
  }

  function flush() {
    if (!dirty) return;
    dirty = false;
    ctx.clearRect(0,0,512,512);
    const cw = 512/cols;
    const ch = 512/rows;
    ctx.font = '700 '+Math.floor(ch*0.54)+'px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let index = 0; index < tiles.count; index++) {
      const item = cells[index];
      ctx.fillStyle = item.foreground;
      ctx.fillText(item.text,(index%cols+0.5)*cw,(Math.floor(index/cols)+0.5)*ch,cw*0.86);
    }
    map.needsUpdate = true;
  }

  return {
    group, configure, cell, flush, detail:(visible)=>{ ink.visible=visible; },
    position:(row,col)=>cells[row*cols+col].point,
    hit:output ? tiles : null, dispose:()=>tiles.dispose(),
  };
}

function caption(d, parent, x, z, text, ink = '#322d28', width = 7.2) {
  return d.inscription(parent, [x, -0.34, z], width, 1.03, { text, ink, font: '700 73px Arial' });
}

function terminal(d, parent, x, z, label, hex) {
  d.box(parent, [x, 0.26, z], [2.18,1.2,2.10], color.graphite);
  d.box(parent, [x, 0.90, z], [2.30,0.12,2.23], hex);
  const number = d.inscription(parent, [x, 0.97, z], 2.02, 1.75, { font: '700 75px Consolas, monospace' });
  caption(d, parent, x, z + 1.54, label, '#3a322b', 4.2);
  const pin = new THREE.Vector3(x,1.02,z-0.64);
  return { number, pin };
}

export function buildCorrelationView(stage, d) {
  const root = new THREE.Group();
  stage.add(root);
  const inputs = lanes.map((z) => grid(d, root, xIn, z, 0.37, color.data));
  const kernels = xK.map((x) => lanes.map((z) => grid(d, root, x, z, 0.98, color.weight)));
  const products = lanes.map((z) => grid(d, root, xProducts, z, 0.68, color.data));
  const subtotals = lanes.map((z, i) => terminal(d, root, xSubtotal, z, 'Σ Kanal ' + i, color.dataPale));
  const sum = terminal(d, root, xSum, 0, 'Σ Kanallar', color.dataPale);
  const bias = terminal(d, root, xBias, -3.34, '+ bias', color.weightPale);
  const total = terminal(d,root,12.25,0.95,'Σ + bias',color.resultPale);
  const out = lanes.map((z) => grid(d, root, xOut, z, 0.34, color.result, { output: true }));
  const hitTargets = out.map(({ hit })=>hit);
  const grids = [...inputs,...kernels.flat(),...products,...out];
  const channelCaptions = lanes.map((z, i) => caption(d, root, xIn, z+2.9, 'X · Kanal ' + i, '#a84320'));
  for (let filter = 0; filter < xK.length; filter++) {
    for (let channel = 0; channel < lanes.length; channel++) {
      caption(d, root, xK[filter], lanes[channel]+1.65, 'K' + filter + ' / C' + channel, '#594079', 4.0);
    }
  }
  caption(d, root, xIn, -6.81, 'GİRDİ · NCHW', '#a84320');
  caption(d, root, -8.68, -6.81, 'FİLTRE · OIHW', '#594079');
  caption(d, root, 0.4, -6.81, 'ÜRÜNLER  →  TOPLAM', '#873f24', 9.1);
  caption(d, root, xOut, -6.81, 'ÇIKIŞ · NCHW', '#4d5630');
  for (let f = 0; f < lanes.length; f++) caption(d, root, xOut, lanes[f]-2.88, 'Z · Filtre ' + f, '#4d5630', 5.5);
  const traceText = d.inscription(root, [1.4,-0.33,8.4], 34.5, 1.30, { font: '700 74px Consolas, monospace' });
  const shapeText = d.inscription(root, [1.4,-0.33,9.70], 25.8, 0.66, { font: '600 70px Arial', ink: '#514439' });
  const inlet = d.beam(root, color.data, 0.05);
  inlet.join(new THREE.Vector3(-23,-0.15,0), new THREE.Vector3(-20.1,0.08,0));
  const outlet = d.beam(root, color.result, 0.05);
  outlet.join(new THREE.Vector3(20.55,0.42,0), new THREE.Vector3(23.15,-0.15,0));
  const links = [
    d.beam(root, color.data, 0.075), d.beam(root, color.weight, 0.075),
    d.beam(root, color.data, 0.080), d.beam(root, color.data, 0.060),
    d.beam(root, color.weight, 0.070), d.beam(root, color.result, 0.083),
  ];
  const frames = lanes.map(() => ({
    edges: Array.from({ length:4 },()=>d.beam(root,color.data,0.07)),
    from:null, to:null,
    corners:Array.from({ length:4 },()=>new THREE.Vector3()),
  }));
  const carrier = d.box(root, [0,0,0], [0.26,0.26,0.26], color.ink);
  const path = [];
  const source = new THREE.Vector3();
  const target = new THREE.Vector3();

  function paint(frame) {
    path.length = 0;
    const { engine, record, phase, outputs } = frame;
    root.visible = !!engine;
    outlet.mesh.visible = frame.snapshot.state === 'Q08';
    if (!engine) {
      for (const link of links) link.mesh.visible = false;
      return;
    }
    const { inputShape, kernelShape, shape, padding, effective, groups } = engine;
    const [, , h, w] = inputShape;
    const [, , kh, kw] = kernelShape;
    const [, , hz, wz] = shape;
    const [ph, pw] = padding;
    const [, filter, row, col] = record.address;
    const { type } = phase;
    const hasTotal = type === 'bias' || type === 'commit';
    const selectedTerm = type === 'multiply' ? record.channels[phase.channel].terms[phase.term] : null;
    const activeByInput = new Map(record.channels.map((record, local) => [record.channel, { record, local }]));

    for (let c = 0; c < lanes.length; c++) {
      const inputGrid = inputs[c];
      inputGrid.configure(h+2*ph,w+2*pw);
      const channel = activeByInput.get(c);
      const border = frames[c];
      if (channel) {
        const [originH,originW] = record.origin;
        const first = inputGrid.position(originH+ph,originW+pw);
        const last = inputGrid.position(originH+ph+effective[0]-1,originW+pw+effective[1]-1);
        const margin = 0.48*Math.min(1.08,5.15/Math.max(h+2*ph,w+2*pw));
        const next = [
          new THREE.Vector3(first.x-margin,first.y+0.06,first.z-margin),
          new THREE.Vector3(last.x+margin,first.y+0.06,first.z-margin),
          new THREE.Vector3(last.x+margin,first.y+0.06,last.z+margin),
          new THREE.Vector3(first.x-margin,first.y+0.06,last.z+margin),
        ];
        border.from = type==='window' && border.to ? border.corners.map((point)=>point.clone()) : next;
        border.to = next;
      } else border.to = null;
      const sampled = new Set(channel?.record.terms.map(({ h, w }) => h + '/' + w));
      for (let ih = -ph; ih < h+ph; ih++) {
        for (let iw = -pw; iw < w+pw; iw++) {
          const padded = ih < 0 || iw < 0 || ih >= h || iw >= w;
          inputGrid.cell(ih+ph, iw+pw, padded ? 0 : engine.inputAt(0,c,ih,iw), {
            padded, active: sampled.has(ih + '/' + iw), tint: color.dataPale,
            hot: c === record.channels[phase.channel]?.channel && ih === selectedTerm?.h && iw === selectedTerm?.w,
          });
        }
      }
      inputGrid.flush();
      channelCaptions[c].setText('X · Kanal ' + c + (groups > 1 ? ' · G' + c : ''));
      for (let f = 0; f < lanes.length; f++) {
        const weightGrid = kernels[f][c];
        const local = c - Math.floor(f / (shape[1] / groups)) * kernelShape[1];
        const admitted = local >= 0 && local < kernelShape[1];
        weightGrid.group.visible = admitted;
        if (!admitted) continue;
        weightGrid.configure(kh, kw);
        for (let u = 0; u < kh; u++) {
          for (let v = 0; v < kw; v++) {
            weightGrid.cell(u, v, engine.weightAt(f,local,u,v), {
              active: f === filter, tint: color.weightPale,
              hot: f === filter && c === record.channels[phase.channel]?.channel && u === selectedTerm?.u && v === selectedTerm?.v,
            });
          }
        }
        weightGrid.flush();
      }

      const productGrid = products[c];
      productGrid.group.visible = !!channel;
      subtotals[c].number.setText('');
      if (channel) {
        const { record: operand, local } = channel;
        const done = hasTotal || (phase.channel !== undefined && (local < phase.channel || (local === phase.channel && type === 'subtotal')));
        productGrid.configure(kh, kw);
        for (const [index, term] of operand.terms.entries()) {
          const reached = done || (local === phase.channel && type === 'multiply' && index <= phase.term);
          productGrid.cell(term.u, term.v, reached ? term.product : undefined, {
            active: reached, tint: term.product < 0 ? color.weightPale : color.dataPale,
            hot: term === selectedTerm,
          });
        }
        productGrid.flush();
        if (done) subtotals[c].number.setText(valueText(operand.subtotal));
        else if (type === 'multiply' && phase.channel === local) subtotals[c].number.setText(valueText(selectedTerm.subtotal));
      }

      const zGrid = out[c];
      zGrid.configure(hz, wz);
      zGrid.hit.userData.outputOffset = c*hz*wz;
      for (let i = 0; i < hz; i++) {
        for (let j = 0; j < wz; j++) {
          const index = (c * hz + i) * wz + j;
          const current = index === frame.windowIndex;
          zGrid.cell(i,j,outputs[index],{
            active: current || outputs[index] !== undefined, tint: color.resultPale,
            hot: current && type === 'commit',
          });
        }
      }
      zGrid.flush();
    }
    sum.number.setText(hasTotal ? valueText(record.sum) : '');
    bias.number.setText(record.hasBias ? valueText(record.bias) : '—');
    total.number.setText(hasTotal ? valueText(record.value) : '');
    if (selectedTerm) {
      const c = record.channels[phase.channel].channel;
      const to = products[c].position(selectedTerm.u, selectedTerm.v);
      path[0] = [inputs[c].position(selectedTerm.h+ph,selectedTerm.w+pw), to];
      path[1] = [kernels[filter][c].position(selectedTerm.u,selectedTerm.v), to];
      path[2] = [to, subtotals[c].pin];
    } else if (type === 'subtotal') {
      const channel = record.channels[phase.channel];
      const term = channel.terms.at(-1);
      path[2] = [products[channel.channel].position(term.u,term.v), subtotals[channel.channel].pin];
      path[3] = [subtotals[channel.channel].pin, sum.pin];
    } else if (hasTotal) {
      const byChannel = record.channels.map(({ channel }) => subtotals[channel].pin);
      path[0] = [byChannel[0], sum.pin];
      if (byChannel.length > 1) path[3] = [byChannel[1], sum.pin];
      path[2] = [sum.pin,total.pin];
      path[4] = [bias.pin,total.pin];
      if (type === 'commit') path[5] = [total.pin,out[filter].position(row,col)];
    }
    traceText.setText(windowDescription(frame));
    shapeText.setText('X ' + inputShape.join('×') + '   /   K ' + kernelShape.join('×') + '   /   Z ' + shape.join('×') +
      '   /   etkin çekirdek ' + effective.join('×') + '   /   ' + engine.parameters + ' parametre · ' + engine.macsPerSample + ' MAC');
    animate(0);
  }

  function animate(fraction) {
    const progress = Math.max(0, Math.min(1, fraction));
    const eased = progress * (2 - progress);
    for (const frame of frames) {
      if (!frame.to) {
        for (const edge of frame.edges) edge.mesh.visible = false;
        continue;
      }
      frame.corners.forEach((corner,i)=>corner.lerpVectors(frame.from[i],frame.to[i],eased));
      frame.edges.forEach((edge,i)=>edge.join(frame.corners[i],frame.corners[(i+1)%4]));
    }
    let active = -1;
    for (let i = 0; i < links.length; i++) {
      const edge = path[i];
      if (!edge) {
        links[i].mesh.visible = false;
        continue;
      }
      const [a, b] = edge;
      source.copy(a).y += 0.19;
      target.copy(b).y += 0.19;
      links[i].join(source, target, 0.36 + 0.64 * eased);
      active = i;
    }
    carrier.visible = active >= 0;
    if (carrier.visible) {
      const [a, b] = path[active];
      carrier.position.lerpVectors(a,b,eased);
      carrier.position.y += 0.19;
      carrier.rotation.y = eased * Math.PI;
    }
  }

  function detail(visible) {
    for (const grid of grids) grid.detail(visible);
    traceText.mesh.visible = visible;
    shapeText.mesh.visible = visible;
  }
  return { root, hitTargets, paint, animate, detail, dispose:()=>grids.forEach((grid)=>grid.dispose()) };
}

export function windowDescription({ record, phase }) {
  if (!record) return '';
  const [, f, row, col] = record.address;
  const address = 'Z[0,' + f + ',' + row + ',' + col + ']';
  if (phase.type === 'multiply') {
    const { channel, terms } = record.channels[phase.channel];
    const term = terms[phase.term];
    return 'C' + channel + ' · X[' + term.h + ',' + term.w + '] ' + (term.padded ? 'pad 0' : valueText(term.x)) +
      ' × K[' + term.u + ',' + term.v + '] ' +
      valueText(term.k) + ' = ' + valueText(term.product) + '   /   Σc = ' + valueText(term.subtotal);
  }
  if (phase.type === 'subtotal') {
    const { channel, subtotal } = record.channels[phase.channel];
    return 'C' + channel + ' · Σ ürün = ' + valueText(subtotal);
  }
  if (phase.type === 'bias') {
    return 'Σ kanallar ' + valueText(record.sum) + ' + bias ' + valueText(record.bias) + ' = ' + valueText(record.value);
  }
  if (phase.type === 'commit') {
    return address + ' ← ' + record.channels.map(({ subtotal }) => valueText(subtotal)).join(' + ') +
      ' + (' + valueText(record.bias) + ') = ' + valueText(record.value);
  }
  return address + ' · pencere başlangıcı (' + record.origin.join(', ') + ') · grup ' + record.group;
}
