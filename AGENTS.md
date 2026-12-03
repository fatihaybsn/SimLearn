# SimLearn geliştirme talimatları

SimLearn, bilgisayar mühendisliği temellerini bilen bir kullanıcının teknik sistemleri serbestçe inceleyebileceği Three.js ve Scenie simülasyonudur. İlk araştırma paketi, üç sınıflı tek etiketli CNN görüntü sınıflandırmasını kapsar. Kullanıcı simülasyonu kullanır. Rutin mimari, hesaplama ve tasarım kararlarını geliştirici alır.

## Kaynak ve kapsam

- `CNN_Teknik_Arastirma_ve_SimStep.zip` içindeki `technical.md`, `concepts.json`, `scenarios.json`, `mechanisms.json` ve `simulation.json` birlikte doğruluk kaynağıdır. ZIP ve önceki çalışmalar korunur. Girdi değiştiğinde beş dosyayı birlikte yeniden değerlendir.
- `PLAN.md` mimari ve aşama kabulünü, `COVERAGE.md` kaynak kimliklerinden uygulanacak bileşene ve teste izi, `PROGRESS.md` fiilî durumu tutar. Kod yazmadan önce ilgili kayıtları oku. Kaynaktaki C, B, X, CE, M, S, Q, O, L, E, V ve parametre kimliklerini sakla. Sapmayı kaydet, gerekçelendir ve regresyon testiyle sabitle.
- A kategorisinin tamamını kaynak derinliğinde uygula. Derinlik 2 mekanizmanın işleyişini ve seçeneklerini, derinlik 3 hesaplamayı, operandları ve ara değerleri açar. B başlıkları bağlam düzeyindedir. X başlıklarının uygulama sınırı `COVERAGE.md` içindedir. Eksik girdi ve sözleşme belirsizliğini açıkça göster. Analitik deney, temsili kayıt ve canlı sonuç her zaman kökenini taşır. Koşullu canlı dalın eksik girdisi diğer dalları engellemez.
- Formül, birim, indeks, işaret, katman ve sürüm gerçek motor kaydına dayanır. Motor kurallarını görsel zorluk nedeniyle çıkarma. Kaynakta eşiği veya sonucu tanımlanmayan kararları gerekçeli ve sürümlü mühendislik kararı olarak kaydet.

## Hesaplama, Scenie ve sahne

- Motoru Three.js, DOM, kamera ve kare saatinden bağımsız tut. Render, sürümlü durum ve izlerin salt okunur tüketicisidir. İşlem adımı yeniden oynatılabilir ve seed/RNG ile tekrarlanabilir olmalıdır. Ekrandaki yuvarlama motor hassasiyetinden ayrıdır. Güncelleme atomik ve yeniden denemeye dayanıklı olmalıdır.
- Bir veri/deney dalına ait `sample_id`, tensör, ağırlık, checkpoint ve protokol kimlikleri bağlı kalır. Senaryolar yalnız kaynakta tanımlı veri referanslarını paylaşır. Parametre değişikliği yeni dal açar ve etkilenen çıktıyı geçersiz kılar. Görünüm olayları yalnız kamera, seçim ve geçmiş imlecine yazar. Test ilişkilerinde fingerprint, salt okunur snapshot, karar-sonrası etiket ve sıfır durum mutasyonu aranır.
- Resmi Scenie becerisi ve kurulu sürüm sözleşmesini kontrol et. Tek sahnede `metadata.json`, `scene.js`, `host.js` ve göreli modül/varlık yolları kullan. Renderer, CSS2D etiket sistemi ve animasyon döngüsünün sahibi Scenie'dir. Teknik akışı `scene.js/update(t, dt)`, kamera işini `host.js/updateView(dt, camera)` ile bağla. Özel kamera için `bindInput(canvas, camera)` kullan ve host kamerasını konumlandır. `update(t, 0)` teknik adım tüketemez. `applyParams` mevcut sahneyi korur. Tek seferlik kullanıcı komutları ve teknik parametre değişiklikleri ayrı işlenir. Kullanılan Worker, Object URL veya benzer dış kaynakları sahne kapanışında bırak.
- Genel ve yakın görüş, serbest bakış, çeviri, zoom, mekanizma odağı, kamera sıfırlama, oynat/duraklat, tek adım, baştan başlat ve hız sun. Duraklatılan snapshot'ta gezinme ve inceleme sürer. Giriş odağı ve Scenie kısayollarına saygı göster.
- Mekânsal ilişkileri gerçek veri ve kontrol bağlantıları belirler. Tensör, pencere, kanal, filtre, model katmanı, grup ve gradyanı hacimsel veya katmanlı nesneler olarak incelet. Grafik, matris ve formülleri bağlandıkları 3B nesnenin ayrıntısı olarak yerleştir. Ortak sahneye gerçek bağların koşullarını, öğrenme geri dönüşünü ve test kilidini yansıt. Dashboard, ders akışı ve dekoratif hareket ana deneyim kapsamı dışındadır.
- Renk, çizgi türü, şekil ve etiket birlikte anlam taşır. Seçimde ilişkiyi güçlendir, genel görünümde ayrıntıyı azalt, yakın görünümde gerçek değeri aç. Kamera geçişi ve bağlantı vurgusu teknik durum üretmemelidir. Dış görüntü dosyası yoksa durumu belirt. Sentetik görseller yalnız kaynakta tanımlanan analitik girdiler veya açıkça işaretli geometri temsilleri olabilir.

