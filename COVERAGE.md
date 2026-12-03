# SimLearn · Araştırma kapsamı ve doğrulama matrisi

Kaynak [araştırma arşivi](CNN_Teknik_Arastirma_ve_SimStep.zip). Referans biçimi ZIP içindeki dosya ve anchor'ı ifade eder. Terim ve amaçlar [PLAN.md](PLAN.md) aşamaları ile birlikte okunur. Nihai denetim ZIP içindeki beş kaynağı normal giriş, motor, durum ve 3B karşılıklarla birlikte izler. Canlı saha kabulünün durumu [PROGRESS.md](PROGRESS.md#devam-noktası) içinde.

## Zorunlu kavram ve mekanizmalar (A)

Her satır bir kavramı, ilişkili mekanizmayı, derinliği, kaynak referansını, senaryo ve işlem izini birlikte verir. Senaryoların kendi listelerine eklenen bağlamsal referanslar aşağıdaki senaryo tablosunda korunur. Aşağıdaki sayısal sonuçlar kaynak referanslarıyla kıyaslandı. Satırlardaki motor testleri, aşama ayrıntılarındaki durum kanıtı ve 3B inceleme ile birlikte okunur.

| Kavram ve kaynak | Mekanizma ve derinlik | Orijinal ilişkiler | Motor, durum ve aşama | Üç boyutlu karşılık | Doğrulama ve sonuç |
|---|---|---|---|---|---|
| **C01** Görev sözleşmesi · technical.md#data · technical.md#r01, technical.md#r11 | **M01** · 2 | S01 · O01, O03 · V01, V06 | G02 · [motor](scenes/simlearn-cnn/engine/curation.js) · [durum](scenes/simlearn-cnn/state/intake-run.js) | Kare yüzeyi, hedef sayısı, sınıf ve one-hot bağlantısı | RAW-001 review, sınıf sırası sabit, review/etiket sınırı. [Node testi](tests/g02.test.mjs) geçti. |
| **C02** Veri toplama ve köken · technical.md#data · technical.md#r04, technical.md#r05 | **M02** · 2 | S01 · O02, O31 · V01, V06 | G02/G04 · [motor](scenes/simlearn-cnn/engine/curation.js) · [durum](scenes/simlearn-cnn/state/intake-run.js) | Fiziksel grup kolonları, kamera/ışık oturumları ve kaynak kenarı | Zorunlu kaynak alanı, içerik hash ve saat, eksik kaynak, S01 kota kimlikleri. [Node testi](tests/g02.test.mjs) geçti. S01 kaynak adresleri temsili. Saha kareleri AÇ01. |
| **C03** Etiketleme ve veri kalitesi · technical.md#data · technical.md#r04, technical.md#r05 | **M03** · 2 | S01 · O03 · V01, V06 | G02 · [motor](scenes/simlearn-cnn/engine/curation.js) · [durum](scenes/simlearn-cnn/state/intake-run.js) | Kare→etiketçi oyları→hakem, reason ve duplicate köprüsü | RAW-002 reject, RAW-003 sınıf 2, kanonik tam kopya ve review blokajı. [Node testi](tests/g02.test.mjs) geçti. |
| **C04** Bölme ve sızıntı · technical.md#data · technical.md#r06, technical.md#r07 | **M04** · 3 | S01, S09 · O04 · V01, V06 | G03 · [motor](scenes/simlearn-cnn/engine/group-split.js) · [durum](scenes/simlearn-cnn/state/split-run.js) | Bileşen üst köprüsü, train/val/test koridorları ve destek | P07/P12 sızıntı, 70/20/10 ve sınıf kotaları, train fit kesişim sıfır, holdout/CV. [Node testi](tests/g03.test.mjs) geçti. |
| **C05** Görüntü ve tensör reçetesi · technical.md#input · technical.md#r07, technical.md#r08, technical.md#r21 | **M05** · 3 | S02, S09, S11 · O05, O27, O31 · V01, V06 | G04 · [motor](scenes/simlearn-cnn/engine/rgb.js) · [durum](scenes/simlearn-cnn/state/rgb-run.js) | RGB eksenleri, resize/pad, operand sütunları ve NCHW istifi | 160×100→64×40→64², S02 piksel, half-up, EXIF, std floor, val/test fit guard. [Node testi](tests/g04.test.mjs) geçti. |
| **C06** Veri artırma · technical.md#input · technical.md#r08, technical.md#r28 | **M06** · 2 | S02, S09, S11 · O06 · V01, V06 | G04 · [motor](scenes/simlearn-cnn/engine/rgb.js) · [durum](scenes/simlearn-cnn/state/rgb-run.js) | Flip adresi, parlaklık doygunluğu, eval yolu ve crop sınırı | 24→135 ve [141,70,255], parent+seed, eval RNG aynı ve crop guard. [Node testi](tests/g04.test.mjs) geçti. |
| **C07** Nöron ve dense · technical.md#neuron · technical.md#r09 | **M07** · 3 | S03, S07, S09, S11 · O07 · V02, V06 | G05 · [motor](scenes/simlearn-cnn/engine/neuron.js) · [durum](scenes/simlearn-cnn/state/neuron-run.js) | 3B katkı sütunları, ağırlık uçları ve bias birleşimi | S03 ürünler ve 1.2, S07 logitler, W shape guard. [Node testi](tests/g05.test.mjs) geçti. |
| **C08** Aktivasyon · technical.md#neuron · technical.md#r09 | **M08** · 3 | S03, S04, S07, S09, S11 · O08, O28 · V02, V06 | G05 · [motor](scenes/simlearn-cnn/engine/neuron.js) · [durum](scenes/simlearn-cnn/state/neuron-run.js) | f ve f′ eğrisi, dört işlev ve seçilen hücrede gradyan kapısı | S03 tablolar/sıfır eğimleri, S04/S07 maskesi ve S09 BN girişi. [Node testi](tests/g05.test.mjs) geçti. |
| **C09** Konvolüsyon · technical.md#conv · technical.md#r12, technical.md#r13, technical.md#r20 | **M09** · 3 | S04, S06, S07, S09, S11 · O09, O12, O28 · V02, V06 | G01/G08 · [motor](scenes/simlearn-cnn/engine/correlation.js) · [durum](scenes/simlearn-cnn/state/window-run.js) | K, kaynak pencere, kanal ürün/toplam/bias ve çıktı hücresi | S04 dört tam harita, −1.5 pencere, grouped/1×1 ve invalid shape. [Node testi](tests/g01.test.mjs) geçti. |
| **C10** Pooling ve alıcı alan · technical.md#conv · technical.md#r13, technical.md#r14 | **M10** · 3 | S04, S06, S07, S09, S11 · O10, O12, O28 · V02, V06 | G06 · [motor](scenes/simlearn-cnn/engine/pooling.js) · [durum](scenes/simlearn-cnn/state/pooling-run.js) | Kazanan/ortalama hücreleri, GAP, scatter-add, katman ve giriş izi | Max [3.5,1.5], GAP [2.125,.75], tie indeksi, RF 22 ve jump 8. [Node testi](tests/g06.test.mjs) geçti. |
| **C11** BatchNorm · technical.md#bn · technical.md#r15, technical.md#r16 | **M11** · 3 | S05, S06, S09, S11 · O11, O12, O28 · V02, V06 | G07/G12 · [motor](scenes/simlearn-cnn/engine/batchnorm.js) · [durum](scenes/simlearn-cnn/state/bn-run.js) | N×H×W kanal hacmi, train ve running çifti, affine | S05 tüm değerler, train n>1, eval digest ve BN backward. [Node testi](tests/g07.test.mjs) geçti. |
| **C12** CNN mimarisi · technical.md#architecture · technical.md#r01, technical.md#r12, technical.md#r19, technical.md#r20 | **M12** · 2 | S04, S06, S09, S11 · O12, O28 · V02, V06 | G08 · [motor](scenes/simlearn-cnn/engine/backbone.js) · [durum](scenes/simlearn-cnn/state/backbone-run.js) | Üç blok, residual kestirme, depthwise/pointwise maliyet ve shape | 23.891 parametre, 11.206.848 MAC, 18.432/2.336, residual [1.3,−1.5]. [Node testi](tests/g08.test.mjs) geçti. |
| **C13** Ağırlık başlatma · technical.md#neuron · technical.md#r09, technical.md#r10 | **M13** · 2 | S03, S06, S09, S11 · O13, O20 · V02, V06 | G05/G08 · [motor](scenes/simlearn-cnn/engine/neuron.js) · [durum](scenes/simlearn-cnn/state/neuron-run.js) | Fan/ölçek ve theta dağılımı, eşdeğer nöron tepkileri | Fan 27, σ=.272166, seed ve simetri, aynı parametre sürümünde restore. [Node testi](tests/g05.test.mjs) geçti. |
| **C14** Logit, softmax ve loss · technical.md#loss · technical.md#r11 | **M14** · 3 | S07, S09, S11, S12 · O14 · V03, V06 | G09/G13 · [motor](scenes/simlearn-cnn/engine/cross-entropy.js) · [durum](scenes/simlearn-cnn/state/loss-run.js) | Logit/olasılık/hedef bağlantısı, CE pay-payda, dlogit | S07 1.613432646, S12 .942857, stable büyük logit ve tie. [Node testi](tests/g09.test.mjs) geçti. |
| **C15** Mini-batch ve eğitim döngüsü · technical.md#training · technical.md#r16, technical.md#r17, technical.md#r26 | **M15** · 3 | S07, S09, S11, S12, S14 · O15, O27, O29, O31 · V03, V06 | G12/G20 · [motor](scenes/simlearn-cnn/engine/training.js) · [durum](scenes/simlearn-cnn/state/training-run.js) | Örnek sırası, NCHW, batch, micro ve commit kuyruk izi | 700/32→22 adım/28 son batch, .74, weighted accumulation ve retry. [Node testi](tests/g12.test.mjs) geçti. S09 saha girdisi AÇ01. |
| **C16** Geri yayılım · technical.md#backprop · technical.md#r11, technical.md#r16 | **M16** · 3 | S07, S09, S11 · O16 · V03, V06 | G10 · [motor](scenes/simlearn-cnn/engine/backward.js) · [durum](scenes/simlearn-cnn/state/backward-run.js) | Ters ok, katkı birleşimi, ReLU kesisi ve scatter-add | S07 tüm türevler 1e−9, sonlu fark, freeze ve sürüm guard. [Node testi](tests/g10.test.mjs) geçti. |
| **C17** Optimizer ve learning rate · technical.md#backprop · technical.md#r17, technical.md#r18 | **M17** · 3 | S07, S08, S09, S11, S14 · O17, O29 · V03, V06 | G11/G12 · [motor](scenes/simlearn-cnn/engine/optimizer.js) · [durum](scenes/simlearn-cnn/state/optimizer-run.js) | g, anlar, bias düzeltme, decay, LR ve delta hattı | S08 dört yöntem/üç LR, S07 K ve W değişimi ve loss 1.041775708, duplicate commit. [Node testi](tests/g11.test.mjs) geçti. |
| **C18** Düzenlileştirme · technical.md#training · technical.md#r08, technical.md#r11, technical.md#r17, technical.md#r27 | **M18** · 2 | S09, S11 · O18 · V03, V06 | G12 · [motor](scenes/simlearn-cnn/engine/training.js) · [durum](scenes/simlearn-cnn/state/training-run.js) | GAP-dropout maskesi, soft target ve train/val eğrisi | [4,0,2]→eval [2,−4,1], smoothing .033333/.933333/.033333, eval RNG ve no-grad. [Node testi](tests/g12.test.mjs) geçti. |
| **C19** Doğrulama ve model seçimi · technical.md#training · technical.md#r06, technical.md#r16, technical.md#r17, technical.md#r25 | **M19** · 2 | S09, S10, S11, S14 · O19, O26, O30 · V04, V06 | G15 · [motor](scenes/simlearn-cnn/engine/validation.js) · [durum](scenes/simlearn-cnn/state/validation-run.js) | Epoch dondurma, val sayacı, baseline ve snapshot | S10 epoch 3, stop 5, sayaç 2, min_delta tie ve salt okunur val. [Node testi](tests/g15.test.mjs) geçti. |
| **C20** Transfer öğrenme · technical.md#transfer · technical.md#r19, technical.md#r21 | **M20** · 2 | S11 · O20 · V04, V06 | G21/G23 · [motor](backend/transfer.py) · [durum](scenes/simlearn-cnn/state/transfer-run.js) | Alternatif backbone, iki LR, freeze maskesi ve reçete hacmi | 1.539 başlık parametresi, BN değişimi sıfır, faz geçişi, resmi ağırlık paritesi koşullu. [Node testi](tests/g21.test.mjs) geçti. Resmi ağırlıkla QA geçti. Hedef saha kıyası AÇ01. |
| **C21** Sınıf dengesizliği · technical.md#imbalance · technical.md#r11, technical.md#r23, technical.md#r24 | **M21** · 3 | S09, S12 · O04, O14, O21 · V03, V06 | G13 · [motor](scenes/simlearn-cnn/engine/imbalance.js) · [durum](scenes/simlearn-cnn/state/imbalance-run.js) | Doğal dağılım, loss payı, tekrar ve focal eğrisi | S12 [2/3,10/9,5/3], .942857, [2/7,5/7], 233.333 beklenti ve seed. [Node testi](tests/g13.test.mjs) geçti. |
| **C22** Çıkarım ve kilitli test · technical.md#inference · technical.md#r16, technical.md#r21, technical.md#r23, technical.md#r25 | **M22** · 2 | S10, S11, S13 · O22, O26, O30 · V04, V06 | G18/G22/G23 · [motor](scenes/simlearn-cnn/engine/inference.js) · [durum](scenes/simlearn-cnn/state/inference-run.js) | Kare→logit→karar, kilit/fingerprint ve satır bağı | S10/S13 aynı 100 kayıt, karar sonrası etiket, sıfır mutasyon ve usulsüz kilit reddi. [Node testi](tests/g18.test.mjs) geçti. S10/S13 replay ve CPU QA geçti. Saha testi AÇ01. |
| **C23** Sınıflandırma metrikleri · technical.md#metrics · technical.md#r23 | **M23** · 3 | S10, S11, S13 · O23, O30 · V05, V06 | G14 · [motor](scenes/simlearn-cnn/engine/metrics.js) · [durum](scenes/simlearn-cnn/state/metric-run.js) | Confusion hücreleri, pay/payda/top-k, PR/ROC score ekseni | S13 accuracy .80, macro-F1 .766394, AP .755556, AUC .666667 ve undefined. [Node testi](tests/g14.test.mjs) geçti. |
| **C24** Dilim ve hata analizi · technical.md#metrics · technical.md#r04, technical.md#r06, technical.md#r23, technical.md#r29 | **M24** · 2 | S13 · O24 · V05, V06 | G19 · [motor](scenes/simlearn-cnn/engine/error-analysis.js) · [durum](scenes/simlearn-cnn/state/error-run.js) | Satırdan örnek/grup demeti, kamera/ışık ve bootstrap | Pul→somun 5, 10 grup, deterministik bootstrap, yalnız matris yetersiz. [Node testi](tests/g19.test.mjs) geçti. Temsili kayıtların fotoğrafı bulunmuyor. |
| **C25** Kalibrasyon ve reddetme · technical.md#metrics · technical.md#r22, technical.md#r23 | **M25** · 3 | S10, S13 · O25 · V05, V06 | G17/G18 · [motor](scenes/simlearn-cnn/engine/calibration.js) · [durum](scenes/simlearn-cnn/state/calibration-run.js) | T ile olasılık farkı, reliability bin, τ ve coverage | T 1→2 argmax sabit, ECE .15, coverage .5 ve accuracy 1, val-only fit. [Node testi](tests/g17.test.mjs) geçti. |
| **C26** Tekrarlanabilirlik ve kayıt · technical.md#repro · technical.md#r25, technical.md#r28 | **M26** · 2 | S09, S10, S11, S14 · O26, O29 · V04, V06 | G16/G20 · [motor](scenes/simlearn-cnn/engine/checkpoint.js) · [durum](scenes/simlearn-cnn/state/checkpoint-run.js) | Resume öncesi/sonrası iz, snapshot ve frozen paket | S14 epoch 3/step 66→4/67, RNG/BN/moment eşleşmesi, ayrı şemalar ve uyum guard'ı. [Node testi](tests/g16.test.mjs) geçti. |

