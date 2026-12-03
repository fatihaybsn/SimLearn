import * as THREE from 'three';

export const color = Object.freeze({
  sky:0x0d0c0e, deck:0x29282b, structure:0x151417,
  paper:0x2c2b2e, tile:0x454349, stone:0x58565a, ink:0x17161a, graphite:0x151417,
  rail:0xa5a2a9, muted:0xb4b0b6, data:0xffae62, dataPale:0xf2b98f, inference:0x5fe0b6,
  weight:0xe890d8, weightPale:0xcda6cb, result:0xc5df77, resultPale:0xd9e7b3,
  negative:0xa799ef, positive:0xfa9b64,
});
export const DETAIL_TARGET = [0, 1, 0];
export const OVERVIEW_TARGET = [-12, 4, 20];

// Floor inscriptions carry semantic tint and need more luminance on graphite surfaces.
function textInk(ink){
  const rgb=new THREE.Color(ink);
  return rgb.getHSL({}).l<.19?'#'+rgb.lerp(new THREE.Color('#ede9ef'),.62).getHexString():ink;
}

export function makeDesign() {
  const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
  const panelGeometry = new THREE.PlaneGeometry(1, 1);
  const surfaces = new Map();

  function solid(hex) {
    if (!surfaces.has(hex)) surfaces.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness:.52,metalness:.12 }));
    return surfaces.get(hex);
  }

  function box(parent, position, scale, hex) {
    const box = new THREE.Mesh(boxGeometry, solid(hex));
    box.position.set(...position);
    box.scale.set(...scale);
    parent.add(box);
    return box;
  }

  function inscription(parent, position, width, height, {
    text = '', ink = '#efedf0', font = '600 45px Arial', align = 'center',
  } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1536, Math.ceil(128 * width / height));
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(panelGeometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(width, height, 1);
    mesh.position.set(...position);
    mesh.renderOrder = 4;
    parent.add(mesh);
    let previous;
    function setText(message, nextInk = ink) {
      const signature = message + '\n' + nextInk;
      if (signature === previous) return;
      previous = signature;
      mesh.visible = message !== '';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.font = font;
      ctx.fillStyle = position[1]<.2?textInk(nextInk):nextInk;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillText(message, align === 'left' ? 5 : canvas.width / 2, canvas.height / 2 + 1, canvas.width - 10);
      map.needsUpdate = true;
    }
    setText(text);
    return { mesh, setText };
  }

  function beam(parent, hex, width = 0.029) {
    const link = box(parent, [0, 0, 0], [0, 0, 0], hex);
    const up = new THREE.Vector3(0, 1, 0);
    const vector = new THREE.Vector3();
    return {
      mesh: link,
      join(from, to, progress = 1) {
        vector.subVectors(to, from);
        const length = vector.length();
        link.visible = length > 0.0001 && progress > 0;
        if (!link.visible) return;
        link.scale.set(width, length * progress, width);
        link.position.copy(from).addScaledVector(vector, progress / 2);
        link.quaternion.setFromUnitVectors(up, vector.normalize());
      },
    };
  }

  function segmented(parent, points, hex, dashed = false) {
    const positions = points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const geometry = new THREE.BufferGeometry().setFromPoints(positions);
    const options = { color: hex, transparent: dashed, opacity: dashed ? 0.62 : 1 };
    const material = dashed
      ? new THREE.LineDashedMaterial({ ...options, dashSize: 0.40, gapSize: 0.28 })
      : new THREE.LineBasicMaterial(options);
    const line = new THREE.Line(geometry, material);
    if (dashed) line.computeLineDistances();
    parent.add(line);
    return line;
  }

  return { box, solid, inscription, beam, segmented, boxGeometry, panelGeometry };
}

export const valueText = (value) => {
  if (value === undefined) return '·';
  if (value === null) return 'Tanımsız';
  if (Object.is(value, -0) || value === 0) return '0';
  return String(Number(value.toPrecision(5))).replace('-', '−');
};

export const testOrigin=Object.freeze({protocol_fixture:'Temsili replay',analytic:'CPU analitik QA',live:'Yerel test'});