## Test ve tamamlanma

- Her aşamada kaynak verisine bağlanan sayısal ve durum testleri çalıştır. Geçersiz şekil, eksik port, negatif sınır, kilit, tekrarlı commit ve alan izolasyonunu ilgili aşamada doğrula. Analitik toleransı kaynak belirler. Canlı arka uçta dtype, cihaz ve referans toleranslarını açıkça kaydet.
- Aşamayı mevcut sahnenin normal girişinden aç. `scenie validate scenes/simlearn-cnn` ve Node/motor testlerine ek olarak gerçek tarayıcıda genel/ayrıntılı görüş, girişler, kare hızı, okunabilirlik ve komşu mekanizmayla bağlantıyı denetle. İlgili E/O/V kimliklerini, doğrulanmış girdiyi ve sonucu `PROGRESS.md`'ye yaz. Canlı doğrulama, gereken girdiler sağlandığında yapılır ve o zamana kadar engelli tutulur.
- Çalışan bileşenleri, örnekleri ve geçmişi koru. Kaynak değerleriyle uyuşmazlıkta formül ve bağımsız referansla incele. Beklenen değeri sessizce değiştirme. Aşama sonunda `COVERAGE.md` ve `PROGRESS.md` fiilî kanıtı, `PLAN.md` değişen kabul/bağımlılığı yansıtır.

## Aşamalı çalışma protokolü

Kullanıcı **“Sıradaki aşamaya geç.”** dediğinde aşağıdaki adımları uygula.

1. Araştırma paketini ve ilgili proje talimatlarını incele.
2. `PLAN.md`, `COVERAGE.md` ve `PROGRESS.md` dosyalarını oku.
3. Bağımlılıkları karşılanmış sıradaki tamamlanmamış aşamayı belirle.
4. Yalnızca o aşamayı gerekli bütün teknik ve görsel ayrıntılarıyla geliştir.
5. Mevcut sisteme entegre et.
6. Hesaplamaları, etkileşimleri, görsel kaliteyi ve entegrasyonu test et.
7. Tespit edilen sorunları gider.
8. Kalıcı proje dosyalarını güncelle.
9. Çalışan sonucu kullanıcıya sun.
10. Sonraki aşamaya kendiliğinden geçme.

Bir değişiklik istenirse önce ilgili aşamayı düzelt, etkilenebilecek önceki bileşenleri kontrol et ve kayıtları güncelle. Test edilmemiş veya zorunlu kabul koşulları karşılanmamış aşamanın durumu tamamlanmış olamaz. İlk geliştirme aşaması için kullanıcı komutu beklenir.