### G01 doğrulama durumu

| Kaynak kapsamı | G01 teslimi ve kanıtı |
|---|---|
| C09 / M09 / O09 / S04 | Float64 [çapraz korelasyon](scenes/simlearn-cnn/engine/correlation.js), [sürümlü pencere izi](scenes/simlearn-cnn/state/window-run.js) ve [Node kabul testleri](tests/g01.test.mjs). Dört tam Z çıktısı ve ilk hücrenin ürünleri, iki alt toplamı ve tek bias doğrulandı. Kaynak dışı gruplu ve 1×1 deneyleri S04 katsayılarından türetilir ve kökeni görünürdür. |
| L018 / L029 | N=1 S04 girdisi `batch.X` sözleşmesinde. Tam çıktı NCHW, O09 ve sürüm adresiyle `fwd.conv` portuna yayımlanır. O27 G04’te RGB portunu yayımlar. O08 G05’te Q08 konvolüsyon çıkışını tüketir. RGB model tüketimi G08’dedir. |
| V02 / V06 · E01 / E03 / E11 / E13 / E15 | [3B pencere katmanları](scenes/simlearn-cnn/world/correlation-view.js), seçilebilir çıktı, kanal ürünleri ve akış. Scenie içinde oynatma, duraklatma, hız, tek adım, kamera, dal değiştirme, geçersiz şekil ve geçmiş denetlendi. |
| S04 diğer işlemler | O08 G05’te, O10 ve O12’nin alıcı alan hesabı G06’da tamamlandı. O12’nin tam topolojisi G08 kapsamındadır. |

### G02 doğrulama durumu

