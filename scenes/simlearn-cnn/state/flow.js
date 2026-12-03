// Route edges name the actual consumer contract, including the branch chosen on entry.
const route = (name, steps) => Object.freeze({name, steps:Object.freeze(steps.map(step=>Object.freeze(step)))});
export const flows = Object.freeze({
  image:route('S02 · Pikselden karara',[
    {mode:'rgb',name:'Piksel → NCHW',takes:'S02 analitik kaynak karesi',makes:'Kırpma/artırma → yeniden boyutlandırma → normalizasyon → NCHW'},
    {mode:'backbone',name:'CNN blokları → logit',link:'L017',takes:'O27 · NCHW tensörü',makes:'Konvolüsyon → BatchNorm → ReLU → pooling → GAP → üç logit'},
    {mode:'loss',name:'Sınıf kararı',link:'L038',takes:'O07 · aynı örneğin logitleri',makes:'Logitleri olasılığa dönüştürür ve en yüksek skoru seçer',output:'O14 · Üç sınıf olasılığı ve etiketsiz sınıf kararı'},
  ]),
  data:route('S01 · Kaynaktan batch planına',[
    {mode:'intake',name:'Köken ve kalite',takes:'Manifest ve çekim kayıtları',makes:'Kabul edilen örnekler ve yakın kopya bağları'},
    {mode:'split',name:'Gruplu bölme',link:'L004',takes:'O03 · kabul manifesti ve kopya bağları',makes:'Fiziksel grupları ayırır → train, val ve test'},
    {mode:'training',name:'Train batch planı',link:'L007',takes:'O04 · train üyeleri ve split sürümü',makes:'Seed ile sıra, mini-batch ve biriktirme penceresi'},
    {mode:'rgb',name:'Yerel kare → NCHW',link:'L016',takes:'O15 · aynı train planı ve yerel kareler',makes:'Train istatistiğiyle işleme → NCHW',requiresFiles:true},
    {mode:'backbone',name:'CNN blokları → logit',link:'L017',takes:'O27 · NCHW ve örnek kimlikleri',makes:'Üç CNN bloğu → GAP → logit'},
    {mode:'loss',name:'Etiketli kayıp',link:'L038',takes:'O07 · logit ve yetkili hedef',makes:'Çapraz entropi ve logit gradyanı'},
    {mode:'backward',name:'Geri yayılım',link:'L039',takes:'O14 · logit gradyanı ve ileri geçiş kaydı',makes:'Aynı ağırlık sürümünde katman gradyanları'},
  ]),
  train:route('S07 · Bir ağırlık güncellemesi',[
    {mode:'convolution',name:'Girdi → özellik haritası',takes:'S07 · Kaynaktaki S04 girdi, filtre ve bias işaretçileri',makes:'Çapraz korelasyon → iki özellik haritası',variant:'microConv'},
    {mode:'neuron',name:'Özellik haritası → ReLU',link:'L029',takes:'O09 · aynı mikro konvolüsyon çıkışı',makes:'ReLU → kanal ve gradyan maskesi',variant:'microActivation'},
    {mode:'pooling',name:'Aktivasyon → GAP',link:'L031',takes:'O08 · aynı mikro aktivasyon tensörü',makes:'Aynı iki kanalı uzamsal ortalamaya indirger',variant:'microPool'},
    {mode:'neuron',name:'GAP → sınıf logitleri',link:'L033',takes:'O10 · iki elemanlı GAP vektörü',makes:'Dense ve bias → üç logit'},
    {mode:'loss',name:'Logit → kayıp',link:'L038',takes:'O07 · logit ve sınıf etiketi',makes:'Çapraz entropi ve logit gradyanı'},
    {mode:'backward',name:'Kayıp → gradyan',link:'L039',takes:'O14 · logit gradyanı ve ileri geçiş kaydı',makes:'Dense → GAP → ReLU → konvolüsyon gradyanları'},
    {mode:'optimizer',name:'Güncelleme → yeni ileri geçiş',link:'L043',takes:'O16 · S07 gradyanları',makes:'Yeni ağırlıkla aynı girdide ileri geçişi tekrarlar',output:'L045 · Yeni ağırlık sürümü, logitler ve güncelleme sonrası kayıp'},
  ]),
  test:route('S10 · Val seçiminden hata kaydına',[
    {mode:'validation',name:'Val ve en iyi epoch',takes:'S10 · temsili epoch kaydı',makes:'Val ölçümünden epoch ve ağırlık sürümü seçer'},
    {mode:'inference',name:'Dondurulmuş test',link:'L058',takes:'O19 · seçilen checkpoint',makes:'O26 protokolü dondurur → O22 kilitli satırları açar',gate:true},
    {mode:'metrics',name:'Test satırları → matris',link:'L064',takes:'O22 · aynı dondurulmuş test raporu',makes:'Confusion matrisi, sınıf toplamları ve skorlar'},
    {mode:'errors',name:'Matris hücresi → örnek',link:'L067',takes:'O23 · matris hücresi ve test parmak izi',makes:'Aynı rapordan örnek kimlikleri ve grup desteği'},
  ]),
});

