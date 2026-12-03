// Station dimensions describe the footprint of the model before it is enlarged.
export const stationScale=1.14;
const stations={
  intake:[-110,54,13.5,13],split:[-72,54,11,11],training:[-38,54,10,5],rgb:[-4,54,8,11],
  backbone:[46,54,13,8],loss:[89,54,9,6],
  convolution:[-109,6,24,12],bn:[-58,6,11.5,7],neuron:[-23,6,12.5,9],
  pooling:[15,6,13.5,8],backward:[54,6,10,5.5],optimizer:[91,6,9.5,6.5],
  validation:[-109,-36,10,6],checkpoint:[-72,-36,10,5],inference:[-34,-36,11,6],
  metrics:[5,-36,10.5,6.5],errors:[44,-36,11,5.5],calibration:[84,-36,11,5],
  imbalance:[-65,-72,10.5,5.5],live:[-25,-72,11,6],transfer:[17,-72,11.5,6],
};

export const flowCorridors=Object.freeze([
  {name:'01 · VERİ HAZIRLAMA',tone:'data',height:0,z:76,modes:['intake','split','training','rgb']},
  {name:'02 · İLERİ GEÇİŞ',tone:'inference',height:3,z:74,modes:['backbone','loss']},
  {name:'03 · KATMANLAR VE EĞİTİM',tone:'weight',height:1,z:25,modes:['convolution','bn','neuron','pooling','backward','optimizer']},
  {name:'04 · DOĞRULAMA VE TEST',tone:'result',height:4,z:-20,modes:['validation','checkpoint','inference','metrics','errors','calibration']},
  {name:'YAN DALLAR VE CANLI MODLAR',tone:'rail',height:1.6,z:-57,modes:['imbalance','live','transfer']},
]);

export const stationCenters=Object.freeze(Object.fromEntries(Object.entries(stations).map(([mode,[x,z]])=>[mode,[x,z]])));
export const stationCorridors=Object.freeze(Object.fromEntries(flowCorridors.flatMap(corridor=>
  corridor.modes.map(mode=>[mode,corridor]))));
export const stationFootprints=Object.freeze(Object.fromEntries(Object.entries(stations).map(([mode,[,,w,d]])=>
  [mode,[w*stationScale,d*stationScale]])));

export const campusRoutes=Object.freeze([
  {id:'L004',from:'intake',to:'split',tone:'data'},
  {id:'L007',from:'split',to:'training',tone:'data'},
  {id:'L016',from:'training',to:'rgb',tone:'data'},
  {id:'L017',from:'rgb',to:'backbone',tone:'inference'},
  {id:'L038',from:'backbone',to:'loss',tone:'inference'},
  {id:'L027',from:'convolution',to:'bn',tone:'inference'},
  {id:'L028',from:'bn',to:'neuron',tone:'inference'},
  {id:'L031',from:'neuron',to:'pooling',tone:'inference'},
  {id:'L039',from:'loss',to:'backward',tone:'weight',via:[[89,28],[54,28]],conditional:true},
  {id:'L043',from:'backward',to:'optimizer',tone:'weight'},
  {id:'L045',from:'optimizer',to:'convolution',tone:'weight',via:[[93,-13],[-109,-13]],conditional:true},
  {id:'L058',from:'validation',to:'checkpoint',tone:'result'},
  {id:'L061',from:'checkpoint',to:'inference',tone:'result',conditional:true},
  {id:'L064',from:'inference',to:'metrics',tone:'result'},
  {id:'L067',from:'metrics',to:'errors',tone:'result'},
  {id:'L066',from:'inference',to:'calibration',tone:'result',via:[[-34,-49],[84,-49]],conditional:true},
]);

function dock(mode,toward){
  const [x,z]=stationCenters[mode];
  const [width,depth]=stationFootprints[mode];
  const dx=toward[0]-x,dz=toward[1]-z;
  const scale=1/Math.max(Math.abs(dx)/(width+.8),Math.abs(dz)/(depth+.8));
  return [x+dx*scale,stationCorridors[mode].height-.20,z+dz*scale];
}

export function routePoints({from,to,via=[]}){
  const start=dock(from,via[0]??stationCenters[to]);
  const end=dock(to,via.at(-1)??stationCenters[from]);
  const bends=via.map(([x,z],index)=>[x,start[1]+(end[1]-start[1])*(index+1)/(via.length+1),z]);
  return [start,...bends,end];
}
