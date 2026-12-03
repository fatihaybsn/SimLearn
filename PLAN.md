# SimLearn · CNN simülasyonu geliştirme planı

03.12.2026 · Planlama ve G01–G21 tamamlandı. G22 ve G23 saha girdileri bekliyor.

## 1. Sistem ve araştırma sözleşmesi

Bir RGB kareden `0=cıvata, 1=somun, 2=pul` sırasıyla tek sınıf üreten sistem izlenir. `review` veri kalite durumu veya karar politikasının çıktısıdır. Ana dünya çekim, veri kümeleri, tensör dönüşümleri, modelin içi, eğitim geri beslemesi, doğrulama ve kilitli ölçümü aynı uzamda açar. Kullanıcı herhangi bir bileşenden başlayabilir. Aşamalar geliştirme bağımlılıklarıdır.

[Araştırma arşivi](CNN_Teknik_Arastirma_ve_SimStep.zip) içindeki `technical.md` kapsam, formül, örnek ve R01–R31 kaynaklarını, `concepts.json` kavram ve 48 ilişkiyi, `scenarios.json` başlangıçları, açık referansları ve beklentileri, `mechanisms.json` ara değer ve guard'ları, `simulation.json` portları, olayları, koşulları ve görsel kabulleri taşır. [COVERAGE.md](COVERAGE.md) kimlik indeksidir. A, B ve C kategorilerinin anlamı paketle aynıdır. Gerçek girdi, dönüşüm varyantları ve açık kapsam kararları Bölüm 5'te kayıtlıdır.

| Yürütme türü | Motorun kullanacağı veri ve kullanıcıya sunacağı kanıt |
|---|---|
| `analytic` | Kaynak küçük tensörleri, RGB üretim reçetesini veya başlangıç değerlerini yükle. Sonucu formülle hesapla. Beklenen değerler yalnız testte kullanılır. Sonuç başında “Analitik örnek” ve kullanılan veri/reçete görünür. |
| `protocol_fixture` | S01 önceden etiketli manifest kotası, S10 epoch günlüğü ve S13 tahmin satırları temsili girdilerdir. Sızıntı, seçim, metrik ve bootstrap girdiden hesaplanır. “Temsili kayıt” etiketi ve fixture kimliği görünür. |
| `live_input` | S09 onaylı görüntü, etiket, grup ve manifestle train/val çalıştırır. S11 aynı sözleşmeyle resmi sürüm ağırlıkları ve transfer reçetesi ister. Eksik port Q01'de görünür. Gerçek eğitim, skor ve model kimlikleri yalnız çalıştırmadan gelir. |

S04 kaynak tensör ve ağırlıkları, S07'ye yalnız belirtilen üç JSON pointer üzerinden kopyalanır. S07'nin önce/sonra görüntüleri aynı girdi ve farklı ağırlık revizyonundadır. S06 mimari, S02 geometri reçetesi S09'a bağlanır. S09 istatistiği train piksellerinden fit eder. S10, S13 satırlarını aynı fixture protokolüyle okur. S13 satırları S01 test örneği adreslerine bağlanır. S13 OvR, sıcaklık ve reliability örnekleri birbirinden ve ana confusion matrisinden bağımsızdır. S03 nöronu ile başlatma örneği, S05 BN durumu, S08 optimizer probu, S12 dengesizlik ve S14 resume kendi başlangıçlarıyla çalışır.

## 2. Çalışma zamanı ve durum

### Scenie ve dosyalar

