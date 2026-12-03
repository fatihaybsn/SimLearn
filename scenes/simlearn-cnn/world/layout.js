import * as THREE from 'three';
import { stationCenters, flowCorridors } from './station-layout.js';
import { color } from './design.js';

export function buildLayout(scene, d) {
  scene.background = new THREE.Color(color.paper);
  scene.fog = new THREE.Fog(color.paper, 190, 460);
  const fill = new THREE.HemisphereLight(0xfff7ea, 0xbca696, 1.70);
  const sun = new THREE.DirectionalLight(0xffe9d4, 1.62);
  sun.position.set(-25, 55, 22);
  const edge = new THREE.DirectionalLight(0xf2eaff, 0.48);
  edge.position.set(20, 12, -20);
  scene.add(fill, sun, edge);
  d.box(scene, [3, -1.08, -1], [205, 0.35, 131], color.paper);

  const plan = new THREE.Group();
  plan.name = 'Sistem yerleşimi';
  scene.add(plan);
  const floorLines = [];
  for (let x = -96; x <= 102; x += 4) floorLines.push(x, -0.88, -64, x, -0.88, 64);
  for (let z = -64; z <= 64; z += 4) floorLines.push(-96, -0.88, z, 102, -0.88, z);
  const marks = new THREE.BufferGeometry();
  marks.setAttribute('position', new THREE.Float32BufferAttribute(floorLines, 3));
  plan.add(new THREE.LineSegments(marks, new THREE.LineBasicMaterial({ color: 0xd7ccbd })));


  for (const [index,row] of flowCorridors.entries()) {
    const shade=[color.data,color.weight,color.result,color.rail][index];
    d.box(plan,[-47,-.84,row.z],[93,.035,.19],shade);

  }
  for(const [from,to,kind] of [
    ['intake','split','data'],['split','training','data'],['training','rgb','data'],['rgb','backbone','data'],
    ['backbone','loss','data'],['convolution','bn','data'],['bn','neuron','data'],['neuron','pooling','data'],
    ['loss','backward','weight'],['backward','optimizer','weight'],['validation','checkpoint','result'],
    ['checkpoint','inference','result'],['inference','metrics','result'],['metrics','errors','result'],
  ]){
    const [x,z]=stationCenters[from], [a,b]=stationCenters[to];
    d.segmented(plan,[[x,-.73,z],[a,-.73,b]],color[kind],true);
  }

  d.segmented(plan,[[91,-.63,3],[101,-.63,3],[101,-.63,-9],[-74,-.63,-9],[-74,-.63,3]],color.weight,true);
  d.segmented(plan,[[39,-.63,37],[39,-.63,20],[65,-.63,20],[65,-.63,3]],color.weight,true);
  d.segmented(plan,[[15,-.63,-27],[15,-.63,-37],[73,-.63,-37],[73,-.63,-27]],color.result,true);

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
  d.inscription(stage, [-18.6,-0.34,9.75], 8.1, 0.75, { text: 'L018 · batch.X', font: '700 80px Arial' });
  d.inscription(stage, [18.7,-0.34,9.75], 8.35, 0.75, { text: 'L029 · fwd.conv → O08', font: '700 80px Arial' });

  return { stage, plan };
}
