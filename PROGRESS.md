# SimLearn · Geliştirme kaydı

Güncelleme · 03.12.2026

## Aşama durumu

| Durum | Aşama | Kanıt veya koşul |
|---|---|---|
| Tamamlandı | Planlama | Araştırmanın beş dosyası incelendi, Scenie altyapısı doğrulandı, G01–G23 ile kapsam, kabul ve sonraki çalışma usulü kaydedildi. |
| Tamamlandı | G01 | S04/O09 gerçek konvolüsyon, ortak 3B sahne, kamera, adım ve dal altyapısı. Sayısal, CLI ve tarayıcı kabulleri geçti. |
| Tamamlandı | G02 | S01/O01–O03 görev, kaynak, etiket kalitesi ve ortak 3B gözlem. Sayısal, CLI ve donanım hızlandırmalı tarayıcı kabulleri geçti. |
| Tamamlandı | G03 | S01/O04 gruplu bölme, sızıntı kapısı ve sürümlü çıkış. Sayısal, CLI ve tarayıcı kabulleri geçti. |
| Tamamlandı | G04 | S02 RGB, O31 dosya/EXIF, O06 train artırma, O05 geometri ve CHW, O27 NCHW. Sayısal, CLI ve tarayıcı kabulleri geçti. |
| Tamamlandı | G05 | S03/S04/S06/S07 için O07 affine ve logit, O08 aktivasyon ve eğim, O13 başlatma. Motor, CLI ve tarayıcı kabulü geçti. |
| Tamamlandı | G06 | O10 max, average, GAP, yerel geri dağıtım ve O12 alıcı alan hesabı. S04/S06/S07, motor, CLI ve tarayıcı kabulleri geçti. |
| Tamamlandı | G07 | O11 train/eval, GroupNorm, ayrı running adayı, 3B sahne ve L027→L028. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G08 | S06 O12 topoloji, O28 backbone, sürümlü O27/O13 ve GAP/cache. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G09 | O14 stabil CE, reduction, etiketsiz karar ve sürümlü S07 L038/L039. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G10 | O16 ters geçiş, gradyan katkısı, sürümlü L039/L043, freeze ve clip. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G11 | O17 optimizer, LR planları ve L045 sonrası S07 ikinci ileri geçişi. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G12 | O15/O27 batch hattı, O18 düzenlileştirme ve O29 atomik transaction. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G13 | S12/O21 dengesizlik, ağırlıklı CE, replacement sampler ve focal probu. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G14 | O23 S13 confusion, pay/payda, top-k/NLL ve bağımsız OvR. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G15 | O30 dondurulmuş val yürütümü, O19 seçim ve early stop. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G16 | S14/O26 atomik checkpoint, E14 restore, L060 sampler planı ve ayrı çıkarım şeması. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G17 | O25 temperature fit, reliability/ECE, coverage ve L059 val politika taslağı. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G18 | O26 protokol fingerprint'i, O22 etiketsiz çıkarım, kilitli S10/S13 replay ve O23/O25 raporu. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G19 | O24 hata kayıtları, kamera/ışık/grup dilimleri ve bootstrap. Motor, CLI ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G20 | PyTorch CPU scratch CNN, Scenie köprüsü, atomik çalışma ve kilitli test. Motor, CLI, CPU ve Chromium etkileşim kabulü geçti. |
| Tamamlandı | G21 | ResNet18 resmi ağırlık, 3B plan, iki transfer fazı ve ortak CPU val/test. Motor, CLI, CPU referans ve Chromium etkileşim kabulü geçti. |
| Engelli | G22 | G20 hazır. AÇ01 onaylı gerçek parça görüntüleri, etiket, metadata ve bağımsız gruplar gerekir. |
| Engelli | G23 | G21 ve resmi ağırlık doğrulaması hazır. AÇ01 hedef veri ve aynı protokolde G22 scratch koşusu gerekir. |