| Kaynak kapsamı | G02 teslimi ve kanıtı |
|---|---|
| C01–C03 / M01–M03 / O01–O03 | [Görev, manifest ve etiket motoru](scenes/simlearn-cnn/engine/curation.js) ile [yerel görüntü denetimi](scenes/simlearn-cnn/state/local-intake.js). Üç sınıf, tek parça kapısı, köken ve izin, kalite, anlaşmazlık, hakem, SHA-256 tekilleştirme ve kabul edilen yakın bağlar doğrulandı. |
| S01 / V01 / V06 | [Sürümlü kayıt akışı](scenes/simlearn-cnn/state/intake-run.js) ve [3B veri alanı](scenes/simlearn-cnn/world/intake-view.js). RAW-001 inceleme, RAW-002 ret, RAW-003 sınıf 2 kabul. Kaynak 100 gruplu kota, ayrı P07 ↔ P12 probu, seçilebilir örnek ve çekim dilimi. |
| L001–L005 | Çekim planı ve sınıf haritası O02/O03'e bağlıdır. Kabul kayıtları, karar günlüğü ve yakın bağlar yalnız O03 tamamlanınca yayımlanır. O04 bölme davranışı G03'te izlenir. |
| Test | [G02 motor testleri](tests/g02.test.mjs), [genel görünüm](tests/evidence/g02-genel.png), [hakem geçişi](tests/evidence/g02-hakem.png), [karar ayrıntısı](tests/evidence/g02-karar.png). |
| E03 / E13 / E15 | Explore’dan S01 seçimi ve doğrudan giriş, Play ile O01–O03 izini sonuna kadar oynattı. Geçmiş, güncele dönüş, yeni deneme ve O03→O04 bağı tarayıcıda doğrulandı. [Oynatma regresyonu](PROGRESS.md#veri-kökeni-oynatma-regresyonu). |

### G03 doğrulama durumu

| Kaynak kapsamı | G03 teslimi ve kanıtı |
|---|---|
| C04 / M04 / O04 | [Bağlı bileşen ve atama motoru](scenes/simlearn-cnn/engine/group-split.js), [sürümlü yürütme](scenes/simlearn-cnn/state/split-run.js). Kaynak kota, grup holdout, zaman/kamera/saha holdout, çekim yalıtımı, kota sapması, gruplu CV ve val kalibrasyonu. |
| S01 / V01 / V06 | [3B bölme alanı](scenes/simlearn-cnn/world/split-view.js). 70/20/10 grup ve sınıf kotaları korunur. P07/P12 ayrı probu güvensiz ve birleşik durumda gözlemlenir. Kare bazlı atamada bileşen kesişimi çıkışı engeller. |
| L004–L009 | Yalnız yayımlanmış O03 sürümü kaynak olabilir. O04 sonucunda `data.split / audit / train_profile`, fit ve artırma için train üyeleri, ayrı val amaçları ve kilitli test portu elde edilir. Sonraki mekanizmalar kendi aşamalarında bu verileri tüketir. |
| Test | [G03 motor testleri](tests/g03.test.mjs), [kota görünümü](tests/evidence/g03-kotalar.png), [sızıntı probu](tests/evidence/g03-sizinti.png), [ortak sahne](tests/evidence/g03-genel.png). |

### G04 · Uygulama izi

| Kaynak kimliği | Uygulama, 3B iz ve gerçekleşen doğrulama |
|---|---|
| C02/C04 · M02/M04 · O31 · L008/L009 | [Dosya çözümleme](scenes/simlearn-cnn/state/local-rgb.js) ve [dal sözleşmesi](scenes/simlearn-cnn/state/rgb-run.js) O04 üyeliğini, kaynak O03 snapshot'ını ve hash'i doğrular. RGB levhası EXIF öncesi ve sonrası adresi açar. JPEG/PNG EXIF 6 ve eksik/bozuk girdi sınırı doğrulandı. |
| C05 · M05 · S02 · O05 · L012/L014/L015 | [RGB hesap motoru](scenes/simlearn-cnn/engine/rgb.js) train-only population fit, half-up, pad/trim, antialias, float ölçek ve CHW üretir. [3B RGB alanı](scenes/simlearn-cnn/world/rgb-view.js) gerçek filtre ağırlıklarını ve normalize kanalları açar. ZIP probu, CHW, 4→2 ağırlık oracle'ı, epsilon ve karma şekil reddi geçti. |
| C06 · M06 · S02 · O06 · L011/L013 | Aynı ebeveynde flip, parlaklık ve güvenli kadraj izlendi. S02 x=24→135 ve RGB [128,64,255]→[141,70,255]. Val kimlik yolu, sıfır RNG, seed/epoch parametresi ve etiketi koruyamayan crop kapısı doğrulandı. |
| M05/M15 · O27 · L017/L018 | Sürümlü `batch.X`, NCHW ve yetkili hedefler Q08'de yayımlanır. S02 N=1 ve yerel QA N=2 doğrulandı. G08 O28 L017'yi tüketir. O15 planlayıcısı L010/L016 G12 aşamasındadır. |
| V01/V06 · E01/E03/E11/E13/E15 · Q01/Q02/Q03/Q08 | [3B ve sayısal seçim](scenes/simlearn-cnn/world/rgb-controls.js), hız, geçmiş, odak, serbest kamera ve dal kapıları tarayıcıda. [Sekiz G04 testi](tests/g04.test.mjs) dahil toplam 37 Node testi ve Scenie CLI geçti. |
| S09/S11 · L021 | Scratch giriş motoru yerel QA dosyalarıyla doğrulandı. S09 canlı eğitim G22, transfer reçetesi G21, S11 canlı koşusu G23 kapsamındadır. |

### G05 · Uygulama izi

| Kaynak kimliği | Uygulama, görsel karşılık ve doğrulama |
|---|---|
| C07 · M07 · S03/S07 · O07 · L030/L033/L038/L041 | [Affine ve operand motoru](scenes/simlearn-cnn/engine/neuron.js) ve [3B katkı satırları](scenes/simlearn-cnn/world/neuron-view.js). S03 ürünleri [0.8,0.2,0.3], toplam 1.3 ve bias sonrası 1.2. S07 gerçek GAP vektörü [2.125,0.75] ve üç logit kaynak toleransında. Geçersiz W, bias ve Float64 taşması reddedilir. |
| C08 · M08 · S03/S04/S07 · O08 · L028/L029/L030/L031 | [Sürümlü dal ve portlar](scenes/simlearn-cnn/state/neuron-run.js). Dört forward ve türev eğrisi, maske, sıfır konvansiyonu ve stabil sigmoid denetlendi. Kaynak O09 veya O11 snapshot'ı değişince bağlı O08 portu geçersiz. |
| C13 · M13 · S03/S06 · O13 · L019/L025 | OI/OIHW fan, Kaiming/Xavier, sıfır simetri ve gerçek histogram. BN γ/β ve running buffer, bias ve optimizer başlangıcı doğrulandı. RGB 3×3 fan-in 27 ve σ=0.2721655269759087. S06 23.891 öğrenilebilir parametre. O20/O26 uyumlu ağırlığı yeniden çekmeden korur. |
| V02/V06 · E01/E03/E11/E13/E15 | [Altı G05 testi](tests/g05.test.mjs), Scenie doğrulaması ve iki çözünürlükte tarayıcı kabulü. Seçim ve kamera Q08 snapshot'ını mutasyona uğratmaz. O07/O08/O13 yeni dalı hesaplanana kadar yayın kapalıdır. |
| S09/S11 · L028/L035 | G05 motor ve port sözleşmeleri hazır. L028, G07'de sürümlü analitik portla doğrulandı. Ana blok, canlı çalışma ve transfer G08/G21–G23 aşamalarındadır. |

### G06 · Uygulama izi

| Kaynak kimliği | Uygulama, görsel karşılık ve doğrulama |
|---|---|
| C10 · M10 · S04/S07 · O10 · L031/L032/L033 | [Pooling motoru](scenes/simlearn-cnn/engine/pooling.js) ve [dal sözleşmesi](scenes/simlearn-cnn/state/pooling-run.js). S04 max [3.5,1.5], ilk kazananlar [0,1] ve [0,0], GAP [2.125,.75]. S07 yayımlanan GAP portu O07’ye bağlanır. Valid-count, boş pencere, negatif max, cache ve örtüşen scatter-add denetlendi. |
| C10 · M10 · S06 · O10/O12 | [Katman ve girdi izdüşümü](scenes/simlearn-cnn/world/pooling-view.js). r [3,4,8,10,18,22], j [1,2,2,4,4,8], son 8×8 katman ve 64×64 girdi. Köşe 225/484, iç hücre 484/484. Dilation 2 ve seyrek operandların sınırı sınandı. |
| C10 · M10 · S04/S06 · Alternatifler | Aynı X/K/b ile stride-2 conv ve MaxPool çıkışları, 16/64 conv MAC. Flatten ile GAP için öznitelik 4096/64, Dense parametresi 12.291/195. |
| V02/V06 · E01/E03/E11/E13/E15 | [Yedi G06 testi](tests/g06.test.mjs), Scenie CLI ve Chromium kabulleri. Çıkış penceresi, geçmiş ve kamera seçimleri sürümü korur. O08 değiştiğinde bağlı O10, O10 değiştiğinde bağlı O07 çıkışı geçersiz olur. |
| S09/S11 · O28 · L034 | Genel NCHW operatörü ve son pooled→GAP sözleşmesi G08 analitik backbone'da kullanılır. Transfer, canlı veri ve eğitim kabulü kendi aşamalarındadır. |

### G07 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C11/M11 · S05 · O11 · V02 | [Normalizasyon motoru](scenes/simlearn-cnn/engine/batchnorm.js) ve [3B sahne](scenes/simlearn-cnn/world/bn-view.js). Girdi, normalize ve affine kanalları ortak NCHW adresinde seçilir. Batch, running ve aday değerleri ayrı görünür. Train `n=4`, μ=4, vᵦ=5, vᵤ=20/3, yeni running [.4,1.566667] ve eval y≈3.615838 kaynakla eşleşti. |
| O11 · `fwd.bn_trace`, `fwd.bn_pending` · L027/L028 | [Dal ve portlar](scenes/simlearn-cnn/state/bn-run.js) S05 veya aktif O09 revizyonunu tüketir. Q08'de affine NCHW ve train buffer adayı ayrı adreslerde yayımlanır. Aynı bağlı tensor O08'e ulaşır, kaynak değişikliği iki portu da kapatır. G12 canlı commit sahibidir. |
| M11 · V06 · E01/E03/E11/E13/E15 | [G07 testleri](tests/g07.test.mjs) küçük batch, geçersiz eksen/epsilon/momentum, GroupNorm örnek yalıtımı, sayısal train türevi, isteğe bağlı sabit eval giriş türevi, immutable running, tekrar komutu, geçmiş ve stale portları doğrular. |

### G08 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C12/M12 · S06 · O12 · L020 · V02 | [Topoloji motoru](scenes/simlearn-cnn/engine/backbone.js) 3×64×64 girdiden [16,32,32]→[32,16,16]→[64,8,8], 23.891 parametre ve 11.206.848 MAC üretir. 32→64 için 18.432 ve 2.336 ağırlık, çözünürlük ve geciktirilmiş ilk pooling kıyasları aynı shape/MAC hesabını kullanır. Özdeş ve projeksiyonlu residual probu ayrı kol olarak görünür. |
| O28 · L017/L025–L028/L031/L034/L040/L047 | [Yürütme ve dal](scenes/simlearn-cnn/state/backbone-run.js) O27 NCHW/örnek adresi ile O13 θ sürümünü bağlar. Conv/BN/ReLU/Max/GAP cache, 64→3 başlık, immutable train adayı ve eval okuma ayrımı. Yanlış ağırlık düzeni veya çözünürlük, eksik port ve test girdisi Q01. |
| V02/V06 · E01/E03/E11/E13/E15 | [3B katman hacimleri](scenes/simlearn-cnn/world/backbone-view.js) kanal, NCHW hücresi, RF desteği, residual köprü, maliyet ve gerçek tensör revizyonunu açar. [Testler](tests/g08.test.mjs) ZIP oracle'ı, bağımsız merkez-tap ileri geçişi ve salt okunur seçimi kapsar. |

### G09 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C14/M14 · S07 · O14 · L038 · V03 | [Stabil CE](scenes/simlearn-cnn/engine/cross-entropy.js) ve [3B logit/hedef/olasılık sahnesi](scenes/simlearn-cnn/world/loss-view.js). S07 p_y=.199202646965, CE=1.613432645943, sınıf 0 ve kaynak dlogits. Büyük logit, underflow, düşük-ID tie, hard/soft hedef ve yanlış giriş türü sınandı. |
| S12 · O14 reduction | S12 iki unreduced kayıp ve kaynak sınıf adetleriyle .942857142857, pay/payda ve satır ölçekleri üretildi. Dengesizlik örnekleyicisi ve focal kayıp G13 kapsamındadır. |
| L037/L038/L039 · V06 · E01/E03/E11/E13/E15 | [Kayıp dalı](scenes/simlearn-cnn/state/loss-run.js) yayımlanan O07 ve varsa yetkili hedefi tüketir. Eval ve etiketsiz dal dlogits yayımlamaz. Q08 train çıkışı O07 sürümüne bağlıdır. [G09 testleri](tests/g09.test.mjs) sonlu fark, eski sürüm, S02 etiketsiz O28 kararı ve geçmişi denetler. |

### G10 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C16/M16 · S07 · O16 · V03 | [Ters geçiş motoru](scenes/simlearn-cnn/engine/backward.js) tüm dLogits/dh/dZ/dK/db/dX/dW/dc tensörlerini üretir. [3B ters hat](scenes/simlearn-cnn/world/backward-view.js) dK[0,0,0,0] dört pencere katkısını, işareti ve dX scatter-add izini gösterir. |
| L039–L044 · O16 | [Sürümlü ters dal](scenes/simlearn-cnn/state/backward-run.js) L039 ve L041 ortak forward sürümünü doğrular. O28 train cache BN ve Max yolunu açar. L043 gradyan tensörleri G11 O17'ye bağlanır. Canlı dropout bağlantısı ve batch penceresinde O17/O29 yayını G12 aşamasındadır. |
| E01/E03/E11/E13/E15 · V06 | [G10 testleri](tests/g10.test.mjs) merkezi farkı, padding ve max tie, residual/dropout yerel türevini, freeze/clip, eski sürümü ve yayın/inceleme ayrımını doğrular. |

### G11 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C17/M17 · S08 · O17 | [Optimizer motoru](scenes/simlearn-cnn/engine/optimizer.js) SGD, Momentum, Adam, AdamW ve coupled/decoupled decay izini açar. İki S08 sabit gradyan adımı ve üç kuadratik LR yolu ZIP oracle'ıyla eşleşti. |
| S07 · L043/L045/L046 · V03 | [Optimizer dalı](scenes/simlearn-cnn/state/optimizer-run.js) aynı O16 sürümünü tüketir. Q08'e giden commit K/b/W/c güncellemelerini L045'te atomik yayımlar. Aynı girdide loss 1.613432646→1.041775708, sınıf 0→1. L046 O29 ortak canlı commit'i G12'de açılır. |
| OPTIMIZER/LEARNING_RATE/SCHEDULER/WEIGHT_DECAY · V06 · E01/E03/E11/E13/E15 | [3B optimizer sahnesi](scenes/simlearn-cnn/world/optimizer-view.js) eski/yeni θ, Δ, LR ve anları gösterir. S10 val CE ile sürümlü plateau probu ve warm-up/cosine birimi, eski sürüm ve duplicate [testlerde](tests/g11.test.mjs) doğrulanır. |

### G12 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C15/M15 · S09 · O15/O27 · L010/L016 | [Train planı](scenes/simlearn-cnn/engine/training.js) canonical izinli kimlikleri epoch seed'iyle karıştırır. 700/32→22 ve son 28, drop-last, resume guard'ı ve kısmi son pencere. [O27 bağlantısı](scenes/simlearn-cnn/state/rgb-run.js) aynı gerçek örnek, hedef, split ve plan sırasını doğrular. |
| C18/M18 · O18 · L034–L036/L042 | [Head düzenlileştirmesi](scenes/simlearn-cnn/state/training-run.js) GAP→mask→O07/O14 yolu, S09 sabit maskesi, smoothing ve eval identity. S10 train/val eğrisi temsili, düzenlileştirme kaydı analitik veya bağlı GAP kökenini taşır. |
| O29 · L044/L046–L051 · V03/V06 | [Ortak transaction](scenes/simlearn-cnn/engine/training.js) loss pay/payda, gradyan payı, önceki sürümü doğrulanan BN pending, optimizer ve global step'i tek commit'te yayımlar. [G12 testleri](tests/g12.test.mjs) iki mikro ve son açık pencere, .74, weighted, hata/retry ve duplicate koşullarını doğrular. Canlı süreç G20/G22. |
| E01/E03/E11/E13/E15 | [3B eğitim alanı](scenes/simlearn-cnn/world/training-view.js) örnek/batch/mikro, dropout, temsili eğri ve ortak commit durumunu gösterir. S07 analitik commit, üretim train sonucunu temsil etmez. |

### G13 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C21/M21 · S12 · O21/O14 · L056 | [Ağırlık motoru](scenes/simlearn-cnn/engine/imbalance.js) 350/210/140 → [2/3,10/9,5/3]. S12 weighted 2.2/(7/3)=.942857 ve [2/7,5/7]. Sıfır sınıf desteği ve farklı split reddedilir. |
| O21/O15/O27 · L057/L016 · V03/V06 | [Politika dalı](scenes/simlearn-cnn/state/imbalance-run.js) train-only replacement destekler. Beklenen 233.333/sınıf ve gerçekleşen histogram, tekrar ve fiziksel grup desteği gösterilir. O15/O27 örnek, çekiliş ve split kimliğini korur. Replacement ile weighted CE üst üste açılmaz. |
| Focal tanısı · E01/E03/E11/E13/E15 | [3B sahne](scenes/simlearn-cnn/world/imbalance-view.js) CE/Focal aynı p ekseni ve seçilen sınıf. [G13 testleri](tests/g13.test.mjs) seed, sıra, normalize beklenti, gerçek O27 tekrar, val/test hariç tutma, policy revizyonu ve γ=0 davranışını doğrular. |

### G14 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C23/M23 · S13 · O23 · V05 | [Metrik motoru](scenes/simlearn-cnn/engine/metrics.js) 100 kayıt ve sabit satır/sütun düzeniyle kaynak matrisi, accuracy .8, macro F1 .766394, balanced .756667, macro/micro/weighted, top-k, NLL ve Brier üretir. |
| O23 · L064/L067 · V06 | [S13 dalı](scenes/simlearn-cnn/state/metric-run.js) temsili kökeni, protokol ve ağırlık kimliğini taşır. Pul→somun beş satırın tam ID'si açılır. Eşik gezintisi matrisi değiştirmez. Canlı kilit G18, hata dilimi G19. |
| E01/E03/E11/E13/E15 · OVR_THRESHOLD | [3B metrik sahnesi](scenes/simlearn-cnn/world/metric-view.js) gerçek/tahmin hücreleri ve ayrı PR/ROC eşik işaretçileri. [G14 testleri](tests/g14.test.mjs) iki eşik, AP .755556, AUC .666667, tie, tanımsız ve S01 test adreslerinin kimliğini doğrular. |

### G15 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C19/M19 · O30/O23 · L051/L052/L053 | [Dondurulmuş eval](scenes/simlearn-cnn/engine/validation.js) tam val üyeliğiyle CE ve macro-F1, train çoğunluk referansı ve aynı örneklerde tek değişkenli aday kıyası. Kalibrasyon satırları seçimden ayrılır ve test erişimi kilitli kalır. |
| S10 · O19 · L054/L055 · V04 | [Val dalı](scenes/simlearn-cnn/state/validation-run.js) E10/Q04 temsili replay, epoch 3 seçimi, epoch 5 E06 duruşu, sayaç 2, Q05 snapshot. L054 aynı split stop ve L055 yayınlanmış val CE günlükleri. |
| E01/E03/E06/E10/E11/E13/E15 · V06 | [3B doğrulama alanı](scenes/simlearn-cnn/world/validation-view.js) train/val CE ve macro-F1, sayaç, snapshot ve kilit. [G15 testleri](tests/g15.test.mjs) tam val, readonly θ/BN/optimizer, tie/min_delta, ayrı calibration, stale ve test kilidini doğrular. |

### G16 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C26/M26 · S14 · O26 · E14 · V04 | [Checkpoint motoru](scenes/simlearn-cnn/engine/checkpoint.js) epoch sınırı, θ, optimizer anları, BN, scaler, scheduler, seçim, sampler ve ayrı RNG kayıtlarını doğrular. Canonical JSON ve SHA-256 kesik, değiştirilmiş veya başka sözleşmeye ait girdiyi reddeder. |
| O26/O15/O17 · L058/L060 · V06 | [S14 dalı](scenes/simlearn-cnn/state/checkpoint-run.js) O19 en iyi snapshot referansını korur. L060 restore sampler planından sonra ilk üç batch ID ve O17 commit'i kesintisiz yürütümle eşleşir. |
| E01/E03/E11/E13/E14/E15 · Q02/Q08 | [3B sahne](scenes/simlearn-cnn/world/checkpoint-view.js) iki geometrik koşu ve seçilebilir alanlar, [dosya paneli](scenes/simlearn-cnn/world/checkpoint-controls.js) JSON indirme ve geçmişi koruyan E14 içe alımı. [G16 testleri](tests/g16.test.mjs) ayrı çıkarım şemasını, kapalı kilidi ve eşleşmeyi doğrular. L059 ve test açılışı G17–G18. |

### G17 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C25/M25 · S13 · O25 · V05 | [Kalibrasyon motoru](scenes/simlearn-cnn/engine/calibration.js) stabil softmax, z/T ve argmax, doğru kova uçları ve ECE katkıları. ECE .15, coverage .5, selective accuracy 1. Güven eşiğe eşitse kabul. Boş kova sıfır katkı, coverage 0 ise selective accuracy null. |
| E12 · L053/L059 · V06 | [Kalibrasyon dalı](scenes/simlearn-cnn/state/calibration-run.js) yalnız O30 val calibration portu. Deterministik 80-adım veya 1e−8 log-T fit, T=1 tie ve NLL/Brier. Salt okunur taslak [O26](scenes/simlearn-cnn/engine/checkpoint.js) tarafından θ/split/reçete guard'ıyla alınır. S13 probu politika portu yayımlamaz. |
| E01/E03/E11/E12/E13/E15 | [3B alan](scenes/simlearn-cnn/world/calibration-view.js) iki T için hacimli sınıf değerleri, confidence/accuracy kovaları, örnek desteği ve eşik çizgisi. [G17 testleri](tests/g17.test.mjs), kaynak örneği, bağımsız NLL optimumu, doğal val kimliği ve test kaynaklı fit reddini doğrular. |

### G18 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C22/M22/M26 · O26/O22 · E07/E08/E09/E10 · V04 | [Dondurulmuş protokol motoru](scenes/simlearn-cnn/engine/inference.js) SHA-256, kapalı kilit/yanlış üyelik reddi, etiketsiz karar, karar-sonrası etiket, no-grad ve eşit önce/sonra digest. |
| S10/S13 · L058/L061/L062/L063 · V06 | [Kilit dalı](scenes/simlearn-cnn/state/inference-run.js), S10 epoch 3 ve S13 bağımsız açılışta aynı 100 kimlik, kaynak sırası, p ve confidence. S01 manifest adresi, .80 accuracy ve sıfır güncelleme. |
| O23/O25 · L064/L066 · V05 | [Metrik](scenes/simlearn-cnn/state/metric-run.js) ve [kalibrasyon](scenes/simlearn-cnn/state/calibration-run.js) salt okunur aynı paket raporunu tüketir. Test reddinde satır tam argmax ölçüsünde kalır. L065, O24 için yayımlanır ve G19'da tüketilir. |
| O31/O05/O27/O28/O18/O07/O14 · E13 | [3B çıkarım](scenes/simlearn-cnn/world/inference-view.js) seçilmiş checkpoint, protokol kapısı ve kayıt→logit→etiket yolları. Yerel JPEG/PNG veya S02 analitik geometri ile etiketsiz tek kare. [G18 testleri](tests/g18.test.mjs) gerçek hesap ve kilit guard'larını doğrular. |

### G19 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C24/M24 · CE038/CE039 · S13 · O24 · L065/L067 · V05 | [Dilim motoru](scenes/simlearn-cnn/engine/error-analysis.js) dondurulmuş O22 satırını O23 hücresiyle birleştirir. Pul→somun beş kimlik, kamera/ışık/arka plan/grup ve güven filtresi, kare+grup desteği ve incelenecek neden. |
| O24 · V06 | [Grup bootstrap](scenes/simlearn-cnn/engine/error-analysis.js) seed 17 ile 1.000 tam grup replacement, doğrusal yüzdelik ve tanımsız tekrar sayımı. S13 accuracy [.69,.90]. [G19 testleri](tests/g19.test.mjs) grup çift katkısını, satırsız girdinin reddini ve test değişmezliğini doğrular. |
| E01/E03/E11/E13/E15 · O01 | [3B hata istasyonu](scenes/simlearn-cnn/world/error-view.js) hücre kayıtları, metadata ve grup dağılımı. [Hata dalı](scenes/simlearn-cnn/state/error-run.js) ayrı yeni çekim taslağı yayımlar. Gerçek dosya varsa aynı split kimliğiyle gösterilir. |

### G20 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| S06/S09 · O31/O05/O15/O27/O28 · V01–V03 | [CPU giriş motoru](backend/preprocess.py) dosya SHA/EXIF, triangle-centers, train-only normalize, ayrı seed alanında train augmentation ve deterministic sampler. [CNN](backend/cnn.py) S06 conv→BN→ReLU→pool→GAP→3 logit ve S09 AdamW. |
| O14/O16/O17/O29 · E03/E05/E06 · V03/V06 | [Python runtime](backend/runtime.py) autograd, gerçek pencere, loss, gradyan, θ ve running BN. Hazırlık ayrı, exact revision ve token ile atomik commit ve idempotent retry. O30 val ve O19 best/tie/patience. |
| O26/O22 · E07/E08/E09/E14 · V04/V06 | Epoch sonu CPU resume, SHA ve tam sözleşme guard'ı, yeni geçmiş dalı. Kilitli test before/after digest ve O23/O25 tüketimi. [CPU testleri](tests/live/runtime.mjs) trace sayısal paritesi, aynı devam, form ve timeout/iptal/retry. |
| G20 normal giriş · E01/E03/E11/E13/E15 | [Köprü](scripts/live-bridge.mjs) yerel aynı-origin JSON işlemleri. [3B eğitim alanı](scenes/simlearn-cnn/world/live-view.js) canlı hacim, pencere ve eğitim/val/test durumları. Servissiz normal Scenie açılışı desteklenir. |

### G21 · Uygulama izi

| Kaynak bağı | Çalışan bileşen ve kabul |
|---|---|
| C20/M20/M13 · S11 · O20 · L021/L022 | [Transfer planı](scenes/simlearn-cnn/state/transfer-run.js) stem/shortcut/projeksiyon/GAP ve 512→3 başlık. [Torchvision CPU yürütücüsü](backend/transfer.py) resmi SHA-256 ve 256→224 transformu. Model kodu eksik/yanlış ağırlıkta Q01 üretir. |
| L023/L024 · O16/O17/O29/O30 · V04/V06 | Faz 1 1.539 head ve η=.001. Faz 2 ek 8.388.608 layer4 non-BN, η=.0001. Aynı head AdamW anları, sabit BN affine/running, erken backbone sabit ve gerçek layer4 gradyanı. [CPU testi](tests/live/transfer.py) Torchvision paritesi ve gerçek ortak eval/kilitli test yolunu doğrular. |
| O26/O22 · E07/E08/E09/E11/E13 · S11 | [3B ResNet18 alanı](scenes/simlearn-cnn/world/transfer-view.js) faz ve residual bağlantıları, 64×64/224×224 reçeteleri. [Plan testi](tests/g21.test.mjs) dosyasız hesap ve immutable geçmiş. Analitik QA, G23 gerçek saha skorundan ayrı kökene sahiptir. |

## Senaryolar ve dal sınırları

S09 ve S11 zorunlu senaryo sözleşmeleridir. Canlı kabul girdiye bağlıdır. O işlem sırası, tekrar eden adım konumları ve JSON pointer eşlemeleri kaynak dizisinden alınır.

| Senaryo, mod ve kaynak | Kavramlar ve mekanizmalar | İşlemler | Aşama ve görünüm | Planlanan kabul |
|---|---|---|---|---|
| **S01** Kareden sürümlü ve gruplu veri kümesine · protocol_fixture · technical.md#data | C01, C02, C03, C04 · M01, M02, M03, M04 | O01, O02, O03, O04 | G02/G03 · Görev, grup, review ve bağlı bileşen ayrımı | Manifest reçetesi kotası, P07/P12 ayrı mini manifestte sızıntı ve 3 karar |
| **S02** RGB kare, augmentation ve kanal normalizasyonu · analytic · technical.md#input | C04, C05, C06 · M05, M06 | O31, O06, O05 | G04 · RGB levhası, flip/brightness, pad ve tensor | Prosedürel prob, beklenen indeks/piksel/shape, val bypass |
| **S03** Nöron sinyali, aktivasyon ve başlangıç ölçeği · analytic · technical.md#neuron | C07, C08, C13 · M07, M08, M13 | O13, O07, O08 | G05 · Nöron, f/f′ ve başlangıç dağılımı | Ürünler, z=1.2, dört eğri ve Kaiming σ |
| **S04** İki kanal, iki filtre ve pencere seçenekleri · analytic · technical.md#conv | C08, C09, C10, C12 · M08, M09, M10, M12 | O09, O08, O10, O12 | G01/G05/G06/G08 · Kanal ve pencere, ReLU, pooling ve RF | Dört conv map, kazananlar, GAP ve RF zinciri |
| **S05** BatchNorm train ve eval durum karşılaştırması · analytic · technical.md#bn | C11 · M11 | O11 | G07 · Train ve eval BN, running buffer | Bias/unbiased varyans, tüm normalize/affine değerler ve eval |
| **S06** Küçük CNN, maliyet ve artık bağlantı · analytic · technical.md#architecture | C09, C10, C11, C12, C13 · M09, M10, M11, M12, M13 | O12, O13 | G08 · Katman hacmi ve residual/maliyet | Üç CHW şekli, toplam MAC/parametre, iki mimari ve residual |
| **S07** Bir CNN örneğinin ileri ve geri geçişi · analytic · technical.md#backprop | C07, C08, C09, C10, C14, C15, C16, C17 · M07, M08, M09, M10, M14, M15, M16, M17 | O15, O09, O08, O10, O07, O14, O16, O17, O09, O08, O10, O07, O14 | G05/G06/G09–G12 · Aynı girdiyle ileri, geri, update ve yeniden forward | Tüm önce/sonra değer, gradient ve theta 1e−9, loss ve sınıf değişimi |
| **S08** Optimizer anları ve LR karşılaştırması · analytic · technical.md#backprop | C17 · M17 | O17 | G11 · Dört optimizer ve üç LR izi | İki sabit gradient adımı ve kuadratik üç adım |
| **S09** Ana CNN eğitim döngüsü ve düzenlileştirme · live_input · technical.md#training | C04, C05, C06, C07, C08, C09, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C21, C26 · M04, M05, M06, M07, M08, M09, M10, M11, M12, M13, M14, M15, M16, M17, M18, M19, M21, M26 | O04, O12, O13, O21, O15, O31, O06, O05, O27, O28, O18, O07, O14, O16, O17, O29, O30, O19, O26 | G12/G15–G18/G20/G22 · Canlı eğitim ve protokol, ayrıca yerel batch/dropout fixture | 700/32 ve dropout yalnız yerel kanıt, canlı kabul AÇ01 |
| **S10** En iyi checkpoint ve kilitli çıkarım · protocol_fixture · technical.md#inference | C19, C22, C23, C25, C26 · M19, M22, M23, M25, M26 | O19, O26, O22, O23, O25 | G14–G18 · Val seçimi, checkpoint ve dondurulmuş test tekrarı | Epoch 3/5, S13 aynı 100 satır ve .80, sıfır test güncellemesi |
| **S11** Hazır backbone ve fine-tuning adayı · live_input · technical.md#transfer | C05, C06, C07, C08, C09, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20, C22, C23, C26 · M05, M06, M07, M08, M09, M10, M11, M12, M13, M14, M15, M16, M17, M18, M19, M20, M22, M23, M26 | O20, O15, O31, O06, O05, O27, O28, O18, O07, O14, O16, O17, O29, O30, O19, O26, O22 | G21/G23 · ResNet18 freeze/unfreeze, reçete ve transfer | 1.539 parametre, sabit BN, gerçek koşu AÇ01/AÇ02 |
| **S12** Azınlık sınıfı katkısı ve örnekleme · analytic · technical.md#imbalance | C04, C14, C15, C21 · M14, M15, M21 | O21, O15, O14 | G13 · CE ölçeği ve replacement sampler | Ağırlık, pay/payda, 700 çekim beklenen ve gerçek histogram |
| **S13** Confusion matrix, eşik, dilim ve kalibrasyon · protocol_fixture · technical.md#metrics | C22, C23, C24, C25 · M22, M23, M24, M25 | O22, O23, O24, O25 | G14/G17–G19 · Kilitli tahmin, confusion/dilim ve bağımsız analitik problar | 100 satır/10 grup, matris/5 hata, OvR, ECE .15, coverage .5 |
| **S14** Eğitim durumunu yaz ve aynı noktadan sürdür · analytic · technical.md#repro | C15, C17, C19, C26 · M15, M17, M19, M26 | O26, O15, O17 | G16 · Kesintisiz ve restore edilen koşu çizgisi | Epoch/step, BN/moment, batch ID ve sıradaki RNG eşleşmesi |

## Bağlam, kapsam sınırı ve koşullu girdiler

| Kimlik | Kategori / derinlik | Karşılık ve durma sınırı |
|---|---|---|
| **B01** Karma hassasiyet | B · 1 | G12/G20 model durumu yanında bellek/throughput ve AMP/scaler bağlamı. Düşük hassasiyet çalışma seçeneği donanım ve profil sağlanırsa, kernel/hassasiyet emülasyonu kapsam dışı. technical.md#context · technical.md#r26 |
| **B02** Dağıtım ve drift | B · 1 | G18/G22 frozen paket yanında saha gecikmesi ve drift etiketleri. Gerçek gecikme uygun ortamda ölçülür, serving ve izleme sistemi kapsam dışı. technical.md#context · technical.md#r04, technical.md#r25 |
| **B03** Grad-CAM | B · 1 | G19 hata inceleme yanında açıklanabilirlik bağlamı. Grad-CAM algoritması ve ısı haritası üretimi kapsam dışı. technical.md#context · technical.md#r30 |
| **B04** Komşu görsel görevler | B · 1 | G02/G21 görev ve mimari seçimi yanında tespit, segmentasyon, ViT adları ve görev farkı. Başlık/loss/eğitim ayrıntıları kapsam dışı. technical.md#context · technical.md#r01, technical.md#r02 |
| **X01** İspat ve türetme | C · 1 | M16/M17 formülleri ve yerel türevler yeterli. İspat, ileri optimizasyon teorisi ve türetmeler kapsam dışı. technical.md#context · technical.md#r09, technical.md#r16 |
| **X02** Donanım ve codec içi ayrıntı | C · 1 | Tensor ve decoder giriş/çıkış davranışı seviyesinde kal. GPU kernel, codec iç işleyişi ve düşük seviye bellek ayrıntıları kapsam dışı. technical.md#context · technical.md#r08, technical.md#r12, technical.md#r26 |
| **X03** Komşu mimari ve üretim sistemleri | C · 1 | M01/M12/M20 görev ve mimari sınırları. Dedektör, segmenter, ViT, üretken model ve kapsamlı MLOps iç mimarisi kapsam dışı. technical.md#context · technical.md#r01, technical.md#r02 |

| Koşul | Etkilenen kapsam | Bekleyen kabul |
|---|---|---|
| Onaylı gerçek parça görüntüsü, etiket/metadata, ayrık gruplar | S09 canlı · G22 ve S11 canlı · G23 | AÇ01. G01–G21'in analitik, temsili ve altyapı kontrolleri kendi girdileriyle ilerler. |
| Resmi IMAGENET1K_V1 dosyası ve sürümü | S11 canlı · G23 | AÇ02. G21'de ağırlık bağımsız mimari/başlık/reçete ve freeze durumu çalışır. |
| Kalibrasyon veya reddetme etkin | M25/M22 · G17/G18 | Val girdisiyle fit/threshold, testte sabit politikayla ECE ve coverage. Başlangıç T=1, τ=null. |
| Örnek satırı ve grup kimliği | M24 · G19 | S13 temsili satırlar yeterli. Gerçek görüntü ve bootstrap desteği ayrı ayrı doğrulanır. Görüntüsüz satır metadata açar, satırsız toplu matris bootstrap açmaz. |
| Opsiyonel CIFAR-10 | technical.md#contract · R31 | Ayrı görev sözleşmesi seçilirse kendi sınıf haritası ve resmi split ile ele alınır. Cıvata/somun/pul portuna bağlanmaz. |
| Donanım performansı | B01/B02, M12/M22 | MAC sayısal çalışır. AMP ve gerçek cihaz gecikmesi ortamla koşullu. Focal tanı karşılaştırması M21 kapsamındadır, canlı focal eğitim varyantı paket gereksinimi değildir. |

## Görsel gereksinimler

| Gereksinim | Aşama ve kabul izi |
|---|---|
| **V01** · technical.md#contract | G02–G04 · S01/P07-P12 blokajı ve S02 gerçek RGB/shape probu aynı sample ve kısıt adresiyle. |
| **V02** · technical.md#contract | G01/G05–G08 · S04 hücrede iki kanal+bias −1.5, S05 train/eval running seçimleri ve S06 gerçek shape/MAC. |
| **V03** · technical.md#contract | G09–G13 · S07 tam forward→CE→backward→commit→re-forward, iki ağırlık sürümü ve 1.613432646→1.041775708. |
| **V04** · technical.md#contract | G15/G16/G18/G21 · S10 epoch 3 ve stop 5, kilitli test digest sabit, S11 phase/freeze/LR ve S14 kayıt. |
| **V05** · technical.md#contract | G14/G17–G19 · S13 pul→somun beş kayda bağlanır, PR/ROC ve confidence probu kilitli matrisi değiştirmez. |
| **V06** · technical.md#contract | G01–G23 · Step, durakla, hız, geçmiş, E11 yeni dal. Kamera ve cursor ile teknik durum değişmez, eski sonuç yeniden hesaplanana kadar güncel görünmez. |

## İşlem ve veri bağlantısı indeksi

İşlem tablosundaki aşama çekirdek teslimini gösterir. Senaryo üst yürütücüleri, alt çağrı, scope ve kayıt sınırı kaynak O tanımından alınır. Aşağıda kaynak ve hedef alanları da verilir. Koşul sağlanınca ve port çözüldüğünde veri bağı etkinleşir.

| İşlem | Mekanizmalar | Çekirdek aşama |
|---|---|---|
| **O01** Görevi ve sınıf sözleşmesini kur | M01 | G02 |
| **O02** Kare ve kaynak manifestini kaydet | M02 | G02 |
| **O03** Etiket ve kaliteyi karara bağla | M01, M03 | G02 |
| **O04** Grupları böl ve sızıntıyı denetle | M04, M21 | G03 |
| **O05** Kareden normalize CHW tensörü üret | M05 | G04 |
| **O06** Train artırması uygula | M06 | G04 |
| **O07** Dense ve bias hesapla | M07 | G05 |
| **O08** Aktivasyon uygula ve işlev eğrisini üret | M08 | G05 |
| **O09** Konvolüsyon penceresini işle | M09 | G01 |
| **O10** Uzamsal havuz ve alıcı alanı hesapla | M10 | G06 |
| **O11** BatchNorm dönüşümü ve running izini hesapla | M11 | G07 |
| **O12** CNN topolojisini ve maliyetini planla | M12, M09, M10, M11 | G08 |
| **O13** Ağırlıkları ve bufferları başlat | M13 | G05 |
| **O14** Stabil CE, olasılık ve logit gradyanı | M14, M21 | G09 |
| **O15** Epoch sırası, batch ve biriktirme penceresi | M15 | G12 |
| **O16** Geri yayılımı yürüt | M16 | G10 |
| **O17** Optimizer adımını hesapla | M17 | G11 |
| **O18** Dropout ve hedef düzenlileştirmesi | M18 | G12 |
| **O19** Val metriğinden seçim ve early stop | M19 | G15 |
| **O20** Transfer fazını kur | M20, M13 | G21 |
| **O21** Dengesizlik müdahalesi hesapla | M21 | G13 |
| **O22** Dondurulmuş çıkarım ve test | M22 | G18 |
| **O23** Konfüzyon ve skor metrikleri | M23 | G14 |
| **O24** Hata dilimini ve belirsizliği incele | M24 | G19 |
| **O25** Kalibrasyon ve coverage | M25 | G17 |
| **O26** Checkpoint, restore, protokol kilidi | M22, M26, M19 | G16/G18 |
| **O27** Mini-batch tensörü ve hedefleri düzenle | M05, M15 | G04/G12 |
| **O28** Backbone ileri yön yürütücüsü | M08, M09, M10, M11, M12 | G08 |
| **O29** Ağırlık güncellemesini ve epoch metriklerini commit et | M15, M17, M26 | G12 |
| **O30** Doğrulamada dondurulmuş forward ve ölçüm | M19, M22, M23 | G15 |
| **O31** Kare kaynağını ve örnek adresini çöz | M02, M05, M15 | G04 |

### Çalışma zamanı bağlantıları

| Kimlik | İşlem ve kaynak alan → işlem ve hedef alan | Kaynak koşulu |
|---|---|---|
| L001 | O01 task.capture_plan → O02 task.capture_plan | always |
| L002 | O01 task.class_map → O03 task.class_map | always |
| L003 | O02 task.raw → O03 task.raw | always |
| L004 | O03 data.accepted → O04 data.accepted | always |
| L005 | O03 data.near_edges → O04 data.near_edges | always |
| L006 | O04 data.train_profile → O21 data.train_profile | always |
| L007 | O04 data.split → O15 data.split | always |
| L008 | O04 data.split → O05 data.split | always |
| L009 | O04 data.split → O31 data.split | always |
| L010 | O15 batch.sample_refs → O31 batch.sample_refs | always |
| L011 | O31 image.source → O06 image.source | train |
| L012 | O31 image.source → O05 image.source | eval_or_no_augmentation |
| L013 | O06 image.augmented → O05 image.augmented | train |
| L014 | O05 image.stats → O05 image.stats | fit_to_transform_same_recipe |
| L015 | O05 image.tensor → O27 image.tensor | always |
| L016 | O15 batch.sample_refs → O27 batch.sample_refs | always |
| L017 | O27 batch.X → O28 batch.X | always |
| L018 | O27 batch.X → O09 batch.X | first_block_or_micro |
| L019 | O12 plan.layers → O13 plan.layers | always |
| L020 | O12 plan.layers → O28 plan.layers | always |
| L021 | O20 plan.preprocess → O05 plan.preprocess | transfer |
| L022 | O20 plan.layers → O28 plan.layers | transfer |
| L023 | O20 plan.trainable → O16 plan.trainable | transfer |
| L024 | O20 plan.groups → O17 plan.groups | transfer |
| L025 | O13 weights.theta → O28 weights.theta | scratch_start |
| L026 | O28 fwd.layers → O09 fwd.layers | next_layer_internal |
| L027 | O09 fwd.conv → O11 fwd.conv | main_blocks |
| L028 | O11 fwd.bn_trace → O08 fwd.bn_trace | main_blocks |
| L029 | O09 fwd.conv → O08 fwd.conv | micro |
| L030 | O07 fwd.logits → O08 fwd.logits | neuron_probe |
| L031 | O08 fwd.activation → O10 fwd.activation | always |
| L032 | O10 fwd.pooled → O10 fwd.pooled | last_block_to_gap |
| L033 | O10 fwd.head_input → O07 fwd.head_input | micro |
| L034 | O28 fwd.gap → O18 fwd.gap | always |
| L035 | O18 fwd.head_input → O07 fwd.head_input | always |
| L036 | O18 fwd.targets → O14 fwd.targets | training_targets |
| L037 | O27 batch.targets → O14 batch.targets | when_labeled_loss_requested |
| L038 | O07 fwd.logits → O14 fwd.logits | always |
| L039 | O14 loss.dlogits → O16 loss.dlogits | train |
| L040 | O28 fwd.layers → O16 fwd.layers | train |
| L041 | O07 fwd.affine_trace → O16 fwd.affine_trace | always |
| L042 | O18 fwd.dropout_trace → O16 fwd.dropout_trace | train_dropout |
| L043 | O16 bwd.grads → O17 bwd.grads | train_window_complete |
| L044 | O16 batch.active_window → O17 batch.active_window | train_window_complete |
| L045 | O17 weights.theta → O09 weights.theta | micro_after_update |
| L046 | O17 weights.pending → O29 weights.pending | live_train |
| L047 | O28 fwd.bn_pending → O29 fwd.bn_pending | live_train |
| L048 | O14 loss.num_denom → O29 loss.num_denom | live_train |
| L049 | O29 weights.theta → O28 weights.theta | next_batch |
| L050 | O29 weights.bn → O28 weights.bn | next_batch |
| L051 | O29 batch.epoch_summary → O30 batch.epoch_summary | always |
| L052 | O30 selection.val_rows → O19 selection.val_rows | always |
| L053 | O30 selection.calibration_rows → O25 selection.calibration_rows | before_test_lock_release |
| L054 | O19 selection.stop → O15 control.stop | stop_is_false |
| L055 | O19 selection.logs → O17 selection.logs | plateau_schedule |
| L056 | O21 loss.weighted_policy → O14 loss.weighted_policy | weighted_ce |
| L057 | O21 batch.sampler_config → O15 batch.sampler_config | weighted_sampler |
| L058 | O19 selection.best → O26 selection.best | always |
| L059 | O25 eval.policy → O26 eval.policy | freeze |
| L060 | O26 batch.plan → O15 control.resume_batch_plan | resume |
| L061 | O26 bundle.frozen → O22 bundle.frozen | always |
| L062 | O26 bundle.fingerprint → O22 bundle.fingerprint | always |
| L063 | O26 bundle.test_lock → O22 bundle.test_lock | always |
| L064 | O22 eval.test_rows → O23 eval.test_rows | always |
| L065 | O22 eval.test_rows → O24 eval.test_rows | always |
| L066 | O22 eval.test_rows → O25 eval.test_rows | post_test |
| L067 | O23 eval.matrix → O24 eval.matrix | always |

### Kavramsal bağlantılar

CE ilişkileri kaynak kavram grafiğinin oklarıdır. CE028/029 val geri beslemesi, CE036 val-fit karar politikası, CE037 val metrik girdisi, CE039 yeni çalışma geri beslemesidir.

| Kimlik | Yön | İlişki |
|---|---|---|
| CE001 | C01 → C02 | specifies |
| CE002 | C01 → C03 | specifies |
| CE003 | C02 → C03 | data_flow |
| CE004 | C03 → C04 | data_flow |
| CE005 | C04 → C05 | constrains |
| CE006 | C04 → C06 | constrains |
| CE007 | C06 → C05 | data_flow |
| CE008 | C07 → C08 | data_flow |
| CE009 | C08 → C12 | part_of |
| CE010 | C09 → C11 | data_flow |
| CE011 | C11 → C08 | data_flow |
| CE012 | C08 → C10 | data_flow |
| CE013 | C10 → C07 | data_flow |
| CE014 | C09 → C12 | part_of |
| CE015 | C10 → C12 | part_of |
| CE016 | C13 → C12 | initializes |
| CE017 | C12 → C14 | data_flow |
| CE018 | C03 → C14 | data_flow |
| CE019 | C05 → C15 | data_flow |
| CE020 | C15 → C12 | data_flow |
| CE021 | C14 → C16 | feedback |
| CE022 | C16 → C17 | data_flow |
| CE023 | C17 → C12 | feedback |
| CE024 | C15 → C11 | constrains |
| CE025 | C18 → C15 | modifies |
| CE026 | C18 → C14 | modifies |
| CE027 | C15 → C19 | data_flow |
| CE028 | C19 → C17 | feedback |
| CE029 | C19 → C18 | feedback |
| CE030 | C19 → C22 | data_flow |
| CE031 | C20 → C12 | alternative |
| CE032 | C21 → C14 | modifies |
| CE033 | C21 → C15 | modifies |
| CE034 | C22 → C23 | data_flow |
| CE035 | C22 → C25 | data_flow |
| CE036 | C25 → C22 | feedback |
| CE037 | C23 → C19 | data_flow |
| CE038 | C23 → C24 | data_flow |
| CE039 | C24 → C02 | feedback |
| CE040 | C26 → C15 | constrains |
| CE041 | C26 → C22 | constrains |
| CE042 | B01 → C15 | context |
| CE043 | B02 → C22 | context |
| CE044 | B03 → C24 | context |
| CE045 | B04 → C01 | context |
| CE046 | X01 → C16 | excluded_detail |
| CE047 | X02 → C09 | excluded_detail |
| CE048 | X03 → C12 | excluded_detail |

### Durumlar, olaylar ve parametreler

Q/E tablosu kaynak makinenin indeksidir. E13/Q02–Q08 salt okunur görünüm, E14 epoch sınırı kaydet/restore ve E15 yeni dal başlangıcıdır.

| Durum | Geçişler ve koşullar |
|---|---|
| **Q00** Senaryo seçimi | E01 → Q01 (Gerekli girdiler eksik) / E01 → Q02 (Fixture/analitik hazır veya canlı girdiler bağlı) |
| **Q01** Girdi bekliyor | E02 → Q02 (Tüm zorunlu girdiler doğrulandı) / E01 → Q01 (Başka senaryonun girdisi eksik) / E01 → Q02 (Başka senaryo hazır) |
| **Q02** Hazır | E03 → Q03 (Eğitim/analitik/dataset adımı) / E10 → Q06 (S13 bağımsız replay ve eşlenmiş sabit protokol) / E10 → Q04 (S10 epoch fixture başlat) |
| **Q03** İşlem veya eğitim yürütülüyor | E03 → Q03 (Sırada adım var) / E04 → Q03 (Optimizer transaction tamamlandı) / E05 → Q04 (Canlı epoch tamamlandı) / E03 → Q08 (Yerel senaryo tamamlandı) / E11 → Q02 (Yeni branch doğrulandı) |
| **Q04** Val ve model seçimi | E06 → Q03 (Devam ve daha fazla epoch var) / E06 → Q05 (Durdur veya azami epoch tamamlandı) |
| **Q05** Seçilen checkpoint, kilide hazır | E12 → Q05 (Val calibration ve eşik taslağı) / E07 → Q06 (Model ve protokol fingerprint eşleşiyor) |
| **Q06** Kilitli protokol, test erişimi açık | E08 → Q07 (Dondurulmuş state denetimi başarılı) |
| **Q07** Test geçişi | E09 → Q08 (Tahminler ve digest doğrulandı) |
| **Q08** Sonuç incelemesi | E11 → Q02 (Analitik/val değişkeniyle yeni branch veya yeni protokol) / E01 → Q01 (Başka senaryonun girdisi eksik) / E01 → Q02 (Başka senaryo hazır) |

| Olay | Kaynak tetikleyici ve işlemler |
|---|---|
| **E01** Senaryo yükle | ui_scenario_select · — |
| **E02** Girdi bağla | user_supplied_input · O02, O03, O04, O20, O31 |
| **E03** Tek adım veya sonraki işlem | ui_step_or_play_tick · O01, O02, O03, O04, O05, O06, O07, O08, O09, O10, O11, O12, O13, O14, O15, O16, O17, O18, O20, O21, O24, O25, O27, O28, O29, O31 |
| **E04** Optimizer commit | engine_accumulation_ready · O17, O29 |
| **E05** Epoch tamamlandı | engine_batch_plan_exhausted · O29, O30 |
| **E06** Validation tamamlandı | engine_validation_complete · O19, O26 |
| **E07** Protokolü dondur | ui_or_scenario_protocol_commit · O26 |
| **E08** Kilitli testi çalıştır | ui_test_request · O22 |
| **E09** Test raporu tamamlandı | engine_all_test_rows_ready · O23, O24, O25 |
| **E10** Protokol fixture’ını oynat | ui_fixture_play · O19, O26 |
| **E11** Parametre veya deneme dalını değiştir | ui_parameter_edit · — |
| **E12** Val kalibrasyonu / eşik önerisi | ui_validation_calibration · O25 |
| **E13** Geçmiş/sayı inceleme | ui_timeline_seek_or_select · — |
| **E14** Checkpoint kaydet veya sürdür | ui_checkpoint_control · O26, O15 |
| **E15** Sıfırlama | ui_reset · — |

Explore ve genel görünümdeki 3B işaretler aynı sahnenin 21 bölümüne erişir. Olay adresleri eğitim ve gözlem sınırlarını korur. E02 bağlı veri, E04 commit, E05 epoch sınırı, E06 val seçimi ve E09 rapor yayını üzerinden izlenir. Q00 Scenie girişidir. İstemci geçersiz veya eksik girdiyi Q01 ile gösterir. Kaynağın ayrıntıları ve tarayıcı kanıtı [PROGRESS.md](PROGRESS.md#nihai-sistem-doğrulaması) içinde.

| Parametre | Etkilenen işlemler | Düzenlenebilirlik |
|---|---|---|
| CONV_STRIDE | O09, O10, O12, O28 | new_branch |
| CONV_PADDING | O09, O10, O12, O28 | new_branch |
| CONV_DILATION | O09, O10, O12, O28 | new_branch |
| CONV_GROUPS | O09, O12, O28 | new_branch |
| POOL_KIND | O10, O12, O28 | new_branch |
| ACTIVATION | O08, O12, O13, O28 | new_branch |
| BN_MODE | O11 | analytic_or_runtime_owned |
| BN_MOMENTUM | O11, O28 | new_branch |
| FLIP_PROBABILITY | O06, O31 | new_branch |
| BRIGHTNESS_RANGE | O06 | new_branch |
| BATCH_SIZE | O15, O27, O29 | new_branch |
| ACCUMULATION | O15, O16, O17, O29 | new_branch |
| OPTIMIZER | O13, O17, O29 | new_branch |
| LEARNING_RATE | O17, O29 | new_branch |
| WEIGHT_DECAY | O17, O29 | new_branch |
| SCHEDULER | O17, O19 | new_branch |
| DROPOUT | O18, O16 | new_branch |
| LABEL_SMOOTHING | O18, O14, O16 | new_branch |
| IMBALANCE | O21, O15, O14 | new_branch |
| MIN_DELTA | O19 | before_protocol_freeze |
| PATIENCE | O19 | before_protocol_freeze |
| TEMPERATURE | O25, O26, O22 | before_protocol_freeze_or_separate_demo |
| REJECT_THRESHOLD | O25, O26, O22 | before_protocol_freeze_or_separate_demo |
| OVR_THRESHOLD | O23 | visual_probe_only |
| SEED | O04, O06, O13, O15, O24, O26 | new_branch |

## Kapsam odağı

26 A kavramı, 26 mekanizma, 14 senaryo, 31 işlem, 67 çalışma zamanı bağı, 48 kavramsal bağ, 9 durum, 15 olay, 25 parametre ve 6 görsel gereksinim listelendi. B01–B04 ve X01–X03 sınırları yukarıda. technical.md içindeki R01–R31 bağları kaynak paketinde korunur.

## Nihai doğrulama · çalışma zamanı bağları

| Kapsam | Çalışan karşılık ve doğrulama | Sınır |
|---|---|---|
| CE001–CE048 · B01–B04 · X01–X03 | **Teknik bağlantılar → Kavram ilişkileri** ilgili bölümden kaynak CE adresi, iki kavram ve ilişkiyi açar. Arşiv eşitliği ve görünüm erişimi test edildi. B bağlamları ve X kapsam sınırları aynı inceleyicide okunabilir. | CE satırları kavramsal bağı ve kapsam sınırını gösterir. |
| O01–O31 · L001–L067 | **Teknik bağlantılar** kaynak/ hedef portu ve özgün kapı koşulunu gösterir. Bölümler arası ok ve bölüm geçişi 3B sahneye bağlıdır. Tek bölüm içindeki portlar seçilen mekanizma ayrıntısında okunur. Arşiv ve görünüm indeksinde 67 bağ mevcut. | Ok sözleşmedeki yolu gösterir. Tüketici hesaplar kendi Q durumu, deney kolu ve sürüm denetimini uygular. |
| E07–E09 · L064–L067 | E09 sonrasında immutable rapor parmak iziyle yayımlanır. O23 ve O25 bağlama anındaki raporu okur. O24 eski seçili O23 hücresinin parmak izini kullanır. Tarihsel kareler özgün bölme ve dosya sürümünden çözülür. | S10/S13 ve CPU QA pariteleri denetlendi. Saha karşılığı AÇ01. |
| V01–V02 · S01–S06 | Grup bölme, RGB, pencere/aktivasyon/pooling ve BN probu ayrı motor testlerinde ZIP sonuçlarıyla kıyaslandı. Kamera odağı atomik hesap adımı tüketmez. | Fiziksel veri üzerinde köken ve ayrım kabulü G22’ye bağlı. |
| V03 · S07–S09/S12 | Kayıp, gradyan, optimizer ve baştan ileri hesap ayrı fazlar. S07 CE 1,613432646 → 1,041775708. ZIP sayıları, sonlu fark, sabit maskeler ve optimizer transaction test edildi. | Canlı CPU sabit sürümlü eğitim reçetesi kullanır. Analitik ayarlar ayrı dallardır. |
| V04 · S10/S11/S14 | S10 epoch 3 seçimi ve epoch 5 stop, checkpoint resume, iki ResNet18 fazı ve testte sıfır mutasyon doğrulandı. | Onaylı saha verisiyle aynı test protokolünde scratch/transfer kıyası bekliyor. |
| V05 · S13 | Matris, seçili beş pul→somun kaydı, grup bootstrap, PR/ROC, ECE ve coverage. NLL ve top-k aşırı logit regresyonu eklendi. | Raporlar kendi analitik, temsili veya yerel kaynak etiketini taşır. |
| V06 · Ortak sahne | Beş yükseltilmiş platform, 21 bölüm etiketi ve derinlikli yön okları genel görünümde. Yakında etkin istasyonun büyütülmüş ayrıntısı. Sol seçim ve yörünge dönüşü, sağ kaydırma, yakınlaştırma, dikey/yatay hareket ve ekrandaki kamera paneli. [Kamera regresyonu](tests/browser/camera.mjs) 3B etiket seçimini, gerçek kamera hareketini, odak kurallarını ve duraklatılmış hesap sürümünü doğrular. | Farklı donanımlarda kare hızı ölçümü açık. |

Arşiv eşitliği ve ilişkilerin arayüze erişimi [kaynak ve denetim testleri](tests/final-audit.test.mjs) ile programa bağlıdır. Görünüm ve normal giriş denetimi [Chromium testi](tests/browser/system.mjs) üzerinden tekrar çalıştırılabilir.

## Bölümler arasında süreç sürekliliği

| Kaynak bağı | 3B görünüm ve durum | Kabul |
|---|---|---|
| S01 · O03/O04/O15 · L004/L005/L007/L016 · V01/V06 | Köken → fiziksel grup split’i → train planı → yerel RGB kapısı. | Aynı manifestten üretilen plan izlenir. Analitik kotada yerel kare kapısı kapalı kalır. |
| S02/S06 · O05/O27/O28/O07/O14 · L017/L027/L028/L031/L038 · V02/V06 | NCHW arayüzü ve aynı örnek kimliği. Katman adımında önceki ve sonraki tensör yüzeyleri, gerçek filtre çarpımı ve MaxPool kazananı. | Her katmanın girdisi öncekinin aynı tensör nesnesi. BN → ReLU → pooling sırası, üç blok, GAP, logit, etiketsiz karar ve kaynak geçersizliği sınanır. |
| S07 · L029/L031/L033/L038/L039/L043/L045 · V03/V06 | Konvolüsyon → ReLU → GAP → logit → CE → backward → optimizer → yeni ileri geçiş. | Geri geçiş aynı aktivasyon/GAP cache’ini okur. Yeni θ ile aynı girdide CE 1,6134 → 1,0418. |
| S10/S13 · L058/L061–L065/L067 · V04/V05 | Epoch seçimi → protokol dondurma → kilitli test → matris hücresi → aynı raporun hata kayıtları. | E07/E08 olmadan sonraki aktarım kapalıdır. Metrik ve hata dilimi aynı test parmak izine bağlanır. |
| S11/S14 ve alternatif incelemeler | ResNet18, canlı CPU, bağımsız resume ve kalibrasyon kendi girişlerinden açılır. | Saha kıyası için G22/G23 koşulları sürer. |
| V01/V02/V06 · L004/L007/L016/L017/L038 | Veri hazırlığı soldan sağa sıralanır. RGB çıkışı, ileri geçiş platformundaki CNN’e yükselen hacimli okla bağlanır. Topoloji içinde bloklar ve başlık arasındaki yön ile etkin katmanın giriş ve çıkış bağları görünür. | [Yerleşim regresyonu](tests/flow.test.mjs) ilk sıranın teknik akışını, 3B okların kaynak ve hedef platform sınırlarını ve kaynak kimliklerini doğrular. L038, topolojideki O07 başlığının logit çıkışını gösterir. |
| V03–V06 · L039/L045/L058/L061/L064/L067/L066 | Eğitim geri dönüşleri ile değerlendirme bağlantıları farklı platform ve renkte. Kesikli hat geri dönüş, protokol kapısı veya test sonrası dalı gösterir. Bir aktarımda bölümün 3B taşıyıcısı ilgili hattı izler. | [Yerleşim testi](tests/flow.test.mjs) kapıların gösterimini, [tarayıcı akış testi](tests/browser/flow.mjs) gerçek aktarım izinlerini ve rapor kimliğini sınar. |
| V01/V02/V06 · S02 · M05 · O31/O06/O05/O27 · L017 | [RGB galerisi](scenes/simlearn-cnn/world/rgb-view.js) kaynak, dönüşüm ve resize/dolgu yüzeylerini gerçek piksellerinden çizer. Seçili piksel üç sayısal kanala ayrılır. Yayınlanan örnek ve üç NCHW kanalı model girişine bağlanır. | [Motor ve kaynak testi](tests/flow.test.mjs) aynı O27 tensörünü ve yayımlanan görselin revizyonunu doğrular. S02 analitik kare, yerel akış yetkili dosya gerektirir. |
| V02/V03/V06 · S06/S07 · M07–M12 · O07/O08/O09/O10/O11/O28 · L038 | [CNN yakın görünümü](scenes/simlearn-cnn/world/cnn-trace-view.js) gerçek özellik yüzeyleri ve seçili hesap düğümünü açar. [Karar sahnesi](scenes/simlearn-cnn/world/decision-trace-view.js) aynı örneğin logitlerini softmax ve sınıf çıkışına bağlar. O08 bağımsız görünümü seçili giriş, küresel kapı ve çıkışı gösterir. | [Dört rotalı tarayıcı testi](tests/browser/flow.mjs) şekil, işlem sırası, kaynak kimliği, etiketsiz karar, S07 güncellemesi ve kilitleri doğrular. Dal ağırlıkları ve test erişimi hesap motoruna aittir. |

[Kaynak ve durum testleri](tests/flow.test.mjs) · [Tarayıcı akış testi](tests/browser/flow.mjs)
