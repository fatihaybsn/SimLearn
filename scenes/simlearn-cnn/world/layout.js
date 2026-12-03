import * as THREE from 'three';
import { color } from './design.js';

const planned = [
  ['Karar ve kayıp', 34, -12, 10, 8],
  ['Geri yayılım', 12, 18, 16, 9], ['Doğrulama', 38, -25, 14, 10],
  ['Transfer', -8, -23, 14, 10], ['Kilitli test', 47, -11, 12, 11],
  ['Hata inceleme', 56, 9, 13, 10],
];

export function buildLayout(scene, d) {
  scene.background = new THREE.Color(color.paper);
  scene.fog = new THREE.Fog(color.paper, 126, 258);
  const fill = new THREE.HemisphereLight(0xfff7ea, 0xbca696, 1.70);
  const sun = new THREE.DirectionalLight(0xffe9d4, 1.62);
  sun.position.set(-25, 55, 22);
  const edge = new THREE.DirectionalLight(0xf2eaff, 0.48);
  edge.position.set(20, 12, -20);
  scene.add(fill, sun, edge);
  d.box(scene, [0, -1.08, -3], [145, 0.35, 79], color.paper);

  const plan = new THREE.Group();
  plan.name = 'Sistem yerleşimi';
  scene.add(plan);
  const floorLines = [];
  for (let x = -66; x <= 70; x += 4) floorLines.push(x, -0.88, -39, x, -0.88, 33);
  for (let z = -39; z <= 33; z += 4) floorLines.push(-66, -0.88, z, 70, -0.88, z);
  const marks = new THREE.BufferGeometry();
  marks.setAttribute('position', new THREE.Float32BufferAttribute(floorLines, 3));
  plan.add(new THREE.LineSegments(marks, new THREE.LineBasicMaterial({ color: 0xd7ccbd })));

  for (const [name, x, z, width, depth] of planned) {
    d.box(plan, [x, -0.78, z], [width, 0.12, depth], color.stone);
    const [a, b] = [width / 2, depth / 2];
    d.segmented(plan, [[x-a,-0.71,z-b],[x+a,-0.71,z-b],[x+a,-0.71,z+b],[x-a,-0.71,z+b],[x-a,-0.71,z-b]], color.rail, true);
    d.inscription(plan, [x, -0.69, z - 0.7], width, 2.25, { text: name, font: '700 73px Arial' });
    d.inscription(plan, [x, -0.69, z + 1.2], width, 1.6, { text: 'PLANLANAN', ink: '#65584c', font: '700 53px Arial' });
  }

  d.segmented(plan,[[-39.8,-0.11,13.6],[-38.9,-0.24,13.6],[-38.6,-0.28,14.7]],color.result,true);

  const stage = new THREE.Group();
  stage.name = 'CNN / O09';
  scene.add(stage);
  d.box(stage, [0.1,-0.65,0], [48,0.22,22.8], color.graphite);
  d.box(stage, [0.1,-0.50,0], [47.65,0.1,22.45], color.stone);
  d.box(stage, [0.1,-0.42,0], [46.8,0.07,21.6], color.paper);
  d.box(stage, [-22.7,-0.35,-9.15], [0.12,0.03,2.1], color.data);
  d.inscription(stage, [-12.9,-0.35,-9.57], 18, 1.7, {
    text: 'CNN / Konvolüsyon', font: '700 97px Arial', align: 'left',
  });
  d.inscription(stage, [-12.9,-0.35,-8.41], 18, 0.84, {
    text: 'S04 · ANALİTİK ÖRNEK  /  O09', ink: '#70482f', font: '700 69px Arial', align: 'left',
  });
  d.segmented(stage, [[-22.6,-0.34,-7.5],[22.6,-0.34,-7.5]], color.rail);
  d.segmented(stage, [[-22.6,-0.34,7.4],[22.6,-0.34,7.4]], color.rail);

  const left = [-23.3,-0.22,0];
  const right = [23.5,-0.22,0];
  d.box(stage, left, [0.55,0.22,0.55], color.data);
  d.box(stage, right, [0.55,0.22,0.55], color.result);
  d.segmented(plan, [[-24,-0.23,0],left], color.data, true);
  d.segmented(plan, [right,[25.4,-0.23,0]], color.result, true);
  d.box(plan,[25.4,-0.25,0],[0.18,0.20,0.70],color.result);
  d.inscription(plan,[26.4,-0.75,1.4],4.2,0.85,{ text:'O08 · Aktivasyon', ink:'#505834', font:'700 66px Arial' });
  d.inscription(stage, [-18.6,-0.34,9.75], 8.1, 0.75, { text: 'L018 · batch.X', font: '700 80px Arial' });
  d.inscription(stage, [18.7,-0.34,9.75], 8.35, 0.75, { text: 'L029 · fwd.conv → O08', font: '700 80px Arial' });

  return { stage, plan };
}