[SimLearn · Hata dilimleri ve grup belirsizliği](http://127.0.0.1:3471/?scene=simlearn-cnn&mode=errors), kilitli test ve diğer mekanizmalarla aynı Scenie sahnesindedir. Proje dizininden `npm start` ile açılır.

## Kararlar

- Araştırma, özgün ZIP içinde saklanır. SHA-256 `F005ECB360C2C497C1798A55B9988E42A26F5F5018CE4B15FDFAE4C17C5049DC`. Paket kapsamı A/B/C, 1–3 derinlik ve kimlikleriyle [COVERAGE.md](COVERAGE.md) içinde işlenmiştir.
- Tek serbest dolaşımlı, üç boyutlu `scenes/simlearn-cnn` planlandı. Veri, backbone, ters geçiş, seçim ve ölçüm bağlantıları gerçek koşullu portlardan türeyecek. İlk hesap S04 O09 konvolüsyon ve pencere izi.
- Küçük örneklerde Float64 JS, canlı koşularda yerel PyTorch CPU ve ortak iz sözleşmesi planlandı. Aynı köken köprüsü Scenie'nin yerel HTTP erişim modeline dayanıyor. Scratch ve transfer veri/ağırlık kabulü ayrı son aşamalardır.
- Scenie play/pause ve render yaşam döngüsü kullanılır. Özel kamera ve tek adım, hız, restart, snapshot ve dal yönetimi sahne sorumluluğudur.

## Gerçekleştirilen kontroller

### Araştırma

- ZIP CRC ve beş dosyanın UTF-8/JSON okunması başarılı. Harici veri, resim veya ağırlık arşivde yok.
- M↔S ve M↔O karşılıklı bağlantıları, C/CE, Q/E, O/L portları, V ve parametre referansları, technical.md anchor'ları ve yapılandırılmış senaryo JSON pointer'ları doğrulandı. O15'in iki harici kontrol portu kaynakta opsiyonel. S02/S12'de C04 bağlamsal.
- Read-only Python/NumPy çapraz hesap. S04'ün dört tam konvolüsyon matrisi, S05 BN affine/running örneği, S07'nin ileri geçişi, dLogits/dh/dZ/dK/db/dW/dc/dX, bütün SGD sonrası parametreleri ve yeniden forward değerleri eşleşti. S08 Adam/AdamW moment adımları ve sonuçları eşleşti.
- S13'ün 100 satırının tamamı S01 test örnek kimlikleri, protokol/weights kimliği, softmax ve güven yönünden doğrulandı. Matris, accuracy .80 ve macro-F1 .766394 satırlardan yeniden hesaplandı.
- Plan kapsamı 26 A kavramı, 26 mekanizma, 14 senaryo, 31 işlem, 67 çalışma zamanı bağlantısı, 48 kavramsal bağlantı, 9 durum, 15 olay, 25 parametre ve 6 görsel gereksinim için kaynak kimliği, aşama/port ve test izini içerir.
- Son kapsam denetiminde 23 benzersiz aşamanın kabul alanları ve önceki aşamalara giden bağımlılıkları, kaynak kimliklerinin tabloda tekil bulunması, tekrarlı senaryo işlem sıralarının korunması ve yerel bağlantılar doğrulandı. ZIP hash'i korundu, proje köküne dört planlama belgesi eklendi.

### Scenie altyapısı

- Node.js `v24.20.0`, npm `11.19.0`, Scenie `0.1.2`, Three.js `0.186.1`. Windows Scenie config, SimLearn çalışma alanını gösteriyor. Yeniden kurulum/config değişikliği gerekli değildi.
- Yerel beceri ve resmi depo/README, geliştirici becerisi, paket sürümü, yükleyici, SceneHost, olay/kısayol, sunucu ve validator kaynakları incelendi. Theory örneği parametre/grafik, homework varsayılan kamera/zaman ve showcase özel kamera/host zaman ayrımını gösteriyor. Yerel dokuz örnek dosyasının tamamı kurulu paketle byte düzeyinde eşleşti. Üst deponun dokuz dosyasından sekizi satır sonu normalizasyonuyla eşleşiyor. Showcase model atfı kurulu sürümde `grok-4.5-high`, incelenen ana dalda `grok-4.6-high`.
- `scenie.cmd list` üç örneği, `scenie.cmd validate` üç başarılı sonucu verdi. `scenie show --no-open` ile geçici loopback HTTP kontrolünde ana viewer, /api/scenes ve örnek modülü 200 döndü. Modül Scenie parametre preamble'ı ile sunuldu. Geçici süreç kapatıldı. Bu kontrol uygulama sahnesi veya tarayıcıdaki WebGL görüntü testi değildir.
- Python 3.12.10, NumPy ve Pillow bulundu. Bu Python yorumlayıcısında torch ve torchvision bulunmadı. Standart Torch ağırlık cache konumunda ResNet18 bulunmadı. Donanım listesi alındı, GPU çalışma zamanı ölçülmedi.

### G01 · Uygulama ve kabul kanıtı

- **Motor ve sözleşme** · `node --test tests/g01.test.mjs` sonucu 11/11. ZIP üye hash'leri, dört Z dizisi, S04 ilk hücrede `−2 + 0 + 0.5 = −1.5`, padding/atlama koordinatları, groups=2 yalıtımı, 1×1 karışım, asimetrik stride, eksik giriş, geçersiz eksen/grup, tekrar komutu, E11/E13/E15 ve L029 tam çıktı sınırı doğrulandı.
- **Scenie** · `scenie.cmd validate` SimLearn ve üç mevcut örnek için başarılı. Kitaplıktan lineer cebir örneğine gidildiğinde SimLearn kontrolleri kaldırıldı. SimLearn yeniden açıldığında tek kontrol grubu ve temiz S04 dalı oluşturuldu.
- **Tarayıcı** · Windows'ta Codex iç tarayıcısında 1920×1080 ve 1366×768 genel/yakın görüntüler incelendi ve oturumda ekran görüntüleri alındı. S04 adım 13'te sonuç −1.5, adım 5'te `X[1,1] 2 × K[1,1] −1 = −2` görüldü. 3B çıktı seçimi ve geçmiş imleci işlem kimliğini değiştirmedi. Sürükle, zoom, klavye N, G/F/Home ve kamera sıfırlama duraklamada hesap durumunu korudu. Geçersiz dilation Q01 açtı ve tek adımı engelledi. Yeniden başlatma açık dalı arkada bırakarak varsayılan parametreleri ve sıfırıncı adımı yükledi.
- **Oynatma** · Tarayıcıda beş hazır dalın ilk hücresi doğrulandı. Stride 2, 26 adım ve iki hücreyle Q08'e ulaştı. Son hücre her iki hızda da 1.5. Gözlenen bitiş 1× için 6,11 sn, 4× için 1,63 sn. Bu ölçüm tarayıcı etkileşimi süresini içerir.
- **Kare örneklemesi** · 120 karelik yerel ölçümde 1920×1080 genel görünüm ortalama 7,08 ms / p95 7,2 ms ve yakın 7,24 ms / p95 10,2 ms. 1366×768 yakın örneği ortalama 7,07 ms / p95 7,5 ms. İlk sürümün yakın görünümü yaklaşık 30 FPS ölçüldü. Nihai uygulama instanced hücre ve katman başına metin dokusuyla çizim çağrılarını azalttı. Sayılar bu cihaz ve tarayıcı ayarlarına aittir.

### G02 · Uygulama ve kabul kanıtı

- **Motor** · `node --test tests/*.test.mjs` sonucu 18/18. G01 testleri tekrar geçti. G02 testleri kaynak kota reçetesini, M01–M03 karar ve sınırlarını, kanonik tam kopya ve yakın bağ uçlarını, eksik veya yanlış girdiyi, O03 son yayın sınırını ve eski dalın salt okunurluğunu doğruladı.
- **Scenie ve tarayıcı** · `scenie.cmd validate` tüm dört sahne için başarılı. Chromium 155 / Playwright ile S01 başlatıldı, O01–O03 izleri oynatıldı ve duraklatıldı. S01 sonucu 13 adımda 100 grup / 1.000 kota kaydı. RAW-001 inceleme, RAW-002 ret, RAW-003 hakem kararıyla sınıf 2 ve one-hot `[0,0,1]`. Kolona tıklama, örnek seçimi, filtre, P07 ↔ P12 probu, geçmiş ve iki mekanizma arasında snapshot korunması doğrulandı. Yerel test PNG'si açıldı, kanalları ve SHA-256 değeri çözüldü, kayıt kabul edildi ve önizleme gösterildi. Uçtan uca denemede tarayıcı hatası görülmedi.
- **Görsel kanıt** · [1366×768 genel görünüm](tests/evidence/g02-genel.png), [1920×1080 hakem geçişi](tests/evidence/g02-hakem.png) ve [1366×768 karar incelemesi](tests/evidence/g02-karar.png). S01 görüntüleri arşivde olmadığı için kolonlar kayıt temsili olarak çizilir.
- **Kare örneklemesi** · NVIDIA RTX 3050 Ti Laptop GPU, ANGLE/D3D11. S01 yakın görünümde 120 karelik örnekleme 1920×1080 ve 1366×768 için 60 FPS, ortalama 16,67 ms ve p95 17,8 ms. SwiftShader yazılım yolunda 1366×768 yakın görünüm yaklaşık 13,5 FPS ölçüldü. Donanım testi GPU hızlandırmasıyla yapıldı.
- **Aşama sınırı** · P07 ↔ P12 grup probu ve kota kaynak kimliği G02 çıkışı olarak hazırlandı. Atama ve sızıntı denetimi G03 kaydında yer alır.

### G03 · Uygulama ve kabul kanıtı

- **Motor** · `node --test tests/*.test.mjs` 29/29. Kaynak S01 kotaları 70/20/10 fiziksel grup ve sırasıyla 350/210/140, 100/60/40, 50/30/20 sınıf örneği olarak eşleşti. Bileşen kesişimi ve train-fit dışı örnek sayısı 0. P07 ↔ P12 ve kare bazlı denemede sızıntı çıkışı kapattı. Geçişli kenar, seed ve giriş sırası, eksik port veya metadata, sınırı aşan bileşen, kamera/saha ve zamansal holdout, ayrık CV ve val kalibrasyonu sınandı.
- **Scenie ve tarayıcı** · Dört sahne `scenie.cmd validate` doğrulamasını geçti. Chromium 155 / Playwright ile S01 normal girişinden açıldı. O04 oynatma, duraklatma, tek adım, geçmiş, fit/augmentation izni, test kilidi, iki P07/P12 dalı, CV ve eksik zaman alanı denetlendi. G02’nin yayımladığı manifest yeniden gruplandı ve G01’de −1.5 referansı tekrar görüldü. Yerel sentetik QA manifestinde kamera ve zaman holdout'u ikişer test bileşeni ayırdı. Tarayıcı hatası görülmedi.
- **Görsel kanıt** · [1920×1080 kaynak kotası](tests/evidence/g03-kotalar.png), [1366×768 sızıntı probu](tests/evidence/g03-sizinti.png), [1366×768 ortak sahne](tests/evidence/g03-genel.png). Yakın görünümde NVIDIA RTX 3050 Ti Laptop GPU ve ANGLE/D3D11 ile her iki çözünürlükte 120 kare örneği yaklaşık 60 FPS verdi.
- **Sonraki bağlantı** · L008 üyelik, train-fit izin listesi ve korunmuş kaynak snapshot kimliğini G04 girişine sunar. Gerçek görüntü ve augmentation doğrulaması G04 aşama kapsamındadır.

### G04 · Uygulama ve kabul kanıtı

- **Motor** · `node --test tests/*.test.mjs` 37/37. Yeni sekiz test kaynak ZIP'ten S02 probunu, 24→135 ve [141,70,255] dönüşümünü, 160×100→64×40 ve pad [0,12,0,12] ile CHW/NCHW şeklini karşılaştırdı. 25 ağırlıklı gerçek tap, bağımsız 4→2 rasyonel oracle, EXIF 1–8 koordinatları, half-up, minimum 1, sağ/alt pad, epsilon, guard ve farklı batch şekli sınandı. `triangle-centers-v1` ve `mulberry32-v1` sürümleri kullanılır.
- **Scenie ve tarayıcı** · `scenie.cmd validate scenes/simlearn-cnn` ve çalışma alanındaki dört sahnenin `scenie.cmd validate` doğrulaması geçti. V01/V06 ve E01/E03/E11/E13/E15 için Chromium / Playwright'ta normal giriş, oynatma, duraklatma, 1×/4×, tek adım, yeniden başlatma, geçmiş, raycast ve koordinat seçimi, yakın/genel kamera, yörünge, zoom, hareket, pad ve filtre sayfalaması denetlendi. Kamera ve seçim snapshot kimliğini korudu. Esnetme, merkez kırpma, etiket koruyan crop ve sınırı kesen crop reddi görüldü.
- **Yerel entegrasyon** · Sekiz QA JPEG/PNG dosyası G02 manifestine bağlandı ve G03 kamera holdout'u yayımlandı. O31 EXIF 6 için 96×60→60×96 ve Pillow referansında doğrulanan RGB [9,16,208] probunu gösterdi. O05 sadece dört train üyesinden kanal başına 16.384 deterministik piksel kullandı. O27 iki örnekte [2,3,64,64] ve hizalı hedefler yayımladı. Val sıfır augment çekilişiyle yürüdü. Test kilidi ve G01 S04 −1.5 regresyonu korundu. Tarayıcı hatası görülmedi.
- **Görsel kanıt** · [1920×1080 filtre izi](tests/evidence/g04-filtre-izi.png), [1920×1080 NCHW](tests/evidence/g04-nchw.png), [1366×768 yakın](tests/evidence/g04-nchw-1366.png), [1366×768 genel](tests/evidence/g04-genel.png) ve [yerel iki örnekli batch](tests/evidence/g04-yerel.png). NVIDIA RTX 3050 Ti ve ANGLE/D3D11 üzerinde 120 kare örneklemesi yakın 1920×1080 için 60 FPS / p95 17,8 ms, yakın 1366×768 için 60 FPS / p95 17,7 ms, genel 1366×768 için 59,5 FPS / p95 18,3 ms.
- **Aşama sınırı** · O27 RGB batch portu model tüketimi için hazır. Üretim parçası fotoğrafları kaynak ZIP'te bulunmadığı için S02 analitik, tarayıcı dosyaları QA üretimidir. Güvenilir nesne sınırı bulunmayan yerel train crop kapalıdır. S09 canlı eğitim, S11 transfer ve protokol sonrası test kendi aşamalarını bekler.

### G05 · Uygulama ve kabul kanıtı

- **Motor** · `node --test tests/*.test.mjs` 43/43. Altı G05 testi ZIP oracle'ıyla S03 affine [0.8,0.2,0.3] → 1.3 + (−0.1) → 1.2, dört aktivasyon tablosu, sıfır türevleri, sigmoid doygunluğu, S04 ReLU haritası ve maske, S07 h=[2.125,0.75] ve logits=[0.45,−0.3375,0.2625], S06 fan ve 23.891 parametreyi doğruladı. Şekil, taşma, seed tekrar edilebilirliği, katman izolasyonu, histogram kütlesi, sıfır simetri, BN ve optimizer başlangıcı, restore/preload kimlik koruması ve eksik portlar sınandı.
- **Scenie** · `scenie.cmd validate scenes/simlearn-cnn` ve dört sahnelik `scenie.cmd validate` geçti. Node 24.20.0 ve Scenie 0.1.2 kullanıldı.
- **Tarayıcı ve entegrasyon** · Chromium / Playwright, NVIDIA RTX 3050 Ti ve ANGLE/D3D11. V02/V06 ve E01/E03/E11/E13/E15 için oynatma, duraklatma, 1×/4×, tek adım, geçmiş, yeni dal, düz hareket, yörünge, zoom, mekanizma odağı ve kamera sıfırlama sınandı. 3B raycast negatif ReLU hücresini ve kapalı gradyanı açtı. S04 G01 çıkışı tamamlanana kadar O08 bekledi, tamamlanınca gerçek snapshot aktarıldı. Kaynak reseti eski O08 çıkışını geçersiz kıldı. G04 NCHW [1,3,64,64] regresyonu geçti. Tarayıcı hatası görülmedi.
- **Görsel kanıt** · [1920×1080 nöron ve eğriler](tests/evidence/g05-noron.png), [1920×1080 ReLU maskesi](tests/evidence/g05-relu.png), [1366×768 sınıf başlığı](tests/evidence/g05-baslik.png), [1366×768 başlatma](tests/evidence/g05-baslatma.png) ve [1366×768 genel](tests/evidence/g05-genel.png). Yakın görünümde iki çözünürlükte 120 kare örneği yaklaşık 60 FPS.
- **Aşama sınırı** · O07, O08 ve O13 sürümlü çıkış sözleşmelerini yayımlar. O11 BatchNorm portu G07'yi, O20 ve O26 gerçek ağırlık yükleme akışları kendi aşamalarını bekler. S07 başlığı başlangıç ağırlıklarıyla çalışır. İkinci ağırlık sürümü G10/G11 hesaplarına bağlıdır.

### G06 · Uygulama ve kabul kanıtı

- **Motor** · `node --test tests/*.test.mjs` 50/50. Yedi yeni test S04 kaynak ReLU→Max/GAP çıktılarını ve ilk row-major kazanan indekslerini, valid-count padding, boş pencere, negatif max, örnek/kanal izolasyonu, örtüşen scatter-add, L032 iki cache'li geri geçiş, stride conv ve maliyet karşılaştırmasını sınadı. S06 altı katmanda r=[3,4,8,10,18,22], j=[1,2,2,4,4,8], köşe 225/484 ve iç hücre 484/484. Seyrek dilated destek, geçersiz shape ve E03 atomik yayın doğrulandı.
- **Scenie** · `scenie.cmd validate scenes/simlearn-cnn` ve dört sahnelik `scenie.cmd validate` geçti.
- **Tarayıcı ve entegrasyon** · Chromium / Playwright ile V02/V06 ve E01/E03/E11/E13/E15. Başlat, 1×/4×, tek adım, duraklatma, geçmiş, odak, genel görünüm, yörünge, zoom, düz hareket ve kamera sıfırlama denetlendi. 3B çıkış ve RF hücrelerine tıklama snapshot'ı korudu. Average paydası, boş pencere uyarısı, dilation 2, scatter ve iki maliyet kıyası görüldü. G01→G05→G06 hattında gerçek yayın revizyonu kullanıldı. G05 reseti bağlı O10 çıkışını geçersiz kıldı. S07 GAP→O07 hattı [0.45,−0.3375,0.2625] üretti. Tarayıcı hatası görülmedi.
- **Görsel kanıt** · [1920×1080 Max ve eşitlik](tests/evidence/g06-max.png), [1920×1080 geri dağıtım](tests/evidence/g06-gradyan.png), [1920×1080 alıcı alan](tests/evidence/g06-alici-alan.png), [1366×768 stride kıyası](tests/evidence/g06-stride.png), [1366×768 başlık maliyeti](tests/evidence/g06-maliyet.png) ve [1366×768 genel](tests/evidence/g06-genel.png). RTX 3050 Ti ile 120 karelik yakın RF ve genel görünüm ölçümleri yaklaşık 60 FPS.
- **Aşama sınırı** · O10 pooling/GAP ve yerel geri dağıtım hazır. S06 alıcı alanı geometrik katman desteğidir. O12’nin tam topolojisi, O28 backbone yürütümü ve uçtan uca gradyan kendi aşamalarındadır.

### G07 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 56/56. S05/C11/M11/O11 train girdisi [1,3,5,7], μ=4, vᵦ=5, vᵤ=20/3, dört normalize/affine değer ve running [0,1]→[.4,1.5666666667] ZIP ile 1e−9 toleransta eşleşti. Eval x=3→3.6158383574050466 ve sıfır buffer yazımı. Sonlu farkla dX/dγ, eval giriş türevi, n=1, GroupNorm izolasyonu, geçersiz şekil/epsilon/momentum ve tekrar komutu sınandı.
- **Scenie** · Node 24.22.3, Scenie 0.1.2. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti. Araştırma ZIP SHA-256 değeri korundu.
- **Tarayıcı ve bağlantılar** · Chromium 156 / Playwright, normal girişten BatchNorm ve Explore. V02/V06, E01/E03/E11/E13/E15 için tek adım, hız, oynat/duraklat, restart, 3B hücre seçimi, geçmiş, genel/yakın, zoom, yörünge ve kamera sıfırlama denendi. S05 running adayı ve eval değeri, tek değer reddi ve iki gruplu seçenek görüldü. O09 tamamlanınca L027 yayımlanan [1,2,2,2] tensörü aldı. O08, L028 üzerinden O11 snapshot'ını ve aynı şekli gösterdi. O09 reseti hem O11 hem O08 portunu geçersiz kıldı. Tarayıcı hatası görülmedi.
- **Görsel kanıt** · [1366×768 train ve running](tests/evidence/g07-train.png), [1920×1080 sabit eval türevi](tests/evidence/g07-eval.png), [1366×768 genel görünüm](tests/evidence/g07-genel.png) ve [L027/L028 bağlı yayın](tests/evidence/g07-portlar.png). 120 kare örneklemesinde Debian Chromium / SwiftShader ile 1366×768 yakın 6,4 FPS (p95 294,4 ms), genel 10,0 FPS (p95 167,6 ms), 1920×1080 yakın 3,3 FPS (p95 538,1 ms). Bulut ortamında GPU aygıtı yoktu. Donanım hızlandırmalı 30–60 FPS hedefi bu ortamda doğrulanamadı.
- **Aşama sınırı** · S05 eşli moddaki eval, train adayını sabit okur. Eval-only başlangıç buffer'ını kullanır. Açık türev probu tek çıktı hücresine dy uygular. O11 Q08, affine tensörü ve train buffer adayını ayrı yayımlar. Canlı BN commit sahibi G12/O29'dur.

### G08 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 60/60. S06/C12/M12/O12 için [16,32,32], [32,16,16], [64,8,8], 23.891 parametre ve 11.206.848 conv/dense MAC. Standart/ayrılabilir 18.432/2.336 ağırlık, residual [1.3,−1.5], 1×1 projection ve uyumsuz şekil doğrulandı. İlk pooling G08 kıyasında 2. bloğa taşındı. 128×128 planın conv MAC'i dört katına çıktı. O09 tam tensör ve pencere reduction'ları aynı sıralamayı kullanıyor.
- **O28 ve Scenie** · O27 N=2, merkez-tap bağımsız oracle ile 64×64 eval, GAP [2,64], üç logit ve BN digest sabit. S02 O27 ve O13 bağlı sürümleri, eksik/uyumsuz port, test kilidi, ayrılabilir O13, immutable train adayı, tekrar E03 ve seçim/geçmişte sıfır yayın mutasyonu sınandı. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright, V02/V06 ve E01/E03/E11/E13/E15. Normal giriş, plan, residual, ertelenmiş downsampling, 3B raycast ve kanal seçimi, RF izi, yakın/genel, hız, Play/Pause, tek adım, geçmiş, restart ve kamera sınandı. O27/O13 yayımlanınca S02 kaynak karesiyle eval GAP [1,64] ve O07 logits [−1.6997341687,−0.2191645416,2.5198865674]. O27 reseti bağlı O28 çıkışını kapattı. Tarayıcı hatası görülmedi.
- **Görsel kanıt** · [1366×768 topoloji](tests/evidence/g08-topoloji.png), [residual](tests/evidence/g08-residual.png), [1920×1080 ileri geçiş](tests/evidence/g08-forward.png) ve [genel](tests/evidence/g08-genel.png). Debian Chromium / SwiftShader 120 karede 1366×768 yakın 5,6 FPS (p95 338,7 ms), genel 11,4 FPS (p95 157,4 ms), 1920×1080 yakın 2,7 FPS (p95 645,2 ms). Bulut ortamında donanım hızlandırmalı hedef doğrulanamadı.
- **Aşama sınırı** · L034 için GAP ve L040 için eğitim cache'i bağlı sürümü taşır. G08 analitik O07 başlığı GAP'i okur, G12 O18/O29 eğitim akışı daha sonra bağlanır. S09/S11 canlı girdileri AÇ01/AÇ02 kapsamındadır.

### G09 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 66/66. C14/M14/O14 S07 ZIP oracle'ı, p_y=.199202646965, CE=1.613432645943, sınıf 0 ve [.437826464913,−.800797353035,.362970888122]. Hard/soft/weighted CE için merkezi fark, none/sum/mean, max-shift, underflow altında CE=2.000, eşit sınıfta ID 0, etiketsiz karar ve yanlış şekil/hedef/softmax türü guard'ı sınandı. S12 kaynak unreduced [.3,1.2] ile weighted .942857142857 ve ölçekler [2/7,5/7].
- **Scenie ve bağlantı** · `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti. L038 yayımlanan O07 logitlerini tüketir. G08 S02 forward başlığı yetkili hedef sunmadığında etiketsiz karar doğrulandı. Q08 L039 yalnız etiketli train dalında, O07 ağırlık ve snapshot kimliğine bağlı yayımlanır. Sürüm değişikliği ve tekrar komutu denetlendi.
- **Tarayıcı** · Chromium 156 / Playwright V03/V06 ve E01/E03/E11/E13/E15. Normal giriş, tek adım, 3B raycast ile sınıf seçimi, soft hedef ve ağırlık guard'ı, büyük logit tie, S12 reduction, 4× oynatma, duraklatma, geçmiş/kamera ve bağlı O07 reseti denetlendi. [1366×768 S07 gradyanı](tests/evidence/g09-gradyan.png), [S12 reduction](tests/evidence/g09-reduction.png), [genel](tests/evidence/g09-genel.png) ve [1920×1080 L038/L039](tests/evidence/g09-port.png).
- **Kare örneklemesi** · Debian Chromium / SwiftShader, 120 kare ile 1366×768 yakın 5,6 FPS (p95 392,6 ms), genel 6,4 FPS (p95 393,7 ms). Eşzamanlı tarayıcı kontrolleri sırasında 1920×1080 yakın ölçümü 1,6 FPS (p95 1.216,8 ms). Bulut ortamında GPU aygıtı yoktu. Donanım hızlandırmalı performans hedefi açık.
- **Aşama sınırı** · L039 ters geçiş girdisidir. O16 G10, optimizer ve güncel ağırlıkla ikinci ileri geçiş G11, canlı kabul G22/G23 aşamalarındadır.

### G10 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 71/71. C16/M16/O16, S07 ZIP oracle'ındaki dLogits/dW/dc/dh/dZ/dK/db/dX ile 1e−9 içinde eşleşti. K/W/b/c/X için bağımsız merkezi fark, max tie, padding kesisi, residual/projection ve dropout yerel türevi doğrulandı. S07 dK[0,0,0,0] dört pencere ile [0,.091025,.091025,.182051] → .364101588.
- **Portlar ve CLI** · L039/L041 aynı forward/θ sürümünü gerektirir. O28 train L040, GAP/Max/BN cache, separable conv ve BN affine türevlerini verdi. Eval, eksik cache veya farklı sürüm Q01. Freeze, K/b güncellemesini kapatırken dX zincirini korudu. Global clip .25 ve tekrar E03 sınandı. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright ile V03/V06, E01/E03/E11/E13/E15. Tek adım, 3B katkı seçimi, NCHW scatter, freeze/clip, yakın/genel ve kamera, hız, oynat/duraklat, geçmiş, O14 yayını→O16→L043 ve O14 reseti. [1366×768 katkılar](tests/evidence/g10-katkilar.png), [genel](tests/evidence/g10-genel.png) ve [1920×1080 bağlı L043](tests/evidence/g10-port.png). Tarayıcı hatası görülmedi. 120 kare SwiftShader örneği 1366×768 yakın 5,7 FPS (p95 355,9 ms), genel 10,7 FPS (p95 147,1 ms). GPU hedefi bu ortamda doğrulanamadı.
- **Aşama sınırı** · O16 gradyan üretir. Ağırlık durumu ve ikinci ileri geçiş G11, canlı dropout/batch transaction G12, transfer koşuları G21/G23 kapsamındadır.

### G11 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 76/76. C17/M17/O17 S08 sabit g zinciri SGD [.96,.94], Momentum [.96,.904], Adam [.9000000025,.8067820416] ve AdamW [.8900000025,.7878820415]. Üç kuadratik LR izi, an düzeltmesi, gruplu decay, freeze, atomik aday, duplicate ve eski gradyan reddi sınandı.
- **L043/L045 ve CLI** · S07 K/b/W/c, Z/A/h, yeni logits ve olasılıklar ZIP ile 1e−9 içinde eşleşti. K[0,0,0,0]→.9635898412, W[1,0]→−.1298305625. Aynı girdide CE 1.6134326459→1.0417757081 ve sınıf 0→1. L045 commit kimliği sonraki iz adımlarında sabit. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright ile V03/V06, E01/E03/E11/E13/E15. S08 AdamW anları, SGD 3B seçimi, η=2.1 işaret değişimi, S10 val epoch 5'te plateau LR=.05, O16 yayını→taslak→commit→yeniden forward→CE, geçmiş, reset ve stale port denetlendi. [1366×768 optimizer anları](tests/evidence/g11-anlar.png), [plateau](tests/evidence/g11-plateau.png), [genel](tests/evidence/g11-genel.png) ve [1920×1080 ikinci forward/CE](tests/evidence/g11-sonra.png). Tarayıcı hatası görülmedi. 120 kare SwiftShader örneği 1366×768 yakın 5,4 FPS (p95 310,6 ms), genel 7,8 FPS (p95 229,2 ms). GPU hedefi bu ortamda doğrulanamadı.
- **Aşama sınırı** · S10 plateau probu temsili val CE kaydını kullanır. Epoch seçimi G15, canlı optimizer taslağı ve ortak BN/optimizer/global-step commit'i G12/O29'dadır.

### G12 · Uygulama ve kabul kanıtı

- **O15/O27** · `npm test` 81/81. C15/M15, S09 700 train, 32 batch, 22 optimizer adımı ve son batch 28. Seed, epoch, ters girdi sırası, drop-last, kısmi pencere ve resume doğrulandı. L016 ile aynı O04 split, örnek adresi, sıra ve hedefler yerel QA RGB dosya çözümlemesiyle O27 NCHW'ye taşındı. Kaynak sürümü değişince port kapandı.
- **O18/O29** · S09 dropout [2,−4,1]→[4,0,2], eval kimliği, sıfır eval RNG ve [.033333,.933333,.033333] hedefi. S09 .60/.90 ve N=32/28, pay 44,4 ve payda 60 ile .74. Weighted çift mikro, BN önceki sürümü, son kısa pencere, hatalı LR sonrası aynı mikrodan retry ve tek BN/optimizer/global-step commit sınandı. O28 GAP ile O18→O07→O14 bağlı eval izi ve S07 analitik θ commit'i doğrulandı. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright V03/V06 ve E01/E03/E11/E13/E15. Normal giriş, 3B batch seçimi, genel/yakın, hız, oynat/duraklat, geçmiş, O04→O15→O27, S09 train/eval maskesi, S10 temsili curve ve başarısız O29 adayından tek commit görüldü. S01 görüntüleri bağlı olmadığından O27, gerekli dosyayı açıkça bekledi. [1366×768 batch](tests/evidence/g12-batch.png), [dropout](tests/evidence/g12-dropout.png), [train/val eğrisi](tests/evidence/g12-egri.png), [genel](tests/evidence/g12-genel.png) ve [1920×1080 O29 commit](tests/evidence/g12-commit.png). SwiftShader 120 kare örneği 1366×768 yakın 5,7 FPS (p95 421,2 ms), genel 7,8 FPS (p95 289,1 ms). GPU hedefi açık.
- **Aşama sınırı** · O29 işlem sözleşmesi ve analitik S07 commit'i hazır. Canlı mikro yürütme ve üretim görüntüsü AÇ01/G20/G22, resume tam durum dosyası G16 ve S10 val seçimi G15 kapsamındadır.

### G13 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 86/86. C21/M21/O21 ve S12 için 350/210/140 → [2/3,10/9,5/3], CE=2.2/(7/3)=.942857142857 ve [2/7,5/7]. Seed 17 ile 700 replacement çekimi, beklenen [233.333,233.333,233.333], gerçekleşen [235,230,235] ve 274 tekrar. Fixture örnek adresleri analitik. O04 yolu fiziksel grup sayısı ve tekrar desteğini gerçek üyelikten alır.
- **Portlar ve CLI** · L056 ağırlıklı CE ve L057→O15→O27 aynı train split sürümüne bağlıdır. O27, aynı fiziksel örneğin tekrarını ayrı çekiliş kimliğiyle taşıdı. Ters giriş sırası, sıfır sınıf desteği, seed farkı, val/test hariç tutma ve birlikte weighting/sampling guard'ı doğrulandı. Focal γ=0, α=1 CE ile eşleşti. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright, V03/V06 ve E01/E03/E11/E13/E15. S12 ağırlık/gradient factor, focal aynı p, L056→O14, O04 üyeliğiyle gerçek replacement histogramı, L057→O15 ve reset sonrası stale port. Sınıf seçimi, tek adım, 4× playback, kamera/zoom ve genel/yakın denetlendi. [1366×768 ağırlık](tests/evidence/g13-agirlik.png), [focal](tests/evidence/g13-focal.png), [genel](tests/evidence/g13-genel.png) ve [1920×1080 örnekleme](tests/evidence/g13-ornekleme.png). SwiftShader 120 kare 1366×768 yakın 5,8 FPS (p95 312 ms), genel 9,9 FPS (p95 172,5 ms). Donanım hızlandırmalı hedef açık.
- **Aşama sınırı** · Focal tanı probudur. Val metrik kıyası G14/G15, doğal val üzerinde kalibrasyon G17 ve canlı train/test kabulü G22'de ele alınır.

### G14 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 90/90. C23/M23/O23, S13'ün 100 temsili kaydı aynı S01 test üyeliği ve 10 grupla doğrulandı. Matris [[46,3,1],[6,21,3],[2,5,13]], accuracy .80, macro-F1 .766394164699, balanced .756666666667 ve weighted F1 .796407554882. Her sınıfın pay/payda oranı, micro/macro, top-k/NLL/Brier, sıfır payda ve eksik skor sınandı.
- **OvR ve CLI** · Pul bağımsız OvR probunda .50→[2,1,1,2], .75→[1,1,2,2] (TP/FP/FN/TN). AP .755555555556 ve ROC-AUC .666666666667. Eşit skorlar tek adım, AUC tie yarım puan ve tek sınıf tanımsız. E13 eşik seçimi ve geçmiş ana confusion raporunu veya protokol kimliğini değiştirmedi. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright, V05/V06 ve E01/E03/E11/E13/E15. Matris ve pul→somun beş satır, hücre raycast'i, sınıf oranı, top-k ve seçili kayıt. OvR eşiği, PR/ROC, 4× oynatma, geçmişte orijinal matris, genel/yakın, kamera ve reset denetlendi. [1366×768 confusion](tests/evidence/g14-matris.png), [genel](tests/evidence/g14-genel.png) ve [1920×1080 PR/ROC](tests/evidence/g14-ovr.png). 120 kare SwiftShader örneği yakın 9,2 FPS (p95 193,1 ms), genel 10,0 FPS (p95 186,8 ms). GPU hedefi açık.
- **Aşama sınırı** · O23 temsili girişle çalışır. G15 val yolu, G18 kilitli O22→O23 ve G19 L067 hücre/dilim incelemesi kendi aşamalarındadır.

### G15 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 95/95. C19/M19, O30 tam selection üyeliğinde eval/no-grad CE ve macro-F1, çoğunluk baseline, ayrı kalibrasyon grubu, eksik/yetkisiz kayıt ve test kilidi. θ/BN/optimizer gösterimi ve bağımsız en iyi snapshot değişmedi. Tek değişkenli aday kıyası ile min_delta tie ve eksik epoch guard'ı sınandı.
- **S10 ve portlar** · E10/Q04 temsili replay'de epoch 3, macro-F1 .78, `fixture-epoch-3`. Epoch 5'te sayaç 2, E06 ve Q05. L052 seçim, L053 ayrı kalibrasyon, L054 aynı split stop ve L055 val CE plateau akışı sınandı. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright, V04/V06, E01/E03/E06/E10/E11/E13/E15. 3B epoch raycast'i, seçili snapshot, kilit, 4× replay, geçmiş, kamera, eksik val portu ve O19→O17 plateau bağlantısı. [1366×768 epoch 3](tests/evidence/g15-secim.png), [genel](tests/evidence/g15-genel.png) ve [1920×1080 epoch 5 duruşu](tests/evidence/g15-dur.png). Tarayıcı hatası görülmedi. 120 kare SwiftShader yakın 6,4 FPS (p95 400,6 ms) ve genel 9,7 FPS (p95 203,1 ms). GPU hedefi açık.
- **Aşama sınırı** · S10 skorları temsili replay'dir. O30 sayısal val motoru QA verisiyle yürütüldü. O26 kalıcı checkpoint ve G18 test kilidi açılışı ayrı aşamalardır.

### G16 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 101/101. C26/M26/O26, S14 epoch 3/step 66 checkpoint'inden epoch 4/step 67 üretir. θ, Adam m/v ve sayaç, BN running, batch ID, global step ve sonraki RNG tam eşleşir. Ayrı sampler ve augmentation imleçleriyle 11 alan eşleşti. AdamW, kaynak reçetesi ve bağımsız float64 formülle 1e−12 toleransında doğrulandı. Batch ID'leri analitik S14 geometrisine aittir.
- **Dosya ve portlar** · E14/L060, canonical JSON SHA-256, kesilme ve digest farkı, dataset/split/reçete/ortam uyumsuzluğu, epoch içi kayıt, negatif running varyans, eski veya kapanmış import reddi. Ayrı çıkarım şeması θ/BN/politika ve kapalı test kilidini taşır. L058 O19 seçimi okundu. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright, V04/V06 ve E01/E03/E11/E13/E14/E15. JSON indirme, kesilmiş dosya ve inference yükleme reddi, geçerli restore, raycast ve alan seçimi, 4× oynatma, kamera ve geçmişin korunması doğrulandı. [1366×768 iki iz](tests/evidence/g16-devam.png), [dosya](tests/evidence/g16-dosya.png), [genel](tests/evidence/g16-genel.png) ve [1920×1080 çıkarım](tests/evidence/g16-cikarim.png). 120 kare SwiftShader yakın 5,5 FPS (p95 348,8 ms), genel 8,0 FPS (p95 229,2 ms). GPU hedefi açık.
- **Aşama sınırı** · S14 checkpoint analitik epoch durumudur. Üretim reçetesine ait veri ve runtime G20/G22'de doğrulanır. G17 politika taslağı, G18 S10 paket ve test yetkilendirmesi ayrı aşamalardır.

### G17 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 106/106. C25/M25/O25, z=[2,1,0] logitlerinde T=1→2 argmax 0. S13 güven kovalarında .65↔.5 ve .85↔1, ECE .15. τ .75 için 2/4 coverage, 2/2 kabul doğruluğu. Eşiklik, boş kova ve sıfır kabul doğrulandı.
- **Val ve portlar** · E12 Q05/O30 L053, gerçek O30 sayısal QA çıktısı ve ayrık calibration grubuyla sınandı. Analitik iç minimum T=2/log(6), kaynak log-T aralığı ve 1e−8 duruş kuralı, T=1 tie, sabit tam argmax, NLL/Brier, yanlış test/selection kaynağının reddi ve L059 frozen paket sözleşmesi doğrulandı. Varsayılan val kova kenarları [0,.2,.4,.6,.8,1] olarak taslakla sürümleniyor. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright, V05/V06 ve E01/E03/E11/E12/E13. T ve sınıf seçimi, iki kova ve kimlikli confidence satırları, τ=.75 ve τ=1, eksik val Q01, genel/yakın görünüm, kamera, 4× oynatma ve geçmiş. [1366×768 temperature](tests/evidence/g17-temperature.png), [genel](tests/evidence/g17-genel.png), [1920×1080 reliability](tests/evidence/g17-guven.png). 120 kare SwiftShader yakın 6,8 FPS (p95 433,4 ms), genel 10,2 FPS (p95 139,5 ms). GPU hedefi açık.
- **Aşama sınırı** · S13 hedefi bağımsız analitik probdur. Val fit otomatik QA'da izinli O30 satırlarıyla yürütüldü. Sahaya ait val girdisi ve G18 L066 dondurulmuş test raporu kendi koşullarına bağlıdır.

### G18 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 112/112. C22/M22/M26, E07/Q06, E08/Q07, E09/Q08 ve E10. S10 epoch 3 ve S13 standalone aynı fingerprint, sıra ve 100 kayıt. S01 anahtarları, kaynak p/confidence ve .80 accuracy birebir. Digest önce/sonra eşit, 0 update. O26 yanlış SHA, kapalı test, farklı split ve değiştirilmiş üyelik reddi. O22 karar öncesi etiket ve uyumsuz kare reddi, ayrı kabul metriği ve tam argmax desteği. QA RGB ile gerçek eval, O31→O05→O27→O28→O18→O07→O14 ve Float64 değerleri.
- **Portlar ve doğrulama** · L058/L061/L062/L063, L064 O23 aynı matris ve pul→somun beş kayıt, L066 O25 aynı sabit T/τ. L065 test satırlarını G19'a yayımlar. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright, V04–V06 ve E07–E10/E13. Başlangıç kilidi, E07 açılışı, S13/S10 aynı fingerprint, karar öncesi etiket gizliliği, kimlik seçimi, 4× oynatma, kamera ve geçmiş. O23 hücresi ve O25 sabit politika bağlantısı açıldı. S02 kaynak geometrisinden üretilen yerel test PNG dosyası O31 ile okundu. [1366×768 kilit](tests/evidence/g18-kilit.png), [karar](tests/evidence/g18-karar.png), [genel](tests/evidence/g18-genel.png) ve [1920×1080 tek kare](tests/evidence/g18-tek-kare.png). 120 kare SwiftShader yakın 4,2 FPS (p95 420,5 ms), genel 6,6 FPS (p95 408,5 ms). GPU hedefi açık.
- **Aşama sınırı** · S10/S13 temsili test tekrarında gerçek model ağırlığı ve dış kare yok. Tek kare modeli S06 seed 17 analitik başlatma kullanır. Yetkili gerçek saha verisiyle canlı skor doğrulaması G22 kapsamında bekliyor.

### G19 · Uygulama ve kabul kanıtı

- **Motor** · `npm test` 117/117. C24/M24/CE038/CE039, L065/L067 ve O24. S13 pul→somun kaynak sırasındaki beş kayıt. Tam test 100 kare/10 grup ve 20 hata. Kamera B, 50 kare/9 grup ve iki pul→somun kaydı. Bilinmeyen metadata, güven sınırı ve boş dilim doğrulandı.
- **Bootstrap** · Seed 17 ve 1.000 grup replacement ile accuracy aralığı [.69,.90], 1.000 geçerli, 0 tanımsız ve 150 eksik sınıflı tekrar. İlk çekilişte tekrar edilen gruplarla 100 kare ve .76 accuracy. Bağımsız sayım ve doğrusal yüzdelik eşleşti. Pul recall desteği yokken tanımsız tekrar sayımı, aynı grubun tüm karelerinin iki kez katkısı ve matris-only reddi sınandı.
- **Tarayıcı** · Chromium 156 / Playwright, V05/V06 ve E01/E03/E11/E13/E15. Eksik L065/L067, seçilen örnek ve çekim koşulu, sıra 1 ve 1000, kamera B filtresi, yeni taslak, 4× hız, genel/yakın ve geçmiş. [1366×768 bootstrap](tests/evidence/g19-bootstrap.png), [genel](tests/evidence/g19-genel.png) ve [1920×1080 dilim](tests/evidence/g19-dilim.png). Yerleşim kontrolü sırasında 120 kare SwiftShader yakın 3,4 FPS (p95 792,8 ms), genel 8,1 FPS (p95 208,3 ms). GPU hedefi açık.
- **Bağ ve sınır** · E11 ayrı çekim taslağı oluşturur ve yeni değerlendirme protokolünü gerektirir. Kilitli test fingerprint'i, matris ve tahminler değişmedi. Temsili kayıtlar için gerçek kare bağlı değildir. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.

### G20 · Uygulama ve kabul kanıtı

- **Motor ve ortam** · `npm test` 117/117. `npm run test:live` 4/4, Python 3.12.14, PyTorch 2.8.0+cpu, Pillow 11.3.0, float32, tek iş parçacığı ve deterministik CPU. S02 geometrisinin PNG QA örnekleriyle 64×64 train-only fit, JS referans kanal ortalaması mutlak 1e−4, O09 bağımsız çarpım toplamı mutlak 2e−6. Train→val→resume→test fiilen çalıştı.
- **Durum ve portlar** · E03/E05/E06 ve O29 ayrı prepare/commit, idempotent commit, eski/yanlış token reddi, son batch, aynı next sampler/augmentation/AdamW/BN trace. E14 checkpoint SHA ve tam sözleşme denetimi. E07/E08/E09 kilit, eğitimin dışındaki gerçek etiket eşlemesi, 0 update, sabit digest, L064/L066 raporları. Ayrık grup, hash, timeout ve iptal/retry denetlendi. `npm run validate -- scenes/simlearn-cnn` ve dört sahnelik `npm run validate` geçti.
- **Tarayıcı** · Chromium 156 / Playwright, 1366×768 ve 1920×1080. Analitik QA PNG alımı, O05 train fit, duraklatmada hazırlanan adımın aynı snapshot’ta kalması, ayrı O29 commit, katman ve pencere operandı, val, JSON indirme, E14, E07/E08/E09 ve O23 bağlandı. Servissiz giriş canlı eksikliği bildirdi ve analitik sahne açıldı. [CPU eğitim](tests/evidence/g20-train.png), [genel](tests/evidence/g20-genel.png), [val](tests/evidence/g20-validation.png) ve [test](tests/evidence/g20-test.png). 120 kare SwiftShader yakın 4,7 FPS (p95 502,7 ms), genel 6,6 FPS (p95 282,9 ms). GPU hedefi açık.
- **Aşama sınırı** · QA girdileri analitik kökenlidir. Bağlı holdout yolu beklenen manifest ve yerel kareleri doğrular. Gerçek saha veri, cihaz ve test skoru kabulü G22'de AÇ01 sağlandığında yapılır.

### G21 · Uygulama ve kabul kanıtı

- **Plan ve motor** · `npm test` 120/120. C20/M20/O20, S11, L021–L024, V04/V06. Stem ve residual stage şekilleri 64×56×56 → 128×28×28 → 256×14×14 → 512×7×7. Resmi Torchvision CPU 0.23.0+cpu, 256→224 tensor transform paritesi birebir. Torchvision forward paritesi rtol 1e−6 ve atol 1e−7. SHA-256 `f37072fd47e89c5e827621c5baffa7500819f7896bbacec160b1a16c560e07ec`.
- **Faz ve durum** · `python tests/live/transfer.py` 3/3. Resmi ağırlıkla analitik QA Faz 1 head 1.539, η .001. Faz 2 layer4 non-BN ek 8.388.608, η .0001. Head optimizer digest'i geçişte aynı kaldı. BN affine/buffer ve erken katmanlar iki fazda değişmedi. Layer4 Faz 2'de güncellendi. Ortak O29/O30/O19/O26/O22; kilitli test 0 update ve eşit digest. Eksik ve yanlış SHA-256 dosya reddi. Scratch CPU regresyonu ve Scenie doğrulaması geçti.
- **Tarayıcı** · Chromium 156 / Playwright, V04/V06 ve E11/E13. Ağırlıksız 3B plan, residual/projeksiyon ve katman seçimi, ayrı plan fazı, resmi SHA, gerçek CPU Faz 1/Faz 2, aşama sonrası adayın görünmesi ve kilitli test. [1366×768 residual](tests/evidence/g21-residual.png), [genel](tests/evidence/g21-genel.png), [1920×1080 faz planı](tests/evidence/g21-fazlar.png) ve [CPU](tests/evidence/g21-cpu.png). 120 kare SwiftShader yakın 9,4 FPS (p95 189,8 ms), genel 9,4 FPS (p95 140,5 ms). GPU hedefi açık.
- **Aşama sınırı** · Resmi ağırlık çalışma ortamında doğrulandı ve depoya eklenmedi. Analitik QA sayıları hedef saha performansı değildir. Gerçek scratch ve transfer kıyası AÇ01 ile aynı G22/G23 değerlendirme protokolüne bağlı.

### Explore ve oynatma düzeltmesi

- **Giriş ve gezinme** · Scenie 0.1.2 Explore kartı yalnız O09 açıklamasını gösteriyordu. **Bölüme git** seçicisi mevcut 21 mekanizmayı odaklar. Bölüm geçişi görünüm komutudur. Chromium / Playwright ile 1366×768 genel ve yakın görünüm, tüm seçenekler, aynı seçimi yineleme, 1920×1080 ResNet18 doğrudan girişi ve duraklatılmış S04 snapshot’ına dönüş doğrulandı. V02/V06. 1920×1080 pencerede 1600×1080 yakın sahne, 120 karede 100,4 FPS (p95 34,9 ms). Tarayıcı hatası görülmedi.
- **Adım ve bağlantılar** · E03/E11/E13/E15 ile tek adım düğmesi, N, Play/Pause, 4× hız, stride değişikliği, geçmiş ve yeniden başlatma denetlendi. S04/O09 8 çıkış yayımladı. O08 eksik L029 ile Q01 gösterdi ve O09 tamamlandıktan sonra deney ayarı yeniden uygulanınca `S04-002/104` NCHW girdisini okudu. S07/O17 E04 ağırlık yayını sonrası CE 1,6134 → 1,0418 ve sınıf 0 → 1 görüldü.
- **Komut ve regresyon** · Kurulu Scenie `update` CLI komutunu tanımıyor. Sahne dosyaları değiştiğinde tarayıcı yenilenir. Motorun `update(t, dt)` oynatma yolu tarayıcıda çalıştı. `scenie validate scenes/simlearn-cnn`, `npm run validate` ve `npm test` 120/120 geçti.

### Veri kökeni oynatma regresyonu

- **Neden ve düzeltme** · S01/O01–O03 otomatik oynatması, süre tablosunda nöron deneyine ait `frame.config.experiment` alanını okumaya çalışınca duruyordu. Bu okuma artık yalnız nöron görünümünde yapılıyor. Tek adım E03 yolunu ayrı yürütür.
- **Tarayıcı** · Chromium / Playwright. 1366×768 Explore girişinde S01’in 0–13 adımları sıralı ilerledi ve O03 toplam 1.000 kabul kaydı yayımladı. 1× yaklaşık 8,5 s, 4× yaklaşık 2,4 s. E13 geçmişte Play ilerlemedi, **Günceli izle** son snapshot’a döndü. Kamera sıfırlama aynı snapshot’ı korudu, E15 yeni denemeyi 0/13’te açtı. L004/L005 ile tamamlanmış O03 manifesti O04’e bağlandı ve 70/20/10 bölmesinde 700 train-fit kaydı görüldü. S04/O09 Play ile 8 çıkış yayımladı. 1920×1080 doğrudan S01 girişinde yakın görünüm ve yayım doğrulandı. 1600×1080 sahne alanında 120 karede 144 FPS (p95 7,2 ms). Tarayıcı hatası görülmedi. V01/V06.
- **Regresyon** · `npm test` 120/120, `scenie validate scenes/simlearn-cnn` ve `npm run validate` geçti.

### Nihai sistem doğrulaması

03.12.2026 · Kullanıcının `fe93c46` düzeltmeleri temel alındı. `CNN_Teknik_Arastirma_ve_SimStep.zip` SHA-256 `f005ecb360c2c497c1798a55b9988e42a26f5f5018ce4b15fdfae4c17c5049dc`. `technical.md`, kavramlar, mekanizmalar, senaryolar ve çalışma sözleşmesi yeniden incelendi. 26 A kavramı, 26 mekanizma, 14 senaryo, 31 işlem, 67 çalışma bağı, 48 kavram bağı, 9 durum, 15 olay, 25 parametre ve V01–V06 izi [COVERAGE.md](COVERAGE.md) içinde. Sayısal oracle dosyaları saha sahnesine alınmadan testlerde arşivden okunur.

| Kontrol | Gerçekleştirilen doğrulama |
|---|---|
| Motor ve kaynak | `npm test` 126/126. Kaynak kimlikleri ve alan eşitliği, S04 dört Z haritası, S05 BN train/eval, S06 şekil/MAC, S07 ileri/geri ve commit sonrası CE, S08 optimizer, S10 epoch 3/5, S12 ağırlıklandırma, S13 metrikler ve S14 resume. O23 altında olasılık sıfıra yuvarlansa da NLL ve top-k gerçek log-olasılığı kullanır. |
| Durum ve bağlantılar | E02 girdi, E04 optimizer commit, ağırlık/gradyan/güncelleme adresleri, E05 epoch sınırı, E06 seçim ve E09 kilitli çıktı ayrı gözlenir. E11 yeni teknik dal açar. E13 kamera veya geçmiş incelemesi deney/satır kaynağını değiştirmez. L064/L066 test raporuna, L065/L067 seçilmiş matris hücresinin özgün parmak izine bağlanır. Eski split sürümünden kare çözümleme test edildi. |
| Scenie | Kurulu Scenie 0.1.2 sözleşmesinde tek sahne girişinde `scene.js`, `host.js` ve `metadata.json`, Scenie renderer ve oynatma döngüsü, host kamera ve `applyParams` davranışı karşılaştırıldı. `npm run validate` 4/4. |
| Chromium | Chromium 156 / Playwright 1.57.0. 21 bölümün genel ve yakın girişi. 960×720, 1366×768 ve 1920×1080 kontrolleri. Tek adım, Play/Pause ve 4×, başlatma, geçmiş, seçim, kamera sürükleme/yörünge/zoom/çeviri, reset ve teknik bağlantı. Sayfa/konsol/HTTP hatası görülmedi. Genel görünümdeki 3B BatchNorm işaretiyle giriş ve sayfa yenileme de denetlendi. BatchNorm, Pooling, Geri yayılım, Metrikler ve ResNet18 ayrıca döndürülüp yakınlaştırıldı. Hesap snapshot’ları korundu. |
| Uçtan uca ve animasyon | S01 köken oynatması ve P07/P12 sızıntı kapısı. L027 konvolüsyondan BatchNorm’a görünür. S07 O14→O16→O17 aynı girdide CE 1,6134→1,0418. S10 E07–E09 sonrası 80/100 ve sıfır güncelleme. Beş pul→somun kaydı ve O25 aynı rapora bağlı. Hareketli izlerde zaman, operand durumunun görsel tüketicisidir. Diğer mekanizmalar bir sonraki gerçek sayısal izi adımda gösterir. |
| CPU ve transfer | Python 3.12.14, torch 2.8.0+cpu, torchvision 0.23.0+cpu, float32. `npm run test:live` 4/4 ve `python tests/live/transfer.py` 3/3. Chromium analitik QA köprüsünde ayrı prepare/commit, val, kilit ve E09→L064. Resmi ResNet18 ağırlık SHA-256 doğrulandı. Torchvision paritesi rtol 1e−6, atol 1e−7. |
| Kalan kabul | G22 ve G23 gerçek parça fotoğrafı, onaylı etiket manifesti, çekim kökeni/izni ve bağımsız fiziksel holdout gelince doğrulanır. G23 aynı denetim protokolünden bir G22 scratch sonucu ister. Canlı CPU sabit sürümlü reçeteyle çalışır. O25 ayarlanabilir val politikası ayrı bağlantılı JS yolundadır. Saha skorları ve hedef GPU performansı ölçülmedi. |

Aynı Chromium/SwiftShader oturumunda 1046×768 sahne alanı ve 120 kareyle genel görünümde 9,7 → 16,2 FPS, p95 146,8 → 100,8 ms ölçüldü. BatchNorm odağında ortalama 6,2 FPS, p95 297,8 → 264,5 ms. Son sistem denemesinde genel görünüm 12,7 FPS ve p95 99,8 ms. Bu ölçüm yazılım WebGL ortamındaki karşılaştırmayı kaydeder.

[Genel 3B görünüm](tests/evidence/nihai-genel.png) · [L027 bağlantısı](tests/evidence/nihai-baglanti.png) · [G07 BatchNorm](tests/evidence/nihai-batchnorm.png) · [S10 kilitli test](tests/evidence/nihai-test.png) · [960×720 görünüm](tests/evidence/nihai-960.png) · [Tarayıcı test komutu](tests/browser/system.mjs).

### Uçtan uca süreç rotaları

03.12.2026 · Aynı 3B sahneye **Ana akış**, **Akışı başlat**, **Sonraki bölüme aktar** ve **Serbest incele** eklendi. Dört koridorda veri hazırlığı/ileri, katman ve öğrenme geri dönüşü, val/test/rapor ve yan dallar yer alır. Serbest gezinin yanı sıra yayın kapısı, sürüm, örnek kimliği ve giriş/işlem/çıkış okunur.

- **S02/S06 · L017/L027/L028/L031/L038** · O27 tensörü O28’e bağlanır. Conv, BN, ReLU ve pooling ayrı O adımlarında gerçek giriş/çıkış şekli ve kanal yüzeyini gösterir. GAP ve logitler aynı örneğe bağlı. Seçilen piksel resize örneklemiyle eşleştirildi. O14 etiketsiz kararı tamamlar.
- **S07 · L029/L031/L033/L038/L039/L043/L045** · Kaynak işaretçisindeki örnek konvolüsyon, aktivasyon, GAP ve logit boyunca izlenir. O16 aynı ileri geçiş cache’ini kullanır. O17 commit’inden sonra aynı girdide CE 1,6134 → 1,0418.
- **S01/S10 · V01/V04/V05/V06** · Manifest → aynı gruplu bölme → train planı. Yerel RGB için gerçek train kare kapısı. Val seçimi → E07/E08/E09 → aynı parmak izli test satırları, metrik ve hata kaydı. Bağımsız kalibrasyon ve transfer kendi bölgelerinde.
- **Doğrulama** · Node 129/129 ve Scenie 4/4. `npm run test:flow` ile Chromium’da dört rota, yayın kapıları ve aktarım kimlikleri. S02 gerçek kanal izinin ve S07 ileri/geri cache kimliğinin regresyon testleri eklendi. Sistem tarayıcı testinde 21 bölüm, 960/1366/1920 px, kamera ve yeniden açılış geçti. 1046×768 SwiftShader genel görünümünde 120 karede 12,2 FPS ölçüldü. G22/G23 saha onayı bekliyor.

[Genel akış](tests/evidence/akis-genel.png) · [CNN katman adımı](tests/evidence/akis-katman.png) · [Aynı karenin sınıf kararı](tests/evidence/akis-karar.png)

### Grafit 3B yerleşim ve okunabilirlik

03.12.2026 · Kullanıcının Three.js örneğindeki yönlü ışık, yüzey derinliği ve aydınlatılmış kenarlar görsel referans olarak kullanıldı. Ortam nötr grafit, akış vurguları kehribar, yeşim, erguvan ve açık yeşil. Farklı boyut ve yükseklikte beş platform, 21 bölüm işareti ve %14 büyütülmüş istasyon modelleri ortak 3B sahnede. Genel kamera alt kontrol panelinin üzerinde ilk iki platformun başlıklarını açık bırakır. İstasyon çerçeveleri birleşik geometri, kenar vurguları ve gölgeler `InstancedMesh` ile çizilir.

- **V01/V02/V06 · L004/L007/L016/L017/L038** · Veri kökeni → Gruplu bölme → Mini-batch → RGB ve tensör aynı platformda soldan sağa. RGB’den çıkan hacimli ok ileri geçiş platformuna yükselir. CNN’in blokları, başlığı ve etkin katmanın tensör yüzeyleri arasında yön okları vardır.
- **V03–V06 · L027/L028/L031/L039/L043/L045/L058/L061/L064/L066/L067** · Katman, güncelleme ve değerlendirme hatları model giriş ve çıkış sınırlarına dayanır. Eğitim geri dönüşü, test kapısı ve test sonrası kalibrasyon kesikli hatla gösterilir. Yayımlanmış aktarımın taşıyıcısı ilgili hattı izler. Kamera E13 ve görünüm animasyonu mevcut hesap imlecini korur.
- **Yerleşim ve görünüm** · Node yerleşim regresyonu platform sırasını, gerçek bağlantı uçlarını ve kapı biçimlerini sınar. 1366×768 genel çekimde bölüm etiketinden BatchNorm seçildi. 960×720 ve 1920×1080 genel görünümlerinde ön platform başlıklarının ve alt kontrollerin birbirini örtmediği kontrol edildi.
- **Komutlar** · `npm test` 130/130, `npm run validate` 4/4 ve `npm run test:flow` dört rota geçti. `npm run test:browser` 21 bölüm, farklı kamera açısı, 960/1366/1920 px, E11/E13, L027, yeniden açılış ve S01/S07/S10 geçişlerinde geçti. Chromium’da sayfa, konsol veya HTTP hatası görülmedi.
- **Kare hızı** · Aynı Chromium/SwiftShader oturumunda, 1046×768 sahne alanı ve 120 kareyle önceki sürüm `24c01b5` 13,9 FPS (p95 83,6 ms), grafit düzen 9,8 FPS (p95 131,6 ms). Ölçüm yazılım WebGL ortamına aittir. Donanım hızlandırmalı GPU ölçümü açık.

[Genel görünüm](tests/evidence/grafit-genel.png) · [CNN katman ayrıntısı](tests/evidence/grafit-cnn.png)

### Kareden CNN kararına 3B yakın görünüm

03.12.2026 · S02/S06 ana rotasının RGB, CNN ve karar sahneleri gerçek operandları gösteren derinlikli görünümler olarak düzenlendi. S07’de seçili aktivasyon ve Dense çıkışı için küresel düğümler kullanıldı. Koyu grafit üzerinde ışık, sayısal katkının işaretini ve hangi bağlantının etkin olduğunu gösterir.

- **V01 · O31/O06/O05/O27 · L017** · Kaynak kare, kadraj ve ışık işlemi, yeniden boyutlandırma/dolgu, seçili piksel ve R/G/B sayısal yüzeyleri görünür. Altı karelik batch sayfası, seçili örneği çerçeveler. L017 üç kanalın gerçek tensör yüzeyini taşır. CNN’in giriş önizlemesi O27 revizyonundan çözülür.
- **V02/V03 · O07/O08/O09/O10/O11/O28 · L038** · Yükselen özellik haritaları, gerçek hücrelerden alınmış 5 × 5’e kadar örneklem ve seçili hücrenin hesap düğümü görünür. Pencere çarpımları, BN istatistiği ve affine, ReLU’nun sıfırlaması, MaxPool kazananı, GAP ortalaması ve başlık aynı motor izinden beslenir. O14 aynı örneği ve logitleri ayrı girdiler olarak gösterir. S02 kararında pul için yaklaşık %92,65.
- **E03/E13 · V06** · Tek adımda hesap imleci bir kez ilerler. Duraklatılmış görünümde sinyal animasyonu ve kamera kendi sürelerinde işlemeye devam eder. Aktarım sırasında seçim indeksleri korunur. Yayımlanmış RGB önizlemesi aynı dalın revizyonundan çözülür, kaynak yeni dala geçince önceki O07/O14 portları geçersizleşir.
- **Doğrulama** · `npm test` 130/130, Scenie sahne doğrulaması, Chromium’da 21 bölüm ve dört uçtan uca rota. S02 fotoğraf, O09 ve karar görüntüleri normal girişten alındı. S07 ağırlık güncellemesi testi aynı girdide 1,6134 → 1,0418 kaybını doğruladı. Duraklatılmış CNN adımında 120 kare boyunca hesap sürümü sabit kaldı. Chromium/SwiftShader, 1046×768 sahne alanı, 120 kare · genel 9,7 FPS (p95 152,4 ms), O09 yakın görünümü 4,6 FPS (p95 334,6 ms). Donanım hızlandırmalı ölçüm açık.
- **Dar görünüm** · 960×720’de RGB galerisi ve üç kanal sayısal yüzeyi alt kontrollerin üzerinde. Reçete panelinin konumu dar ekran doğrulamasında kontrol edildi. Sayfa ve konsol hatası görülmedi.
- **Kapsam sınırı** · S02’de kaynak geometrik analitik karedir. G22/G23 için yetkili gerçek kare ve protokol gereksinimleri Bölüm 5’teki gibidir.

[Kare ve kanallar](tests/evidence/kareden-tensore.png) · [CNN hesap düğümü](tests/evidence/cnn-hesap-dugumu.png) · [Aynı karenin kararı](tests/evidence/cnn-sinif-karari.png)

### Kamera gezinmesi

03.12.2026 · **V06/E13.** Sol tıklama 3B seçim, sol sürükleme yörünge ve sağ sürükleme ekran düzleminde kaydırma olarak ayrıldı. Yavaş sürükleme başlangıçtan itibaren birikir. Kamera ancak gerçek sürüklemede hedefi devralır. W/A/S/D yatay düzlemde, Q/E düşey eksende hareket eder. Ok tuşları ve Alt ile sol sürükleme yerinde bakışı, artı/eksi ve tekerlek yakınlığı ayarlar.

- Tekerlek hareketi, yakınlaştırma aralığı ve bakış hedefi birlikte uygulanır. Elle hareket sırasında odak animasyonu, görüntülenen kameradan devam eder. Scenie’nin aynı render döngüsü ve bölüm odakları kullanılır.
- Alt çubuktaki **Kamera** paneli hareket, bakış ve yakınlaştırma düğmelerini gösterir. Form odağı ve duraklatılmış hesap sürümü korunur.
- `node tests/browser/camera.mjs` gerçek kamera konumu ve yönü üzerinden 3B etiket seçimini, yavaş sol sürüklemeyi, sağ kaydırmayı, yerinde bakışı, yatay/dikey hareketi, tekerleği, paneli, form odağını ve sıfırlamayı doğruladı. Duraklatılmış BatchNorm snapshot’ı sabit kaldı. 960, 1366 ve 1920 px tarayıcı görünümleri kontrol edildi.
- `npm test` 130/130, Scenie doğrulaması 4/4, dört uçtan uca rota ve 21 bölümlü Chromium sistem testi geçti.
- Tek Chromium/SwiftShader oturumunda 1046×768 genel görünümde 120 kare ölçüldü. Ortalama 8,5 FPS, p95 181,3 ms. Donanım hızlandırmalı ölçüm açık.

[960×720 kamera paneli](tests/evidence/kamera-kontrolleri.png)

### Devam noktası

- `simlearn/remaining-stages` dalında G01–G21 tamamlandı. G22, AÇ01 onaylı gerçek parça görüntüleri, etiketli manifest, çekim metadata/izin ve ayrık fiziksel gruplar gelince başlayabilir. Aynı veri/split üzerinde G22 scratch koşusu sonrası G23 ResNet18 kıyasına geç. Resmi ağırlığı `SIMLEARN_RESNET18_WEIGHTS` ile yerel CPU köprüsüne bağla.

## Açık konular

[PLAN.md Bölüm 5](PLAN.md#5-açık-teknik-girdiler-ve-uygulama-kararları) AÇ01–AÇ09 kayıtlarını ve kabul koşullarını verir. G22/G23 için AÇ01 gerçek saha verisi bekliyor. AÇ02 resmi ağırlık kimliği ve SHA-256 değeri G21'de kaydedildi.

Her geliştirme aşamasından sonra bu kayda durum, uygulanan bileşen, kaynak/test kimlikleri, çalıştırılan komut ve sonuç, görsel kabul ve kalan engeller eklenir.