export const stationFlow = Object.freeze({
  intake:['O02 · Kaynak kare ve metadata','O03 · Kalite ve etiket','L004/L005 · Kabul manifesti → Gruplu bölme'],
  split:['L004/L005 · Kabul ve kopya bağları','O04 · Fiziksel grup ayrımı','L007/L009 · Train planı ve yetkili kare erişimi'],
  rgb:['L009/L010 · Yetkili kare ve train sırası · S02 probu da var','O31 → O06 → O05 → O27 · Kare → NCHW','L017 · Tensör → CNN'],
  backbone:['L017 · NCHW ve O13 ağırlıkları','O12/O28 · Conv → BN → ReLU → Pool → GAP → O07','L038 · Logit → Karar ve kayıp'],
  convolution:['O09 · S04 pencere probu · ana blokta L018/L026','O09 · Kanal toplamı ve bias','L027 · Ana blokta BN · L029 mikro örnekte ReLU'],
  bn:['L027 · Konvolüsyon veya S05 sayıları','O11 · Norm, affine ve running izleri','L028 · Normalize özellik haritası → ReLU'],
  neuron:['L028/L029 · Özellik haritası · L033 GAP','O08/O07/O13 · Aktivasyon, Dense veya ağırlık','L031 · Havuzlama · L038 · Karar ve kayıp'],
  pooling:['L031 · Aktivasyon haritası','O10 · Yerel indirgeme veya GAP','L032/L033 · Son harita veya başlık vektörü'],
  loss:['L038 · Logit · L037 yetkili etiket','O14 · Softmax, CE ve dlogit','L039 · Etiketli train gradyanı → Geri yayılım'],
  backward:['L039/L040 · dlogit ve aynı ileri geçiş kaydı','O16 · Türev, dağıtma ve birikim','L043 · Ağırlık gradyanı → Optimizer'],
  optimizer:['L043/L055 · Gradyan ve val ölçümü','O17 · Öğrenme oranı, anlar ve commit','L045/L046 · Yeni ağırlık → ileri geçiş veya train commit'],
  training:['L007/L057 · Train grupları ve isteğe bağlı sampler','O15/O18/O29 · Batch, dropout ve güncelleme','L016 · RGB batch · L051 · Epoch özeti → Val'],
  validation:['L051 · Epoch özeti veya S10 temsili kayıt','O30/O19 · Val ve en iyi epoch','L058 · Seçim → O26 test protokolü · L053 · Kalibrasyon'],
  checkpoint:['L058 · Model seçimi · S14 bağımsız resume','O26 · Kaydetme, sürdürme ve protokol kilidi','L060 · Eğitim planı · L061–L063 · Test kapısı'],
  inference:['L058/L061–L063 · Seçim ve donmuş protokol','O26/O22 · Parmak izi, karar ve kilitli test','L064–L066 · Aynı test satırları → Raporlar'],
  calibration:['L053 · Val satırları · L066 kilitli test raporu','O25 · Val ayarı veya test reliability incelemesi','L059 · Val politikası → Protokol'],
  metrics:['L064 · Kilitli test satırları · S13 probu','O23 · Matris, sınıf ölçüleri ve skor','L067 · Matris hücresi → Hata analizi'],
  errors:['L065/L067 · Test satırları ve hücre kimliği','O24 · Örnek kimlikleri, dilim ve grup desteği','Yeni veri toplama taslağı · ayrı protokol'],
  imbalance:['L006 · Train sınıf desteği veya S12 probu','O21 · CE ağırlıkları veya örnekleme','L056/L057 · Kayıp veya batch planı'],
  live:['O04 · Yetkili yerel split veya CPU QA','O29/O30/O22 · Train, val ve kilitli test','L064–L066 · Raporlar · Saha verisi koşullu'],
  transfer:['O20 · Resmî ağırlık ve yerel split','L021/L022 · Transfer reçetesi ve iki eğitim fazı','O29 · Canlı CPU alanı · Saha kıyası bağımsız'],
});

export function flowIdentity(port,index=0){
  if(!port)return null;
  const sample=port.batch?.sample_refs?.[index]??port.sample_refs?.[index]??port.rows?.[index];
  return Object.freeze({
    sample:sample?.sample_id??port.sample_id??port.selectedSample??port.loss_port?.sample_id??null,
    revision:port.tensor_revision??port.snapshot_id??port.split?.split_version??null,
    weights:port.weight_version??port.weightsVersion??port.best?.snapshot?.version??null,
    fingerprint:port.fingerprint??null,
  });
}