Node `24.20.0`, npm `11.19.0`, Scenie `0.1.2` ve kurulu Three.js `0.186.1` doğrulandı. Scenie Node ≥20 ister. `scenie.cmd list` çalışma alanını SimLearn olarak görüyor. Üç örnek CLI doğrulamasını geçti. Üst kaynak `1e7b0e99985a4450163b5d8c041be438c2281bf1` ile kontrol edildi. [Scenie deposu](https://github.com/igoakulov/scenie) · [Geliştirici becerisi](https://github.com/igoakulov/scenie/blob/1e7b0e99985a4450163b5d8c041be438c2281bf1/skills/scenie/SKILL.md)

```text
scenes/simlearn-cnn/
  metadata.json, scene.js, host.js
  engine/         # gözlemlenebilir operatörler, planlayıcı, protokol ve metrikler
  state/          # senaryo kayıtları, sözleşme, command/trace ve sürümler
  world/          # yerleşim, seçim, katman görünümleri, kamera ve bağlantılar
  assets/         # doğrulanmış çalışma kopyası, prosedürel girdi reçetesi ve yerel varlıklar
tests/            # Node motor, sözleşme ve entegrasyon testleri
live/             # G20'de Python arka ucu ve yerel Scenie başlatıcısı
```

Uygulama dosyaları ilgili aşamada eklenir. `assets/` altındaki dört JSON çalışma kesiti kaynak ZIP'ten türetilir ve arşiv/üye hash'i ile şema sürümü taşır. G01–G06 kesitleri ilgili mekanizma ve bağlantı kayıtlarını içerir. S02/S03/S04/S06/S07 beklenen sonuçları yalnız test sırasında ZIP'ten okunur. Statik Scenie sunucusu `/ws/scenes/` altını sunar. Göreli ESM yolları ve çalışan sürümün Three.js import map'i kullanılır. Büyük tensör/dosya ve izinli canlı veri Scenie varlık ağacına kopyalanmaz. Analitik ve kayıt senaryoları doğrudan `scenie.cmd show scenes/simlearn-cnn` ile çalışır.

`metadata.json` başlık, kısa açıklama, etiketler. `scene.js` tek Three.js sahne grafiğini kurar, `applyParams(params, change)` ile sözleşmeye bağlanır ve `update(t, dt)` içinde oynatma bütçesini yönetir. `host.js` perspektif, özel kamera, özel ışık ve helper ayarlarını, düz parametre kümesini ve kamera kancalarını sağlar. Host `playback: true` ile oynat/duraklat düğmesini ve tek frame döngüsünü yönetir. Benzersiz `key` değerleri kullanılır. `onParamsChange` varsa tam düz nesneyi, `validateParams` CLI varsayılan doğrulama sonuçlarını döndürür. İlk uygulama çağrısı sürüm oluşturmadan varsayılan görünümü kurar. Renderer, CSS2DRenderer, kart tipleri, küresel frame döngüsü ve Scenie kitaplığı host'a aittir. Etiketler `CSS2DObject` ile bağlanır. `bindInput` DOM bağlantıları sahne montajına, Worker/Object URL gibi kaynaklar `dispose` ile sahne ömrüne bağlanır. Host CLI doğrulaması sırasında DOM işi, Worker ve ağ çağrısı başlamaz. [Host yaşam döngüsü](https://github.com/igoakulov/scenie/blob/1e7b0e99985a4450163b5d8c041be438c2281bf1/viewer/src/host/SceneHost.ts) · [Sahne yükleyici](https://github.com/igoakulov/scenie/blob/1e7b0e99985a4450163b5d8c041be438c2281bf1/viewer/src/host/loadScene.ts)

### Motorlar, iz ve port sözleşmesi

- Analitik motor tarayıcı ve Node'da ortak ESM modülleri, Float64 ve açık katman/operand adresi kullanır. Girdiye göre gerçek ileri/geri işlem, seed'li RNG ve reduction çalışır. `expected_results` salt test oracle'ıdır. Fixture işleyici aynı kayıt ve metrik API'lerini kullanır, kayıtları kaynak ve tür etiketiyle yükler.
- Canlı motor için yerel Python/PyTorch CPU yolu G20'de önceliklidir. Torchvision dönüşümleri ve resmi transfer ağı G21'de kullanılır. Arka uç, izinli yerel manifest ve görüntüleri okuyup komut başına bir gözlem sınırına ilerler. Profil doğrulanırsa GPU seçeneği açılabilir. Ortam, dtype, veri ve scaler kullanımı kayda girer. Üretim boyutu işini JS motorunda kopyalamak yerine iki motorun ortak operatör çıktısı ve testleri karşılaştırılır. Aynı uygulama, aynı 3B bölge ve aynı sorgu sözleşmesi kullanılır.
- G20'de yalnız loopback üzerinde ince bir aynı-köken yönlendirici planlanır. `/simlearn-api/` komut/manifest/iz isteklerini yerel arka uca, diğer istekleri orijinal Scenie sunucusuna geçirir. Kurulu `connect-src 'self' https:` kuralına uyulur. Scenie render, kaynak yükleme, çerçeve ve chrome'u yönetmeye devam eder. Protokol/run ID kapsamlı, bir seferde bir komut, istek kimliği, sürüm doğrulaması, parametre şeması ve iptal nesli kullanılır. Başlatıcı önce doğru çalışma alanının Scenie sunucusunu denetler. Scenie tek başına açılırsa analitik/fixture çalışır ve canlı servis bekleme nedeni görünür. [Scenie HTTP sunucusu ve CSP](https://github.com/igoakulov/scenie/blob/1e7b0e99985a4450163b5d8c041be438c2281bf1/src/server/http.ts)
- `task` ve `data` görev/manifest, `image` piksel revizyonu, `batch` epoch planı, `plan` topoloji, `weights` ağırlık/BN/optimizer, `fwd` ve `loss` forward revizyonu, `bwd` geri geçiş ve güncelleme, `selection` koşu, `bundle` ve `eval` protokol, `view` oturum ömürlüdür. Kaynağın `record_contracts` alanlarını uygula. `control.stop` ve `control.resume_batch_plan` O15'in açık opsiyonel portlarıdır.
- Her iz satırı `run_id, branch_id, scenario_id, provenance, snapshot_id, op_id, layer_id?, sample_id?, tensor_revision?, weight_version?, coordinate?, protocol_id?` ile adreslenir. NCHW ve OIHW dizinleri sıfır tabanlıdır. Operatör, girdiyi ve çıktıyı immutable kimlikle verir. Büyük haritada tensor özetleri ve seçilen pencere/kanal gerektiğinde aynı sürümden çözülür. Float hesap ile görsel yuvarlama ayrıdır. Geçmişte erişilebilir tensörler, küçük izler ve arşivlenebilir canlı snapshot'lar bütçelenir. Silinecek önbellek yerine yeniden çözülebilir veya arşivlenmiş referans tutulur.
- Etkin senaryo için `operations`, mod, koşullu L kenarları, `read_modes`, `variant_inputs`, `suboperation_ids`, `branch_bindings` ve `write_scope` birlikte kullanılır. Tekrarlı O09/O07 gibi adımlar sıra ve katman kimliğiyle ayrılır. Kendi üzerine L014/L032 ve sonraki katman L026 durumlu portlardır. CE kenarları kavramsal ilişki katmanıdır. L kenarları gerçek veri ve kontrol akışını taşır. Doğrulanmamış port Q01, geçersiz parametre hata gerekçesi, yeniden hesap bekleyen port “güncel değil” durumunda görünür.
- O16 aynı forward ağırlık ve yerel cache sürümünü kullanır. O17 S07/S08'de atomik, canlıda taslak hesaplar. O29 ağırlık, BN, optimizer, global step ve epoch metre payını tek commit ile yayımlar. Micro-batch başına BN pending yalnız aynı transaction içinde görülebilir. Epoch payları gerçek payda üzerinden, mikro kayıplar benzersiz anahtarla tutulur. Hata/iptal, bir sonraki forward'ı yarım ağırlıktan beslemez. Açık pencere EOF'ta gerçek paydasıyla tamamlanabilir. Yarım kalan/iptal edilen pencere adım sayılmaz. Duplicate komut veya commit idempotent işlenir.
- `Q00–Q08` ve `E01–E15` kaynak kimlikleriyle yürütülür. Q05'te val kalibrasyonu ve protokol adayı bulunur. O26 seçilmiş immutable ağırlık, reçete, sınıflar, split, karar politikası, metric protokolü ve sürümleri kanonik fingerprint ile bağlar. Başlangıç `test_lock=true`; E07 ile açılış yalnız o fingerprint için. O30 ve O22 alt forward'ları bağımsız eval çalışma alanına alır. O22'de karar sonrası `y_true` eşleştirilir. Testten önce/sonra ağırlık, BN, optimizer ve scheduler digest eşitliği zorunludur.
- O26 resume checkpoint'i epoch sonu durumudur. Ağırlık, BN, optimizer, scheduler, RNG akışları, sampler, epoch/step, konfigürasyon ve early-stop seçim bilgisi kaydedilir. Inference bundle ayrı şema ve immutable kopyadır. Uyumsuz restore reddedilir. Örnek sırası, augmentation, dropout, init ve bootstrap için bağımsız sürümlü RNG akışları kullanılır. Aynı veri/ortamda kesintisiz ve devam eden koşu karşılaştırılır.

## 3. Mekânsal mimari ve keşif

Y-up sağ elli koordinat sistemi ve `+Z` ilk görüş yönü. Geniş çalışma hacmi yaklaşık X `−100…105`, Z `−66…65` dünya birimi. Bölüm merkezleri [3B rota yerleşiminde](scenes/simlearn-cnn/world/station-layout.js) tanımlıdır. Yerleşim ölçüleri sahne ölçeğidir. Küçük örnek hücre aralığı başlangıçta yaklaşık 0,7–1,0 birim. Genel ve ayrıntılı bakışlar aynı geometriye yaklaşır. İz adresi kamera konumuna bağımlı değildir.

```mermaid
flowchart LR
    D["Çekim, etiket ve gruplu split"] -->|train| I["Augment → CHW → batch"]
    D -->|val ve erişimi açılan test| P["Deterministik CHW"]
    I --> B["CNN blokları → GAP → başlık"]
    P -->|salt okunur eval| B
    D -->|train etiketi| L["CE → backward"]
    B -->|train logit| L
    L --> U["Optimizer commit"]
    U -->|yeni ağırlık| B
    B -->|val satırları| S["Val, epoch seçimi ve kalibrasyon"]
    S -->|plateau LR| U
    S -->|sonraki epoch veya dur| I
    S --> F["Dondurulmuş paket ve test geçidi"]
    F -->|izinli snapshot| B
    B -->|kilitli karar satırları| M["Metrikler ve hata dilimleri"]
    M -.->|yeni bağımsız koşu| D
```

| İlk yerleşimde bölge ve merkez (X, Y, Z) | Korunan mekanizma görünümü ve teknik ilişki |
|---|---|
| Veri alımı `(−52,0,5)` ve bölme `(−28,0,22.5)` | Kare yüzeyleri dikey grup kolonlarında, metadata ve karar düğümleri ile bağlantılı. Yakın kopya, grup hacimleri arasında köprü. Train/val/test ayrımı üç yönlü ve derinlikte ayrı kanallara açılır. Review ve red dalları kabul yolunun yanına çıkar. |
| Girdi dönüşümü `(−31.2,0,0)` | Kaynak, train dönüşümü ve resize/pad yüzeyi üç ayrı RGB levhasıdır. Seçilen hedef pikselin ağırlıklı kaynak katkıları hacim sütunlarına açılır. CHW kanalları yükseklikte, NCHW örnekleri derinlikte ayrılır. Val kimlik yolu train dönüşümünü çevreler. O04 kilitli test sınırı sahneye de uygulanır. |
| CNN hacmi `(0,0,0)` | Üç geniş blok merkezi yaklaşık X `−10,0,10`; kanallar Z boyunca açılır, katman ve örnek eksenleri ayrı. Seçilen pencere, filtre, kanal çarpımları, BN ve pooling çıkışı arasında mekânsal iz. GAP haritadan vektöre doğru yakınsar. Residual kestirim oku hacmin üstünden toplama düğümüne döner. Alternatif mimariler aynı giriş/çıkış portlarına bağlanan karşılaştırma dalıdır. |
| Normalizasyon `(32,0,17)` | Girdi, normalize ve affine NCHW levhaları arası seçili hücre izi. Batch, running ve aday sütunları ilgili levhanın yanında. L027 konvolüsyondan gelir, L028 aktivasyona döner. |
| CNN topolojisi `(−28.8,0,−28.4)` | O12 planı üç kanal hacmi, RF izi ve residual üst hattıyla okunur. L017 RGB ve L025 ağırlık hatları bağlı O28 dalında dolu görünür. Girdi şekli, θ, bağlar ve GAP yayın kimlikleri izde taşınır. |
| Pooling ve alıcı alan `(12.4,0,−21.9)` | Aktivasyon pencereleri kazanan, ortalama katkıları ve gradyan yönleriyle açılır. S06 konumları şeffaf katmanlar üzerinden ayrı bir giriş düzlemine izlenir. L031 ve L033 sağ koridordan nöron ve konvolüsyon bölgelerine bağlanır. |
| Nöron / aktivasyon / ağırlık `(37.9,0,1.5)`, karar ve kayıp `(33.3,0,−14.7)` | O07 çıktı satırlarında işaretli katkı hacimleri, O08 eğri ve kanal maskesi, O13 gerçek dağılım sütunları. L029 komşu konvolüsyondan gelir. L038 başlık logitlerini aynı sınıf sırasındaki O14 hacimlerine taşır. L039 ters geçiş bağlantısıdır. |
| Geri yayılım `(11.4,0,19.2)` ve eğitim geri dönüşü | L039'dan gelen işaretli gradyan dense, GAP/Max, maske ve conv katkısı boyunca ters yönde akar. L043 gradyan yayınıdır. Optimizer commit yolu G11'de ağırlık deposuna ve sonraki forward'a açılır. |
| Optimizer `(−7.3,0,20.5)` | L043 gradyanından θ, anlar, decay ve Δθ gözlenir. Commit sonrası L045 yeni ağırlığa döner. S07 yeniden forward ve CE aynı veriyle iki θ sürümünü gösterir. |
| Mini-batch ve eğitim `(−14,0,−15.8)` | O15 train örnekleri batch/mikro pencereler halinde açılır. O18 GAP, mask ve head hacimleri. O29 aday θ/BN/optimizer durumunu tek sürümde yayımlar. |
| Sınıf dengesizliği `(−48.6,0,−16.4)` | Doğal, beklenen ve gerçekleşen sınıf desteği 3B hacimlerle karşılaştırılır. L056 CE ağırlığı, L057 replacement sırası. Focal eğrisi aynı p ekseninde CE ile görünür. |
| Metrikler `(57.8,0,−25.25)` | O23 confusion hücresinden S13 satırlarına ve sınıf pay/paydasına geçilir. Bağımsız OvR eşiği PR/ROC işaretçisini taşır. L067 hücre adresi G19 hata incelemesine gider. |
| Doğrulama ve seçim `(37.9,0,−27.5)` | O30 val CE/Macro F1 ile O19 snapshot ve sayaç bağı. Ayrı kalibrasyon portu ve kapalı test geçidi aynı 3B alandadır. |
| Checkpoint ve kalibrasyon `(15,0,−36.1)`, `(36.8,0,−38.05)` | O26 epoch sınırı ve iki sürdürme yolu. O25 logit ve confidence hacimleri, güven kovaları ve eşik çizgisi O30 ile O26 arasında. |
| Doğrulama, kayıt, transfer `(18,13,−17)`, transfer `(−4,7,−25)` | Doğrulama ayrı eval hacmi. Epoch izi, val metriği, en iyi snapshot, kalibrasyon ve kilit üzerinde gerçek bağlantılar. Plateau ve early-stop okları eğitime geri döner. Transferin residual blokları alternatif backbone dalında, freeze maskesi ve LR gruplarıyla görünür. |
| Kilitli test ve hata inceleme `(47,5,−9)`, `(57,10,11)` | Parmak izli paket test erişim geçidine bağlanır. Confusion hücresinden derinlikte o hücrenin gerçek örnek kayıtları ve grup kümeleri açılır. PR/ROC, reliability ve dilimler kendi kaydına yakın yerleşir. Hata→veri planı bağlantısı yeni koşu yönünü gösterir ve açık bir kullanıcı eylemiyle yeni protokol oluşturur. |

Güncel bölüm koordinatları ve yönleri Bölüm 7 ve [3B rota yerleşiminde](scenes/simlearn-cnn/world/station-layout.js) tanımlıdır. Yukarıdaki merkezler ilk sürümün yerleşim kaydıdır.

**Görsel sistem.** Nötr grafit yüzeyler, yönlü ışık, kenar aydınlatması ve yükseltilmiş platformlar. Veri hazırlığı kehribar, ileri geçiş yeşim, gradyan ve güncelleme erguvan, değerlendirme açık yeşil. Yön hacimli okla, geri dönüş ve protokol kapısı kesikli hatla okunur. Split çizgileri dolu, kesikli ve çift çizgiyle adlandırılır. Bekleyen giriş açık boş portla gösterilir. Katman tensör değerleri ortak sıfır noktası, etiketli ölçek ve kırpılma bilgisi taşır. Renk ve değer mevcut tensörden gelir. Ortak geometri ve malzeme, `InstancedMesh` ve seçime göre görünür ayrıntı kullanılır. Genel planda bölüm etiketleri, yakın görüşte seçilen izin sayı ve formülleri açılır.

**Kamera ve olaylar.** Genel görünüm hedefi `(−12,4,20)`, göz noktası `(7,249,239)`. Dar görüşte uzaklık ekran oranına uyarlanır. Yakın görünümün hedefi ve göz noktası ilgili istasyonun yerel konumundan ve ölçeğinden hesaplanır. Sol tıklama seçer, sol sürükleme bakış hedefinin çevresinde döner. Sağ, orta veya Shift ile sol sürükleme görüntüyü kaydırır. Alt ile sol sürükleme ve ok tuşları kamerayı yerinde döndürür. W/A/S/D yatay çeviri, Q/E dikey çeviri, Shift hızlı hareket, tekerlek ve artı/eksi yakınlık içindir. Dokunmada bir parmakla döndürme, iki parmakla kaydırma ve yakınlaştırma kullanılır. Kamera paneli aynı komutları düğmelerle sunar. Kesit ve açılı görüş her bölgenin yerel anchor/AABB'sinden hesaplanır. `bindInput` host kamerasını kullanır. `updateView` duraklamada da kamera geçişini işler. G genel görüşe döner ve inceleme seçimini korur. Home kamerayı, hareket hızını ve kamera modunu açılış değerine getirir. Scenie `/` ve `R` kısayollarını yönetir. Özel kamerada host `Space` ve reset'i sağlamadığından oynat/duraklat için Scenie'nin erişilebilir Explore düğmesi, kamera için sahne komutları kullanılır. Tek adım N tuşuyla ve görünür eylemle, yeniden başlat açık eylemle, hız 0,25×/0,5×/1×/2×/4× seçimiyle erişilir. Tıklama ve sürükleme başlangıç konumundaki hareket eşiğiyle ayrılır. Yön komutları sahnenin açısına göre yatay düzlemde hareket eder. Metin ve alan odağı korunur. Elle hareket odak geçişini ekranda görülen konumdan devralır. [Scenie kısayolları ve Explore bağlantısı](https://github.com/igoakulov/scenie/blob/1e7b0e99985a4450163b5d8c041be438c2281bf1/viewer/src/App.tsx)

**Bölüm seçimi.** Scenie **Explore → Bölüme git** menüsü ortak 3B sahnede mekanizmayı seçer ve kamerayı yakına getirir. Menü tek seferlik bir görünüm komutudur. Etkin bölüm sahne başlığında görünür. Duraklatılmışken seçim hesap imlecini korur. Seçilen mekanizmanın ayrıntı ayarları sahnenin sağ üst köşesinde açılır.

**Teknik zaman.** Ayrık operasyon ve iz adımları E03 ile yürür. Oynatma hızı sunum gecikmesini değiştirir. LR ve hesap adım sayısı reçeteye bağlıdır. `update(t,0)` çizim senkronizasyonudur. Duraklamada tek adım açık bir kullanıcı olayıyla bir sınır ilerletir. E13 yalnız iz imlecini, E15 ise başlangıç girdisi ve RNG ile yeni dalı açar. Async canlı adımda tek istek ve beklenen önceki snapshot kimliği kullanılır. Arka uç aday sonucu bir sonraki hesap için kapalı bir yuvada hazırlar. Otomatik oynatma olumlu `dt` ile, tek adım açık komutla yayımlama hakkı verir. Pause'da aday sonuç bekler ve inceleme snapshot'ı sabit kalır. Sahne veya dal değişince istek nesli iptal edilir. Teknik commit bir kez uygulanır ve bir sonraki otomatik istek ancak yayın tamamlanınca başlar. Kamera ve görsel interpolasyon kendi görünüm durumunda işler. Parametre düzenleme E11'e, gerçek hesap etkisi O kimliğine bağlanır.

**Tarayıcı kabulü.** Faz başına başlangıç, genel görünüm, ilgili bölgenin yakın hali, duraklama, tek adım, yeniden başlat ve kayıp/eksik girdi durumu elle veya tarayıcı otomasyonuyla açılır. İki ekran yaklaşımı olarak 1920×1080 ve 1366×768 kullanılır. Kamera hareket ederken motor digest değişmez. Prototip hedefi 1080p'de tipik keşifte 60 fps, ağır ayrıntıda 30 fps altına kalıcı inmemek. G01'de referans tarayıcı/cihaz, kare süresi ve görünür öğe sayıları kaydedilir. Veri yoğun akışta LOD ve iz sayfalaması devreye girer. Açıklama ve değerler Türkçe karakterlerle, dipnot ihtiyacı doğurmadan ve etiket çakışması olmadan okunmalıdır.

## 4. Geliştirme aşamaları

Sıra G01–G23'tür. Başlıklardaki bağımlılıklar teknik ön koşullardır. Her aşamada ilgili senaryo, kaynak sayısı, durum, kamera, etkileşim, görünüm ve entegrasyon testi aşağıdaki ölçütlerle birlikte yürütülür. Ortak test kuralı Bölüm 3 ve [AGENTS.md](AGENTS.md) içindedir. Mevcut bölgeye giriş ve iz bağlantısı aynı aşamada yayımlanır. Gelecek bölgeler genel topoloji kılavuzunda plan olarak görünür, çalışır hale geldikçe gerçek bağları açılır.

### G01 · Ortak altyapı ve çalışan konvolüsyon

- **Kaynak ve ön koşul** · technical.md#conv/#contract, M09, S04'ün O09 penceresi, V02/V06. Çalışan Scenie kurulumu ve kaynak arşiv.
- **Hesap ve gözlem** · Sözleşme yükleme, senaryo/dal kayıtları, tek adım ve snapshot, CHW girişten N=1 NCHW yürütme, çapraz korelasyon ve çıkış şekli. Tüm kanal ürünleri, kanal toplamları ve tek bias. Stride, sıfır padding, dilation, groups ve 1×1 kanal karışımı. Geçersiz şekil ve grup hataları.
- **3B, kontrol ve bağ** · Genel hacmi, anchor'ları, kamera ve ortak görsel dili kur. Kanal ve filtre plakasını derinlikte aç, pencere ve çıkış hücresini seç. O09'a L018/L029 sözleşmesiyle adres ver, O08'e bağlanacak iz çıkışını yayımla. Oynat, duraklat, tek adım, hız, reset, odak ve geçmiş.
- **Kabul** · S04 tam Z ve üç varyant haritası, Z[0,0,0]=−1.5 iki kanal katkısı ve biasla eşleşir. Grup çapraz karışımı denetimi, CLI yükleme, kapanış/yeniden açılış, duraklamada kamera ve geçmişin sıfır teknik mutasyonu.

**G01 uygulama kaydı.** `scenes/simlearn-cnn` çalışır. Float64 çekirdeği her çıkış için sıfır tabanlı pencere adreslerini, ürünleri, kanal toplamlarını ve biası hesaplar. Sıralı E03 anlık kayıtları pencere, tekil ürün, kanal toplamı, bias ve hücreye yazımı açar. L029 `fwd.conv` portu bütün Z hücreleri yayımlandığında sürümlü çıktı verir. O08 bağlantı ucu plan olarak etiketlidir. E11 ve E15 yeni dal oluşturur. E13 kamera, hücre ve geçmiş incelemesini hesap adımından ayırır.

Gruplu ve 1×1 deneyleri S04 girdisinden deterministik türetimlerdir. Groups=2, her filtrenin yalnız kendi giriş grubuna ait katsayı düzlemini alır. 1×1, her katsayı düzleminin üst satır toplamını kullanır. Arayüz ve test bu türetimi kaynak S04'ün dört referans varyantından ayırır. Motor tamsayı eksen ve grup denetimi yapar. İnceleme sahnesinin etkileşimli aralığı stride/dilation 1–4, padding 0–2 ve 1–2 grup olarak sınırlanmıştır.

**Kontrol yerleşimi.** Scenie'nin kare döngüsü ve Keşfet içindeki oynat/duraklatı kullanılır. S04 eksen formu sahnenin Pencere ayarları bölümündedir. Böylece E15 sıfırlaması motoru ve görünür alanları tek kaynaktan varsayılana döndürür. Sürüm ve geçmiş kontrolleri sahne oturumuna bağlıdır. Sayı etiketleri katman başına ortak dokuya, hücreler instanced 3B geometriye alınmıştır. İlk denetimde yakın görünümde görülen kare süresi sorunu bu düzenle giderildi.

### G02 · Görev, veri kökeni ve etiket kalitesi

- **Kaynak ve ön koşul** · #data, M01–M03, S01, O01–O03, V01/V06. G01.
- **Hesap ve gözlem** · RawSample/curated kayıt, sınıf sırası ve tek hedef, metadata ve izin, kalite kontrolü, çift etiketçi, hakem ve neden kodları. Tam hash kopyası için sıralanmış kanonik ID, yakın kopya bileşen girdisi ve sürümlü etiket düzeltmesi. S01 ham örnekleri ve kota reçetesi ayrı fixture portlarıdır.
- **3B, kontrol ve bağ** · Fiziksel parça kolonlarından kare ve metadata seç. Etiket oyu, hakem, kopya kenarı ve kamera/ışık boşluğu filtrelerini aç. O03 kabul/bağ çıkışlarını bölme portuna, sınıf sırasını başlık ve metrik portlarına bağla.
- **Kabul** · RAW-001 review, RAW-002 rejected, RAW-003 sınıf 2. Hash tekilleştirme, metadata eksikliği, çakışan etiket, kabul kümesinde tekil ve stabil kimlik, sınıf kümesinin review altında korunması.

**G02 uygulama kaydı.** S01, O01–O03 ve 13 gözlem adımıyla ortak sahnede çalışır. S01 kota reçetesi 100 fiziksel grup ve 1.000 sabit örnek kimliği üretir. RAW-001–003 karar gözlemleri ayrı akışta işlenir. Arşivde bulunmayan görüntü, kamera, ışık, fon ve diğer kaynak alanları belirsiz kalır. P07 ↔ P12 bağı ayrı S01 grup probudur. Kota listesi bu iki grubu içermez. O03 tamamlanınca kabul, karar günlüğü, uygun örnek düzeyi yakın bağlar ve ayrı grup probu aynı sürümde yayımlanır. O04 bu yayın portunu kullanır.

**3B inceleme.** Sınıf satırlarında 10 karelik fiziksel kolonlar, görev ve manifest kapıları, kalite ve kopya düğümleri, iki etiketçi oyu, hakem ve üç karar çıkışı bulunur. Kolon seçimi örnek kimliklerini açar. Kenar ve karar animasyonu E03 hesap adımlarına bağlıdır. Arama, filtre, kamera ve geçmiş incelemesi salt okunur. G01 ile G02 arasında aynı kamerayla geçilir. Kayıt ve zaman çizgileri kendi senaryolarında korunur.

**Yerel kayıt sözleşmesi.** Pencere içindeki *Kaynak ve denetim → Yerel manifest bağla* bölümünde JSON ve isteğe bağlı JPEG/PNG seçilir. Yeni sürüm ayrı bir dal oluşturur. Eski sürüm oturum geçmişinden açılabilir.

| Alan | Kural |
|---|---|
| Üst kayıt | Benzersiz `dataset_version`, `samples` dizisi ve isteğe bağlı `near_pairs`. Her çift farklı iki `sample_id` içerir. |
| Örnek ve köken | Benzersiz `sample_id`, `physical_part_id`, `capture_session`, zaman dilimli ISO-8601 `timestamp`, `source`, `camera`, `lighting`, SHA-256 `content_hash`, `usage_permission` olarak `granted` veya `denied`. Mesafe, açı, arka plan ve malzeme isteğe bağlı alanlardır. |
| Kalite | `checks` altında `parts`, `visible`, `orientation_checked`, `orientation` (etiket yoksa ve denetlenmişse null), `blur` ve varsa bildirilen `decodable` ile `channels`. Yön ve bulanıklık gözlem olarak kaydedilir. Bulanıklık eşiği arşivde tanımlanmamıştır. |
| Etiket | `labels_from_reviewers` iki 0–2 sınıf kimliği içerir. Oylar farklıysa `adjudicated_label` gerekir. Tam kopya çelişkisi çözülene kadar kayıtlar incelemede kalır. |
| Yerel dosya | `rgb_source_id` seçilen dosyanın adıyla eşleşirse tarayıcı görüntüyü açmayı dener, kanal sayısını okur ve gerçek baytlardan SHA-256 hesaplar. Bildirilen hash ile uyumsuzluk ret nedenidir. |
| Yakın kopya | Bildirilen bağların uçları kabul durumuna ve kanonik kimliğe göre doğrulanır. Geçişli bileşenler ve bölme kısıtları G03 motorunda hesaplanır. |

### G03 · Gruplu bölme ve sızıntı

- **Kaynak ve ön koşul** · #data, M04, S01/S09, O04, V01/V06. G02.
- **Hesap ve gözlem** · Fiziksel parça ve yakın kopyanın geçişli bileşeni, seed'li kararlı grup ataması ve kota sapması. Görüntü-bazlı güvensiz deneme, gruplu holdout, zaman/kamera ve group-aware CV. Ayrı kalibrasyon grupla korunur. S01 kotası temsili atamadan doğrulanır.
- **3B, kontrol ve bağ** · Köprüyle bağlanan P07/P12, bileşen üyeleri, split kanalları ve sınıf destekleri. Holdout değişikliği yeni deney dalı. data.split/audit/train_profile ön işleme, batch ve dengesizlik portlarına bağlanır.
- **Kabul** · 70/20/10 grup ve 700/200/100 kare kotasıyla sınıf sayıları, P07/P12 karşı bölme blokajı, train fit dışı üyelik ve grup kesişimi sıfır. Bileşen parçalanması veya başarısız holdout gerekçesi görünür.

**G03 uygulama kaydı.** [Gruplu bölme sahnesi](http://127.0.0.1:3471/?scene=simlearn-cnn&mode=split) aynı dünya içinde O04 bileşenlerini train/val/test koridorlarına taşır. Kaynak S01 kotası özgün kimlikleriyle sayılır ve denetlenir. P07 ↔ P12 probu, kaynak tarifindeki train/test teklifini ve iki grubun aynı koridorda tutulmasını ayrı dallarda gösterir. Proba görüntü veya sınıf eklenmez. Kare bazlı varyant, istenen sınıf oranlarını kayıtlara uygulayıp fiziksel ve kopya bileşen kesişimlerini denetler. Problar ve kare bazlı varyant simülasyon portu yayımlamaz.

**Atama ve izinler.** L004 ve L005 tamamlanmış O03 sürümünden okunur. Birleşim algoritması fiziksel parça ve yakın kopya kenarlarının geçişli kapanışını alır. Çekim oturumu veya sahayı ek yalıtım birimi seçmek ilgili alanı zorunlu kılar. Gruplu holdout, boyut ve sınıf desteği yüksek bileşenlerden başlayıp normalize edilmiş grup, örnek ve sınıf sapmasındaki artışı en aza indiren açgözlü seçimi yapar. Eşitlikler seed ve kararlı kimlik sıralamasıyla çözülür. Kota hatası görülebilir kalır. Oranlar seçilen yerel çalışmanın girdisidir.

Zaman, kamera veya saha holdout'u önce test tarafını ayırır. Kesik saat dilimli ISO-8601 olmalıdır. Zamanı kesikten büyük veya eşit olan kayıtlar test tarafına aittir. Doğru sınırın iki yanına düşen bir bağlı bileşen, tanımın o manifestte uygulanamadığını gösterir ve çıkışı engeller. İç gruplu CV'nin seçili katı val olarak sunulur ve bağımsız test bölümü boştur. Val'in isteğe bağlı seçim / kalibrasyon bölmesi ayrık bileşenler üzerinden yapılır.

**Bağ sözleşmesi.** Yalnız tamamlanan ve denetimi geçen dallar `data.split`, `data.audit` ve `data.train_profile` yayımlar. Manifest, kaynak O03 snapshot'ını ve O04 sürümünü taşır. Fit ve augmentation portları train üyesidir. Model seçimi ve kalibrasyon yalnız kendi val alt kümesine açıktır. Test erişimi G03'te kilitlidir. L008 üzerinden G04'e verilen bilgiler üyelik ve fit izin listesidir.

### G04 · RGB giriş izi ve augmentation

- **Kaynak ve ön koşul** · #input, M05/M06 ve M02/M15 portları, S02/S09/S11, O31/O06/O05/O27'nin layout bölümü, V01/V06. G03.
- **Hesap ve gözlem** · Decode/EXIF/RGB, train flip ve brightness, aspect bilinear antialias, half-up/min-1, simetrik pad ve sağ/alt kalan, u8/255, population mean/std ve epsilon, HWC→CHW→NCHW. Val/test RNG tüketmez. Esnetme/merkez kırpma ve etiket koruyan crop ayrı reçete deneyleri.
- **3B, kontrol ve bağ** · Aynı sample ID ile orijinal, augment ve resize/pad levhası, flip adresi, renk doygunluğu, kanal standardizasyonu, batch dizimi. Parametre değişimi yeni dal ve gerektiğinde train-fit/tensor invalidation. O27 çıkışı CNN girişine.
- **Kabul** · S02 piksel/koordinat/shape değerleri, EXIF yön ve tek kalan pad testi, sabit kanal epsilon, eval bypass, farklı shape batch reddi. Boyutlandırma sonrası piksel kendi gerçek bilinear izini açar.

**G04 uygulama kaydı.** `engine/rgb.js` uint8 RGB, artırma, geometri, istatistik, transpose ve stack işlemlerini Three.js'ten bağımsız yürütür. O31 yerel JPEG/PNG içeriğini ilgili kabul snapshot'ından ve SHA-256 adresinden çözer. Tarayıcı dosyanın EXIF yönünü uygular. Boyut ve seçili pikselin dosya/oriented koordinatları aynı izde görünür. S02 dalında kaynak şekil, sabit çekiliş ve istatistik kaynağı ZIP reçetesine bağlıdır. Ham piksel provası ve hedef resize hücresi ayrı adresler taşır.

**Reçete.** `triangle-centers-v1` hedef hücre merkezini `(j+0.5)·in/out−0.5` ile kaynağa taşır. Üçgen yarıçapı `max(1,in/out)` olur. Geçerli giriş indekslerine düşen toplam ağırlık eksen başına 1'e ölçeklenir. Ayrılabilir Float64 toplam sonrasında uint8 half-up uygulanır. Esnetme ve cover+merkez kırpma ayrı geometri dallarıdır. Train crop S02'de doğrulanmış nesne sınırını kapsamalıdır. Yerel crop için güvenilir nesne sınırı bulunmadığında kapı kapanır. Seed'li train çekilişi `mulberry32-v1` ile seed, sample ID ve epoch'a bağlıdır. Eval kimlik aktarımı sıfır çekilişle çalışır. Yerel O05 fit seçili geometrinin augment edilmemiş tüm train piksellerini, pad dahil, Welford population σ ile toplar. Epsilon dönüşüm sırasında uygulanır.

**Yayın ve bağ.** `state/rgb-run.js` yalnız doğrulanmış O04 üyelikleri ve aktif O04 revizyonuyla yerel dal açar. L008/L009 ve L011–L015 uygulanır. E11 yeni dal açar. E15 etkin reçete ve başlangıç seed'i ile yeniden yürütür. E03 son adımda O27 sıralı `batch.sample_refs`, `batch.X` ve istenirse yetkili train/val-loss hedeflerini yayımlar. Kalibrasyon ve S02 hedef yayımlamaz. E13 piksel, batch örneği ve geçmiş seçimi salt okunurdur. Yeni O04 sürümü önceki yerel batch çıkışını geçersiz kılar. Model tüketimi L017/L018 için G08'e, O15 batch planı L010/L016 için G12'ye, transfer reçetesi L021 için G21'e bağlıdır. G01'in iki kanallı S04 mikro girdisi bağımsızdır.

**3B inceleme.** G04 odağında RGB yüzeyleri, train flip adresi ve gerçek kuantalanmış parlaklık probu, eval yolu, normalize CHW ve NCHW örnek ekseni kullanılır. Filtre sütunlarının rengi kaynak RGB, yüksekliği gerçek ağırlıktır. Geniş filtre izi için tam operand listesi sayfalanır. Büyük batch'te 3B dilim seçili N çevresindeki altı örneği açar. Seçimle tam N aralığına erişilir. Yakın görüş ve genel haritada aynı O04 bağlantısı korunur.

### G05 · Dense, aktivasyon ve başlatma

- **Kaynak ve ön koşul** · #neuron, M07/M08/M13, S03/S04/S06/S07, O07/O08/O13, V02/V06. G01.
- **Hesap ve gözlem** · Çarpım ve bias, ReLU/Leaky ReLU/sigmoid/tanh ve türevleri, sıfır konvansiyonu, stabil sigmoid, simetri denemesi, Kaiming/Xavier fan ve histogram. S03 elle girişli nöron ve başlatma ayrı prob.
- **3B, kontrol ve bağ** · Affine vektörüne bağlanan katkı çubukları, aktivasyon ve türev eğrileri, maskeye bağlı katman hücresi. z ve başlatma yöntemi yeni hesap. O08 mikro conv/bn/affine kaynak seçimini koşula bağlar, O07 model başlığına da açılır.
- **Kabul** · S03 ürünleri ve z=1.2, dört fonksiyonun tablosu ve sıfır gradyanı, fan-in=27 için σ≈.272166, sabit seed ve boyut koruması. S04 ReLU haritası.

**G05 uygulama kaydı.** `engine/neuron.js` affine satırlarını, ürünlerin çalışan toplamını, bias ve ağırlık adresini verir. O08 Float64 ReLU, Leaky ReLU, sigmoid ve tanh çıktısı, yerel eğim ve çarpılmış üst gradyanı hesaplar. Eğri alanı kaynakta [−6,6]. ReLU sıfırda 0, Leaky ReLU sıfırda α eğimine sahiptir. Parçalı eğim iki ayrı çizgi ve gerçek örnek noktasıyla gösterilir. O13, S06 planının üç OIHW ve bir OI ağırlığını, bias, BN buffer ve sıfır optimizer durumunu üretir. `mulberry32-box-muller-v1` seed ve katman ID'sine bağlıdır. Tek katman reçetesi değiştiğinde diğer katmanlar aynı seed çıktısını korur. Plan Xavier gain 1 kullanır. Açık Xavier deneyi gain'i yalnız seçili katmana uygular. Sıfır deneyinde aynı analitik girdiyi alan eşdeğer birimler aynı tepkiyi verir. [PyTorch başlatma reçeteleri](https://docs.pytorch.org/docs/stable/nn.init.html)

**3B ve portlar.** S03 affine W, x ve b ile çalışır. L030 bu sonucu aktivasyona veya bağımsız z probuna açar. S04 L029 yalnız tamamlanan aktif O09 snapshot'ını tüketir. O08 her NCHW hücresinde değeri, maskeyi ve üst gradyan yolunu açar. S07, arşivdeki üç S04 işaretçisini takip eder ve mevcut O09 motorunu yeniden kullanır. L033 için kanal toplamı ve alan bölümüyle h üretilir. O07 üç sınıf satırının aynı özelliklerden ayrı ürünlerini ve logitlerini hesaplar. G06 havuzlama, alıcı alan ve yayımlanmış L033 başlık portunu ekledi. S07'nin ikinci ağırlık sürümü G10/G11'e bağlıdır. O07 affine izi ve logitler L041/L038, O08 tensörü L031, O13 sürümü L025 için Q08'de hazırdır. O11/BN, O20/preload ve O26/restore portları kendi aşamalarında açılır. Mevcut uyumlu ağırlık aktarımında rastgele üretim yapılmaz.

### G06 · Pooling, GAP ve alıcı alan

- **Kaynak ve ön koşul** · #conv, M10, S04/S06/S07, O10 ve O12 RF girdisi, V02/V06. G01/G05.
- **Hesap ve gözlem** · Max ve ilk row-major tie, valid-count average, GAP ve flatten+head maliyeti, stride'lı conv alternatifi, teorik field ve jump. Max/avg/GAP geri dağıtımı için kazanan/pencere cache'i.
- **3B, kontrol ve bağ** · Pencereden pooled haritaya büzülme, GAP vektörü, son katman hücresinden girdi alanı ve padding sınırına hacimsel bağ. Pencere ve yöntem seçimi O08/O10'a ve dense girişine bağlıdır.
- **Kabul** · Max [3.5,1.5], indeks [[0,1],[0,0]], GAP [2.125,.75], RF [3,4,8,10,18,22] ve jump 8. Boş pencere, padding sınırı ve backward indeksi.

**G06 uygulama kaydı.** `engine/pooling.js` NCHW üzerinde max, valid-count average ve GAP çalıştırır. Max eşitliğinde ilk H/W satır-sütun adresini kaydeder. Padding max rekabetine ve average paydasına girmez. Boş pencere ve geçersiz şekil Q01 açar. Yerel pencere cache'i her operandın adresini, sayısını, payını ve kazananı korur. Geri yönde scatter-add, aynı hücrede biriken katkıları tutar. L032 havuzlamadan sonra GAP, geri yönde iki cache'i ters sırayla kullanır. Kullanıcı deneyde kare pencere ayarlar. Motor H ve W için ayrı eksen çiftleri alabilir. Üst gradyan varsayılanı her çıkışta 1 olan düzenlenebilir analitik girdidir. [PyTorch MaxPool2d](https://docs.pytorch.org/docs/stable/generated/torch.nn.MaxPool2d) · [PyTorch average pooling](https://docs.pytorch.org/docs/main/generated/torch.nn.functional.avg_pool2d.html)

**3B ve portlar.** S04 denenebilir referans ReLU kaydı G01/G05 motorlarından hesaplanır. L031 bağlı dalı gerçek Q08 O08 revizyonunu tüketir. Kaynak değişirse O10 yayınını geri çeker. S07 doğrudan GAP, L033 üzerinden O07 sınıf başlığında seçilir. Eski bağımsız S07 hesabı ortak GAP motorunu paylaşır. Stride kıyası aynı S04 X/K/b ile iki tam hesap yürütür. Max yolu `[3.5,1.5]` ve 64 conv MAC, stride'lı conv yolu `[0,1.5]` ve 16 conv MAC verir. S06 flatten kıyasındaki 64 ve 4096 hizalı öznitelik, aynı üç sınıfa bağlanır ve bias dahil maliyetleri gösterir.

**Alıcı alan.** S06 mimarisinden altı uzamsal işlem türetilir. Katman düzlemleri gerçek merkez, shape, r ve j ile hizalanır. Geri projeksiyon dilasyon adımlarını, katman sınırlarını ve yarı açık girdi koordinatlarını korur. Üçüncü max katmanının köşesinde `[-7,15) × [-7,15)`, 225 gerçek ve 259 sınır dışında teorik konum bulunur. İç hücre 484 konuma erişir. Son conv dilation varyantında padding şekli koruyacak şekilde ayarlanır. Veri bağımlı etkin alıcı alan ve tam O12 katman grafiği kendi kapsam sınırlarındadır.

### G07 · BatchNorm ve running durum

- **Kaynak ve ön koşul** · #bn, M11, S05/S06/S09/S11, O11, V02/V06. G01/G05.
- **Hesap ve gözlem** · Train N×H×W, biased forward ve unbiased running varyans, immutable eval buffer, affine ve epsilon, train/eval yerel backward. Küçük batch guard ve GroupNorm karşılaştırması. BN ve optimizer momentum ayrı.
- **3B, kontrol ve bağ** · Kanal hacminden batch ve running istatistik sütunlarına, sonra affine çıkışına geçiş. S05 train snapshot→eval, O09→O11→O08, G12 için pending buffer portu.
- **Kabul** · Mean 4, varyans 5 ve 20/3, [.4,1.566667], bütün train çıktılar ve eval 3.615838. Eval buffer digest sabit, n=1 reddi, türev sayısal kontrolü.

**G07 uygulama kaydı.** S05'in eşli modunda train koşusunun adayı eval probuna dondurulmuş girdi olur. Eval-only başlangıç buffer'ını kullanır. Train adayı `fwd.bn_pending` olarak Q08'de ayrı, immutable yayımlanır. Bağlı konvolüsyon dalı değiştiğinde L027 üzerinden L028 ve alt tüketiciler geçersizleşir. Küçük batch ve GroupNorm kıyası, S05'ten türetilmiş açık etiketli prob girdilerini kullanır. Tarayıcı ve motor kanıtı [PROGRESS.md](PROGRESS.md#g07--uygulama-ve-kabul-kanıtı) içindedir.

### G08 · CNN topolojisi ve çalışan backbone

- **Kaynak ve ön koşul** · #architecture, M12 ve M08–M11/M13, S06, O12/O28, V02/V06. G04–G07.
- **Hesap ve gözlem** · Üç S06 bias'sız conv→BN→ReLU→MaxPool bloğu, GAP ve dense. Shape, learned parameter ve conv/dense MAC. 32→64 standard/depthwise+pointwise, residual identity/projection, çözünürlük ve erken downsample kıyası. Katman grafiği ve cache ile tam örnek forward.
- **3B, kontrol ve bağ** · Üç katman hacmi, kanal patlatma, residual üst köprüsü, maliyet ve alıcı alan probu. Topoloji değişikliğinde ağırlık uyumu ve sonraki tensor denetimi. O27 girdi, O13 ağırlık, O28 GAP/cache.
- **Kabul** · Shape [16,32,32], [32,16,16], [64,8,8], 23.891 parametre, 11.206.848 MAC, residual [1.3,−1.5], 18.432/2.336 ağırlık. Projection ve uyumsuz dal testi, seçimin gerçek revizyona bağı.

**G08 uygulama kaydı.** Ana S06 planında bias'sız üç O09 → O11 → O08 → O10, son GAP ve O07 yürür. Topoloji kıyasında ilk MaxPool 2. bloğun konvolüsyonundan sonraya taşınabilir. Ayrılabilir seçenekte üçüncü konvolüsyon depthwise→pointwise olur, O11 ikilinin sonunda kalır ve O13 uyumlu yeni ağırlık şekillerini üretir. 1×1 residual projeksiyon probu kaynak vektörü stride [1,2] ve K=[1] ile kısaltır. Bunlar ayrı analitik dallardır. Double precision O28 ve cache, O27 örnek/split/reçete kimliği ve O13 ağırlık sürümüyle yayımlanır. L034, O18'in sonraki bağ noktasıdır. Canlı öğrenme commit'i ve kilitli test kendi aşamalarındadır.

### G09 · Logit, stabil CE ve reduction

- **Kaynak ve ön koşul** · #loss, M14, S07/S09/S11/S12, O14, V03/V06. G05/G06.
- **Hesap ve gözlem** · Hard/soft hedef, stabil logsumexp/softmax, argmax tie, per-row CE, pay/payda ve dlogit. None/sum/mean ve weighted hard mean. Geçersiz hedef, çift softmax ve ağırlık+smoothing guard. Etiketsiz karar alt yolu.
- **3B, kontrol ve bağ** · Logit, olasılık ve hedef vektörü aynı sınıf adresinde. Örnek seçimiyle katkı ve batch reduction. Mikro S07 O07→O14 ve gradyan için L039.
- **Kabul** · S07 öncesi p_y≈.199202647, L≈1.613432646, dlogit vektörü, sınıf 0, büyük logitte sonlu CE, eşit logitte küçük ID.

**G09 uygulama kaydı.** O14 aynı L038 revizyonundan ham logit, stabil log-olasılık, karar, hedef ve loss üretir. Ağırlıklı hard mean paydası sınıf ağırlıklarının toplamıdır. `none` per-row loss ve birim üst gradyanlı satır türevi verir. S12, kaynak unreduced değerlerinden reduction alır. Etiketsiz dal karar yayımlar. L039 yalnız etiketli train dalı Q08'de açıktır. Vektör büyüklükleri görselde yuvarlanır, motor Float64 değerleri korur.

### G10 · Ters geçiş ve katkıların toplanması

- **Kaynak ve ön koşul** · #backprop/#bn, M16, S07/S09/S11, O16, V03/V06. G07–G09.
- **Hesap ve gözlem** · Dense→GAP/Pool→ReLU/Dropout→BN→conv, residual toplam, dK/db/dX, input scatter-add ve padding kırpma. Aynı ağırlık sürümü, layer cache, freeze, reduction ve global clip.
- **3B, kontrol ve bağ** · İşaretli ters hat, paylaşılan K elemanının dört pencere katkısı, dX birleşimleri, sıfır maskesi ve forward operandına geri iz. O14/O28 girdileri ve O17'ye hazır gradyan.
- **Kabul** · S07 tüm gradyan tensörleri 1e−9. Seçili türev noktalarında merkezi fark, sürüm uyumsuzluğu, frozen parametre ve max tie.

**G10 uygulama kaydı.** L039, L041 ve varsa L040 aynı forward/θ sürümüne bağlı. S07, conv/GAP/ReLU cache'i ve gerçek O07 affine operandlarıyla geri yürür. O28 train yolu cached GAP, max scatter ve BN türevini izler. Residual, projeksiyon ve dropout ters operatörleri bağımsız problarla sınanır. Global L2 clipping, reduction sonrası trainable gradyanlara uygulanır. Freeze parametre yayınının o katmandaki güncellemesini kapatır ve dX zincirini korur.

### G11 · Optimizer, LR ve mikro döngü kapanışı

- **Kaynak ve ön koşul** · #backprop, M17, S07/S08/S09/S14, O17, V03/V06. G10.
- **Hesap ve gözlem** · SGD, Momentum, Adam, AdamW, bias correction, coupled L2/decoupled decay, parametre grupları, analitik atomik commit. Fixed-gradient ve kuadratik LR probu. Warm-up, cosine ve val plateau zaman birimi.
- **3B, kontrol ve bağ** · w, g, m/v, düzeltilmiş an, decay, delta ve yeni w birlikte. LR/yöntem ayrı dal. Commit ağırlık deposundan O09'a L045 ve canlı O29 taslak portuna bağlanır.
- **Kabul** · S08 tüm optimizer ve LR izleri, scheduler birimi, aynı commit reddi. S07 yeni ağırlıklar ve ikinci forward 1e−9, loss 1.613432646→1.041775708, iki iz seçilebilir.

**G11 uygulama kaydı.** Optimizer taslağı önceki immutable θ ile L043 gradyan adresini bağlar. Tek commit yeni θ, optimizer anları ve adımı birlikte karşılar. Tekrar veya eski ağırlık reddedilir. S08 kaynak karşılaştırmaları sabit g ve kuadratik prob ile yürür. Linear warm-up/cosine birimi açık tutulur. Plateau `absolute-min-v1` S10 val CE kaydında mutlak min_delta, epoch başına bir ölçüm ve `bad > patience` kullanır. Prob varsayılanı patience 1, factor .5. Canlıdaki O29 ortak commit'i G12 açar.

### G12 · Mini-batch, düzenlileştirme ve transaction

- **Kaynak ve ön koşul** · #training, M15/M18 ve M16/M17/M26, S07/S09/S14, O15/O27/O18/O29, V03/V06. G03/G04/G08/G11.
- **Hesap ve gözlem** · Seed'li sıra, batch/cursor/global step, son batch, reduction paylarının biriktirilmesi, BN micro-view ve atomik commit. Train inverted dropout ve aynı maskeli backward, eval identity, smoothing, clipping, augmentation/decay ve eğri okuma. Analitik epoch ile canlı motor giriş/çıkışı sınanır.
- **3B, kontrol ve bağ** · Örnek→batch→micro→update→epoch izi, GAP ile head arasında dropout maskesi, commit kapanışı. Kuyruk split manifestine, dengesizlik, eval ve snapshot portlarına bağlanır. Optimizer ağırlığı bir sonraki forward'a döner.
- **Kabul** · 700 örnekte 22 step ve son 28, .60/.90→.74, dropout ve smoothing vektörleri, weighted/unweighted accumulation, başarısız update sonrası güvenli yeniden deneme, tek BN/epoch commit.

**G12 uygulama kaydı.** O15, O04 izinli train kimliklerini epoch'a ayrılmış Mulberry32/Fisher–Yates akışıyla karıştırır. L016, O27'ye aynı split sürümü ve örnek/hedef sırasını bağlar. Biriktirmede mikro payları gerçek toplam paydaya bölünür. BN adayı önceki buffer sürümünü doğrular ve pencere dışına O29'a kadar çıkmaz. O18 train maskesini aynı backward izinde kullanır, eval RNG ve hedefi değiştirmez. S10 eğrisi temsili kayıttır. G12 ortak commit motor ve sahne problarıyla doğrulandı. Python canlı yürütme ve gerçek veri G20/G22'ye bağlıdır.

### G13 · Sınıf dengesizliği

- **Kaynak ve ön koşul** · #imbalance, M21/M14/M15, S12/S09, O21, V03/V06. G03/G09/G12.
- **Hesap ve gözlem** · Train desteğinden ağırlık, weighted hard CE ve gradyan payı. Seed'li replacement sampler, beklenen/gerçekleşen dağılım, tekrar ve grup desteği. Focal/CE analitik karşılaştırması ve sıfır destek guard'ı.
- **3B, kontrol ve bağ** · Sınıf destek hacminden loss katkısı ve sampler dalları. Örnek seçiminde pay/payda ve g ölçeği. L056/L057 ilgili moda açılır. Val metrikleri aday karşılaştırmasına girer.
- **Kabul** · [2/3,10/9,5/3], CE .942857, gradyan [2/7,5/7], 700 çekimde beklenen sınıf başına 233.333. Aynı seed aynı sıra, tekrar destek hesabı ve eval sampler koruması.

**G13 uygulama kaydı.** O21 aynı anda tek politika yayımlar. L056 aynı split sürümündeki train hard CE'de kullanılır. L057 yalnız O15'in O04 train üyelerini değiştirir. İki aşamalı eşit sınıf ve sınıf içi eşit örnek seçimi Pr(i)=1/(K n_y) verir. O27, tekrarları fiziksel örnek kimliği korunmuş benzersiz çekilişlerle taşır. S12'de örnek adresleri sınıf sayılarından analitik türetilir. Grup desteği yalnız yayımlanan O04 gerçek grup adresleriyle gösterilir.

### G14 · Sınıflandırma metrikleri ve eşik taraması

- **Kaynak ve ön koşul** · #metrics, M23, S13 ve S10 val/test bağı, O23, V05/V06. G09.
- **Hesap ve gözlem** · Gerçek×tahmin matrisi, TP/FP/FN/TN, precision/recall/F1, accuracy, balanced, macro/micro/weighted, top-k ve NLL. OvR gruplanmış skor, PR/ROC, AP ve AUC. Val ve test slotları izole. Metrik fonksiyonunu S13 satırlarıyla doğrula.
- **3B, kontrol ve bağ** · 3B satır/sütun hücreleri ve ID seçimi, pay/payda ve destek. Ayrı OvR score ekseni ve eşik taraması. Val özetini O19'a, hücreleri O24'e ve kilitli okuyucuyu G18 test açılışına bağla.
- **Kabul** · 100 kayıt, tam matris, accuracy .80, macro-F1 .766394 ve verilen toplulaştırmalar; iki eşikte TP/FP/FN/TN, AP .755556, ROC-AUC .666667. Tie ve sıfır payda, eşik sürüklemede sabit argmax.

**G14 uygulama kaydı.** O23, S13'teki 100 temsili satırın tamamıyla çalışır. Oranlarda sıfır payda tanımsızdır. Sabit sınıf macro-F1 tanımsız F1'i 0 sayar. Balanced ve macro recall gerçek desteği olan sınıfları, macro precision tanımlı precision satırlarını ortalar. Top-k, NLL ve Brier olasılık satırına bağlıdır. OvR eşik imleci bağımsız probda salt görünüm durumu olarak kalır. L064 canlı test yolu G18'de açılır.

### G15 · Val yürütümü, seçim ve early stop

- **Kaynak ve ön koşul** · #training, M19 ve M15/M17/M22/M23/M26 bağları, S09/S10/S11, O30/O19 ve O26 seçim portu, V04/V06. G12/G14.
- **Hesap ve gözlem** · Tam epoch snapshot'ı, eval/no-grad val CE ve macro-F1, distinct calibration satırları, majority baseline ve tek değişkenli aday kıyası. score>best+min_delta, patience, immutable kopya ve plateau. S10 epoch log replay.
- **3B, kontrol ve bağ** · Epoch zaman izi, val eğrisi, seçilen snapshot ve sayaç. Snapshot ve kayıtları O26/O25'e, stop ve metric sinyalini O15/O17'ye bağla. Kullanıcı epoch inceleyebilir, yeni val dalı açabilir.
- **Kabul** · S10 epoch 3 seçimi, epoch 5 stop ve sayaç 2. Tie eski checkpoint'i tutar, eksik val commit etmez, snapshot sabit kalır, ayrı kalibrasyon grubu seçime girmez ve val durum özeti sabit.

**G15 uygulama kaydı.** S10 Q04 replay'i temsili epoch kaydıdır. Seçim Q05'e çıkar ve test kilidi kapalı kalır. O30 bağlı val dalında tam yetkili örnek kümesini, θ/BN/optimizer kopyasını, sabit reçeteyi ve ayrı kalibrasyon gruplarını doğrular. O19 epoch'ları art arda okur, min_delta/patience kurallarıyla immutable en iyi adayı saklar. L054 yalnız aynı split'teki seçim sinyalini O15'e bağlar. L055 yayınlanan val CE günlükleriyle sürümlü plateau probunu besler.

### G16 · Checkpoint ve deterministik sürdürme

- **Kaynak ve ön koşul** · #repro, M26 ve M15/M17/M19, S14/S09/S10/S11, O26/O15, V04/V06. G12/G15.
- **Hesap ve gözlem** · Epoch sınırında sürümlü atomik kaydet/restore, optimizer ve scheduler, running BN, RNG/sampler, early-stop ve sayaçlar. Resume ve inference şemaları. Aynı yerde kesintisiz ve serializasyon sonrası devam.
- **3B, kontrol ve bağ** · İki koşu izi step 66'da ayrılır. Checkpoint bölümleri ve eşleşen alanlar seçilebilir. E14 ve control.resume_batch_plan mevcut geçmişi koruyan dala, hatalar bekleme durumuna.
- **Kabul** · Epoch 3→4 ve step 66→67, S14 matching_fields tam eşleşir. Inference paketi eğitim durumundan ayrı şemadadır. Kırpılmış veya digest uyuşmaz checkpoint ve farklı recipe/split reddi.

**G16 uygulama kaydı.** O26, epoch sınırında sürümlü canonical JSON ve SHA-256 kullanır. E14, fingerprint ve tam girdi sözleşmesini doğrulayıp yeni Q02 dalı açar. S14 analitik fixture, L060 üzerinden O15 sırasını, O17 AdamW adımını ve ayrı RNG imleçlerini geri yükler. O19 yayını varsa L058 seçimi kimliği görünür. S14 çıkarım JSON'u yalnız θ, BN, politika ve bağımlılık kimliklerini içerir. S10 test yetkilendirmesi ve L059 G17–G18 kapsamındadır.

### G17 · Kalibrasyon ve reddetme politikası

- **Kaynak ve ön koşul** · #metrics, M25, S10/S13, O25/E12, V05/V06. G14/G15.
- **Hesap ve gözlem** · Stabil softmax z/T, val-only deterministic golden-section log T [log(.05),log(20)], 80 adım veya aralık ≤1e−8 ve kaynak tie kuralı. Reliability bin, ECE, NLL/Brier, coverage ve selective accuracy.
- **3B, kontrol ve bağ** · Logit vektöründen güven hacmine T karşılaştırması. Bin seçimiyle örnek desteği ve kabul çizgisi. Q05 val taslağı O26'ya. S13 bağımsız demo ayarları kendi izini yönetir.
- **Kabul** · T=1→2 argmax değişmez, ECE .15, coverage .5 ve accept accuracy 1, confidence=τ kabul, sıfır kabulde null. Boş kova ve T=1 tie. Test kaynaklı fit reddi.

**G17 uygulama kaydı.** S13 temperature ve reliability kaynak probları ayrıdır. O25 yalnız Q05/O30 L053 kalibrasyon portundan fit eder. E12, arşivlenmiş sonuç ve T=1 karşılaştırmasını açar. Varsayılan bağlı val raporu `o25-f64-v1` için [0,.2,.4,.6,.8,1] kova kenarlarını kullanır ve taslakta saklar. O26 L059 taslağını θ, split ve reçete eşleşmesiyle dondurur. Eşik val üzerinde kullanıcı girdisiyle seçilir, kaynak otomatik bir politika seçme hedefi tanımlamaz. L066 test raporu G18 kapsamındadır.

### G18 · Dondurulmuş çıkarım ve kilitli test

- **Kaynak ve ön koşul** · #inference, M22/M26/M19/M23/M25, S10/S13/S11, O26/O22/E07–E10, V04/V05/V06. G04/G08/G09/G14–G17.
- **Hesap ve gözlem** · Immutable paket, protokol fingerprint ve O22 alt zinciri deterministik prep→eval→logit→karar→gerçek etiket. S10 epoch 3 ve S13 standalone aynı kaynağa bağlı. Testte no-grad, sıfır weight/BN/optimizer/scheduler mutasyonu. Reddedilen örnekler tam argmax ölçüsünde kalır.
- **3B, kontrol ve bağ** · Seçimden parmak izi ve kilide, kareden logit, confidence ve karara, satırdan metrik hücresine. Fixture görüntü adresi veya varsa gerçek kare. Test isteği ve geçmiş seçimi.
- **Kabul** · Yanlış fingerprint, eksik kilit, yanlış split ve karar öncesi etiket reddi. S10→S13 ve doğrudan S13 aynı kimlikli 100 satır ve .80, sıfır update ve sabit digest. Tek kare etiketsiz çıkarım.

**G18 uygulama kaydı.** O26, E07 ile model/fixture kaynağı, veri/split üyeliği, giriş reçetesi, karar ve metrik protokolünü canonical SHA-256 zarfında bağlar. E08 aynı fingerprint ile Q07'ye geçer. O22, etiketsiz karar sonrasında yetkili örnek/grup anahtarıyla gerçek etiketi ekler. E09, L064/L065/L066'ya aynı immutable satırları ve sıfır güncelleme denetimini yayımlar. S10 ve S13 aynı replay paketidir. Yerel veri yolu, gerçek split, O19 model seçimi ve aynı O27 reçetesi varsa seri eval yapabilir. Tek kare S02/S06 analitik modeliyle çalışır.

### G19 · Hata dilimleri ve grup belirsizliği

- **Kaynak ve ön koşul** · #metrics, M24, S13, O24, V05/V06, CE038/CE039. G14/G18.
- **Hesap ve gözlem** · Confusion hücresi→örnek/grup, kamera ve ışık dilimi, düşük destek ve incelenecek neden. 1.000 seed'li grup bootstrap, replacement, aynı grubun tüm kareleri, doğrusal yüzdelik ve geçersiz tekrar sayısı.
- **3B, kontrol ve bağ** · Hücreden örnek rafı ve grup demetine zoom. Gerçek görüntü varsa açılır, fixture satırı metadata ile incelenir. Dilim desteği ve metrik. Sorunlu dilimden kaynak planına yeni veri/ölçüm dalı.
- **Kabul** · Pul→somun 5 kayıt, 10 fiziksel grup, L065/L067 join, aynı seed bootstrap; tekrarlanan grup çift katkı; yalnız matristen aralık üretilmemesi. Sabit test fingerprint ve ölçüm.

**G19 uygulama kaydı.** O24, L065 ve L067'yi aynı fingerprint, protokol ve hücre sırasıyla birleştirir. S13'te 100 kare, 10 grup ve pul→somun beş kayıt. Seed 17, Mulberry32 `S13/O24/group-bootstrap-v1`, 1.000 tam grup örneği. S13 accuracy %95 yüzdelik aralığı [.69,.90]. `o24-support-v1` görsel notu 20'nin altındaki fiziksel grup desteğini sınırlı işaretler. Neden kanıtlanana kadar `incelenecek`. Yeni çekim taslağı ayrı E11 dalı ve yeni ölçüm protokolü gereksinimi taşır.

### G20 · Canlı küçük CNN motoru ve Scenie entegrasyonu

- **Kaynak ve ön koşul** · #contract/#training/#architecture/#inference, S09 ve M04–M19/M21–M26. G01–G19 arayüzleri, Python ve kurulacak uyumlu PyTorch CPU.
- **Hesap ve gözlem** · Ortak iz şemasında canlı decode/fit, S06 topolojisi, autograd backward, AdamW ve val/test. Seed 17, batch 32, accumulation 1, LR .001, weight decay .01 yalnız conv/head ağırlıkları, scheduler none, en çok 20 epoch ve early stop. Olay başına ilerleyen yerel köprü ve atomik arka uç transaction.
- **3B, kontrol ve bağ** · Analitik, fixture ve canlı yollar ortak adresleme/geometri kullanır. Yerel veri bağlama, eksik port, işlem durumu, gerçek pencere ve gradient, batch/epoch, immutable eval, restart ve resume.
- **Kabul** · Otomatik test için analitik küçük dosya kümesiyle alım→train→val→kilitle→test, açık analitik köken. PyTorch–JS küçük sayısal çapraz test, no-grad/digest, timeout/iptal/retry ve canlı servissiz açılış. Saha kabulü G22.

**G20 uygulama kaydı.** `simlearn-cpu-v1` PyTorch 2.8.0 CPU float32, tek iş parçacığı ve deterministik işlemler kullanır. O31, O05 ve S06/S09 uygulaması backend'de, Scenie aynı-origin köprüden hazırlanmış adayı alır. O29 önceki sürüm ve token doğrulanınca θ, BN, AdamW ve sayaçları tek commit'te yayımlar. E14 CPU resume aynı veri, split, reçete ve ortamda yeni sahne dalı açar. E07–E09 aynı readonly modeli eval/no-grad ve test sonu digest ile denetler. S02 geometrisinden analitik QA ve bağlanmış gerçek holdout yolları ayrı köken taşır.

### G21 · Transfer planı ve ResNet18 yürütücüsü

- **Kaynak ve ön koşul** · #transfer, M20/M13 ve veri/forward/optimizer/ölçüm portları, S11, O20, V04/V06. G08/G16/G18/G20. Geometri ve parametre planı kaynak reçetesiyle açılır. Gerçek forward için resmi ağırlıklar, canlı kıyas için onaylı veri.
- **Hesap ve gözlem** · ResNet18 topology/shortcut/stride/maxpool/GAP, IMAGENET1K_V1 transform, 512→3. Faz 1 backbone eval+frozen, head 1e−3. Faz 2 layer4 non-BN 1e−4 ve head aynı LR. BN affine/buffer dondurulur, başlık optimizer anları korunur.
- **3B, kontrol ve bağ** · Alternatif backbone, shortcut, freeze maskesi, iki LR grubu, BN modu ve 64×64/224×224 reçete. Seçili layer cevabı ve gradient canlı izden. O05/O28/O16/O17 ve ortak val/test yolu.
- **Kabul** · 1.536+3=1.539 parametre, iki fazın maskesi ve LR geçişi, sabit BN affine/running, head optimizer state preservation ve Torchvision referans shape/transform. Ağırlıksız plan görünür, canlı komut Q01. Gerçek ağırlık ve veri G23'te doğrulanır.

**G21 uygulama kaydı.** S11/O20 planı dosyasız açılır. Resmi ResNet18 `IMAGENET1K_V1` dosyası SHA-256 ile doğrulanınca CPU dalı aynı O29/O30/O19/O26/O22 yürütümünü kullanır. Resmi Torchvision tensor transform 256 kısa kenar ve 224 center crop verir. Faz 1 yalnız 1.539 head parametresini açar. Faz 2 ek 8.388.608 layer4 non-BN ağırlığını 1e−4 ile açar. Head 1e−3 ve AdamW anları korunur. Faz değişiminde yeni dal ve patience sayacı açılır, eski best karşılaştırması saklanır. BN affine ve running tamponları iki fazda sabittir. Yerel analitik CPU kabulü G21, saha kıyası G23 kapsamındadır.

### G22 · S09 canlı girdi kabulü ve uçtan uca doğrulama

- **Kaynak ve ön koşul** · S09, M04–M19/M21/M26 ve M22–M25 ölçüm yolu, V01–V06. G20 ve onaylı gerçek veri/manifest. Transfer ağırlığından bağımsız.
- **Hesap ve gözlem** · Grup disjoint, train-only fit, onaylı veri sürümüyle gerçek train/val/locked test, checkpoint ve resume. Ölçülen skor ve cihaz bilgisi koşuya kaydedilir.
- **3B, kontrol ve bağ** · Gerçek kare→piksel→konvolüsyon→gradyan→checkpoint→hata aynı kimlik zincirinde. İşlem sırasında etkileşim ve duraklamada geçmiş.
- **Kabul** · Gerçek veride denetimli uçtan uca koşu, CPU/PyTorch ortamı ve split kaydı, canlı iz kökeni/seçili tensor paritesi, kilit ve performans testleri.

### G23 · S11 canlı transfer kabulü ve karşılaştırma

- **Kaynak ve ön koşul** · S11 ve M20 ile bağlantılı mekanizmalar, #transfer, V01–V06. G21, onaylı hedef veri ve doğrulanmış IMAGENET1K_V1 ağırlığı. G22 koşusu aynı protokolde kıyas için gerekir.
- **Hesap ve gözlem** · Frozen head-only/partial unfreeze koşuları, sürüm/optimizer/BN kanıtı, resmi dönüşüm paritesi, aynı görev/split ile scratch kıyası. Seçimden sonra kilitli test.
- **3B, kontrol ve bağ** · Transfer dalından iki fazın gerçek katman izine ve aynı sınıf sırasıyla val/test ölçülerine geçiş. Her dal kendi veri ve ağırlığıyla çalışır.
- **Kabul** · Resmi model hash/kimlik, seçili layer şekli ve çıktı paritesi, freeze, iki LR, kararlı resume, gerçek tahmin ve sıfır test mutasyonu. S01–S14 aynı uygulamada erişilebilir ve önceki kabul testleri tekrar geçer.

## 5. Açık teknik girdiler ve uygulama kararları

| Kimlik | Bulgu ve etki | Planlanan çözüm |
|---|---|---|
| AÇ01 | Paket görüntü dosyası, gerçek parça manifesti/etiketi, çekim izin bilgisi ve bağımsız gerçek test grupları taşımıyor. | G20 giriş ve analitik duman testi kurulabilir. G22/G23 gerçek kabulü Q01. Onaylı görüntü, etiket, fiziksel grup, kamera/ışık, izin/köken, split stratejisi ve holdout gerekir. S01/S13 adresleri temsili veri portudur. |
| AÇ02 | G21'de R21 resmi IMAGENET1K_V1 dosyası doğrulandı. SHA-256 `f37072fd47e89c5e827621c5baffa7500819f7896bbacec160b1a16c560e07ec`. | Yerel çalıştırmada `SIMLEARN_RESNET18_WEIGHTS` ile aynı dosyayı bağla. Torchvision 0.23.0+cpu referansı, iki faz ve analitik CPU test doğrulandı. Gerçek hedef veri ve G22 kıyas koşusu G23 için bekliyor. [Resmi model dosyası](https://download.pytorch.org/models/resnet18-f37072fd.pth) |
| AÇ03 | S01 kota ataması önceden etiketli, P07/P12 ayrı sızıntı mini manifesti. Yakın kopya ve blur eşiği, ayrıntılı split optimizasyonu tanımlı değil. | G02/G03'te yakın kopya bağ girdisi, sürümlü kalite politikası ve deterministik grup ataması. Kota kaydını olduğu haliyle denetle. Gerçek atama birleşik gruplarda kota sapmasını azaltır ve holdout çözümsüzlüğünü gösterir. |
| AÇ04 | S02 piksel beklentisi pre-resize probu. Resize koordinat/border semantiği kesinleştirilmemiş. S11 train augment reçetesi serbest. | G04: triangle-centers-v1 ve bağımsız 4→2 rasyonel oracle kaydedildi. G21: resmi eval transform ve etiket koruyan transfer train reçetesi. |
| AÇ05 | M09/S04 padding 0, S06 padding 1. S05 train→eval sıralı. S07 BN/dropout/max pool kullanmayan mikro ağ. S02/S12 C04 bağlamı içerir ve O04 doğrudan yürütülmez. | Öncelik açık senaryo override'ı→aktif mimari→parametre varsayılanı. C04 bağlamı senaryo kaydında kalır. C22↔C25 val-fit ve post-test rapor portlarıyla gösterilir. |
| AÇ06 | S09/S11 üst zincirinde ilk O04/O20 öncesi task/manifest hazırlığı örtük. S09 val metriği O30→O23 alt çağrısı. S14 hazır RNG iç durumu/sampler sırası yok. | E02 ile upstream portları hazırla, kaynak sıra ve alt kimliği koru. S14'te sürümlü PRNG, açıkça işaretlenmiş deterministik sıra/split girdisi ve AdamW ana reçetesiyle iki dalın gerçek durumunu karşılaştır. |
| AÇ07 | O17 plateau ayrıntı parametreleri, O25 eşik seçim hedefi ve bazı kıyaslar tam tanımlı değil. S13 OvR/reliability alt örnekleri bağımsız. | G11 scheduler birimi ve parametreleri açık reçete ve testle. Varsayılan T=1 ve reddetme kapalı. İsteğe bağlı τ val üzerinde bir ayar veya önceden tanımlı hedefle sürümlenir. CE039 değişikliği bağımsız test gerektirir. |
| AÇ08 | Özel Scenie kamerasında host reset ve Space kısayolunu kapatır. applyParams sonrası update(t,0) gelebilir. CSP ayrı HTTP porta doğrudan bağlantıyı engeller. | G01 host playback düğmesi ve sahneye ait kamera/step/reset, G20 loopback aynı köken köprüsü. Duraklamaya eşzamanlı istek, sahne geçişi/iptal ve bağımsız analitik çalışma tarayıcıda doğrulanır. |
| AÇ09 | S10 replay E10 ile Q04'e girer. Q04→Q03 devamı ve Q03→Q04'ün canlı epoch guard'ı, sonraki fixture epoch'un nasıl açıldığını tanımlamaz. E13/E14/E15 bazı geçişleri Q dizisi dışında kendi state_policy alanlarında açıklar. | G15'te S10 Q04 içinde replay imleciyle her fixture epoch'u O19'a besler, E06 stop ile Q05'e çıkar. Q03/E05 canlı eğitimle sınırlı kalır. G01/G16 E13/E14/E15 state_policy alanlarını ve replay ayrımını sözleşme testinde doğrular. Kaynak olay ve durum kimlikleri korunur. |

Gerçek cihaz gecikmesi ölçülürse warm-up, cihaz, batch, p50/p95 ve ayar birlikte kaydedilir. Grup bootstrap bir belirsizlik özetidir, az grup desteği arayüzde görünür. Gerçek veri performans eşiği tanımlanırsa test açılmadan protokole girer. Mevcut paket canlı başarı eşiği belirlemiyor.


## 6. Nihai sistem doğrulaması

- ZIP’in dört JSON üyesindeki kimlik ve sözleşme kayıtlarının tamamı sahne varlıklarıyla eşleşir. Sayısal beklenen sonuçlar arşivden testlere alınır. CE ve L ilişkileri seçili bölümün teknik bağlantılarında incelenebilir.
- Genel görünümde 21 3B bölüm işareti, yakın görünümde tek istasyonun ayrıntısı. Gezinme ve port incelemesi teknik parametrelere yazmaz. E09 yayını test satırlarını parmak iziyle arşivler. O24 hücre ve satır sözleşmesi aynı parmak izine bağlıdır.
- G22 ve G23 saha kabul koşulları Bölüm 4’teki sırayla açık. ResNet18 dosyası ve analitik CPU uçtan uca desteği doğrulanmıştır. Saha metriği için AÇ01 ve aynı protokole ait scratch referansı gerekir.
- Görsel kabul görselleri ve komutlar [PROGRESS.md](PROGRESS.md#nihai-sistem-doğrulaması) içindedir. SwiftShader kare ölçümü uygulama ve yerleşim regresyonunu karşılaştırır. Hedef GPU ölçümü ayrıca yapılır.

## 7. Süreç rotaları ve katman sürekliliği

- Genel yerleşim veri hazırlığı, ileri geçiş, katmanlar ve eğitim, doğrulama ve test, yan dallar ve canlı modlar için beş platform içerir. Ön sırada Veri kökeni → Gruplu bölme → Mini-batch → RGB ve tensör soldan sağa dizilir. RGB çıkışı yükseltilmiş ileri geçiş platformuna, CNN topolojisinden de karar ve kayıp alanına bağlanır. İstasyon geometrisi ve odak kameraları ortak %14 ölçeği kullanır.
- S02 analitik RGB girdisi L017 üzerinden CNN’e, başlık logitleri L038 üzerinden etiketsiz karara taşınır. Kaynak pikselin katkısı gerçek resize izinden kontrol edilir. Seçilen çıkış koordinatı ilk blokta ilgili alıcı alanın inceleme konumuna karşılık gelir.
- S02/S06 yakın görünümü, görüntü yüzeyi → piksel bileşenleri → sayısal kanal katmanları → NCHW aktarımı → seçili CNN hücresi → GAP ve O07 → O14 olasılıkları sırasını izletir. Kamerada ön ve arka düzlemler ayrılır. L017 taşıyıcısı seçili örneğin üç gerçek kanalını, L038 taşıyıcısı aynı örneğin logitlerini görselleştirir.
- Her yakın görünüm yayımlanmış veya seçili adımda açılmış hesap değerlerini çizer. CNN’de 5 × 5’e kadar gerçek hücre örneklemi, seçili konvolüsyon kanalının pencere terimleri, BN istatistiği, ReLU kapısı, MaxPool kazananı ve GAP toplamı motor izinden çözülür. O14’te fotoğraf örnek kimliğini, logit düğümü hesap girdisini gösterir. Tek adım animasyonu hesap geçmişine adım eklemeden ilerler.
- S07 kaynak işaretçileriyle aynı mikro girdi kullanılır. O09/O08/O10 ve O07 yayınları L029/L031/L033 boyunca bağlıdır. O16 yayımlanan aynı ileri geçiş cache’ini kullanır. O17 güncellemeden sonra aynı girdinin ileri geçişini tekrarlar.
- S01 köken, split ve train planı L004/L007 ile bağlıdır. L016 sonrası yerel kare ve train fit gerekir. S10 epoch seçimi E07/E08 kapılarıyla test, metrik ve hata kaydına gider. Gerçek saha kabulü G22/G23 kapsamındaki veriyi gerektirir.
- Akış aktarımı yayınlanmış çıkışla ve kullanıcı komutuyla gerçekleşir. Bir sonraki bölüm bağ girişinde aynı portu kullanır. 3B taşıyıcı yayın kimliğine bağlı görsel göstergedir. Genel koridorlar kaynak sözleşmesindeki olası yönleri gösterir. Oluşturulan teknik dallar ve serbest kamera ayrı tutulur.
