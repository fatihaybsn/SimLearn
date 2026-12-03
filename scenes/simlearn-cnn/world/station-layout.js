// Flow corridors use the renderer's world units. Y offsets remain local to each model.
export const stationCenters=Object.freeze({
  intake:[-81,37],split:[-51,37],training:[-22,37],rgb:[7,37],backbone:[39,37],loss:[73,37],
  convolution:[-73,3],bn:[-32,3],neuron:[-1,3],pooling:[31,3],backward:[65,3],optimizer:[91,3],
  validation:[-69,-27],checkpoint:[-41,-27],inference:[-13,-27],metrics:[15,-27],errors:[44,-27],calibration:[73,-27],
  imbalance:[-45,-52],live:[-10,-52],transfer:[25,-52],
});
export const flowCorridors=Object.freeze([
  {name:'VERİ HAZIRLIĞI VE İLERİ GEÇİŞ',z:57,modes:['intake','split','training','rgb','backbone','loss']},
  {name:'KATMAN İNCELEMESİ VE EĞİTİM GERİ DÖNÜŞÜ',z:19,modes:['convolution','bn','neuron','pooling','backward','optimizer']},
  {name:'VAL SEÇİMİ, KİLİTLİ TEST VE RAPORLAR',z:-12,modes:['validation','checkpoint','inference','metrics','errors','calibration']},
  {name:'YAN DALLAR VE CANLI MODLAR',z:-40,modes:['imbalance','live','transfer']},
]);
