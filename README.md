# SimLearn

SimLearn, bir CNN görüntü sınıflandırıcısının çalışma mekanizmalarını Scenie ve Three.js ile keşfedilebilir bir 3B ortamda gösterir. G01–G21 erişilebilir. G22–G23 saha kabulü için onaylı görüntüler ve grup manifesti gerekir. Denetim durumu [PROGRESS.md](PROGRESS.md) içinde.

## Kurulum ve çalıştırma

Node.js 24 ve npm gerekir. Doğrulanan Node.js sürümü `.nvmrc` içinde kayıtlıdır. Komutlar Windows, macOS ve Linux üzerinde proje kökünden çalışır.

```sh
git clone --branch simlearn/remaining-stages https://github.com/fatihaybsn/SimLearn.git
cd SimLearn
npm ci
npm test
npm run validate
npm start
```

Var olan klonda proje klasöründe `git switch simlearn/remaining-stages`, ardından `git pull --ff-only origin simlearn/remaining-stages` çalıştır ve bağımlılıkları `npm ci` ile kur.

Tarayıcıda [SimLearn sahnesini](http://127.0.0.1:3471/?scene=simlearn-cnn) aç. Tarayıcı WebGL 2 desteklemeli.

## İlk deneme

1. Alt çubuktaki **Ana akış** menüsünden **S02 · Pikselden karara** seç ve **Akışı başlat** düğmesine bas.
2. RGB galerisinde kareye tıklayıp bir piksel seç. **Tek adım** veya **Play** ile görüntünün küçültülmesini, doldurulmasını ve üç sayısal kanalın NCHW paketine girmesini izle. Çıkış yayımlandığında **Sonraki bölüme aktar** açılır.
3. CNN’de aynı kareyi takip et. Özellik yüzeyine tıklayarak hücre seç. Küresel hesap düğümünde pencere terimleri, BatchNorm istatistiği, ReLU çıkışı ve MaxPool kazananı görünür. GAP ve tam bağlı başlıktan sonra aynı örneğin üç olasılığı **Karar ve kayıp** alanında açılır. **Giriş / işlem / çıkış** örnek kimliğini ve tensör sürümünü gösterir.

**S01 · Kaynaktan batch planına** manifest, fiziksel grup ayrımı ve train sırasını takip eder. RGB adımı için yerel train karelerini **Veri kökeni** bölümünden manifestle birlikte bağla. **S07 · Bir ağırlık güncellemesi** aynı mikro girdiyi konvolüsyondan yeni ileri geçişe kadar izletir. **S10 · Val seçiminden hata kaydına** temsili epoch verisinden kilitli rapora gider. Test sırasında **Protokol ve tek kare girdisi** panelinde dondurma ve test düğmelerini kullan.

**Serbest incele**, Explore menüsü ve 3B bölüm etiketleri tek tek mekanizmalara eriştirir. **Teknik bağlantılar** iki portu ve kaynak koşulunu gösterir. **Genel · G** tüm sahneyi, **Odaklan · F** seçili bölümü gösterir. Sol tıkla seç, sol tuşa basılı sürükleyerek etrafında dön, sağ tuşla sürükleyerek görüntüyü kaydır. Tekerlek veya +/− yakınlığı ayarlar. W/A/S/D yatay hareket, Q/E alçalma ve yükselme, ok tuşları bakış içindir. Shift daha hızlı hareket ettirir. Alt çubuktaki **Kamera** panelinden de aynı hareketleri yapabilirsin.

Scenie 0.1.2 komut listesi için `node scripts/scenie.mjs help` kullan. Çalışan sahne dosyalarındaki değişiklikleri görmek için tarayıcı sayfasını yenile.

## Bağımlılıklar ve port

`npm ci`, Scenie ve Three.js sürümlerini kilit dosyasından kurar. Komutlar projeye ait geçici Scenie yapılandırmasını kullanır. Varsayılan port 3471. Başka bir port kullanmak için `npm start` öncesinde ortamda `SIMLEARN_PORT` değerini ayarla ve tarayıcı adresini güncelle.

## PyTorch CPU ile canlı çalışma

Python 3.12 ile bir sanal ortam aç. CPU bağımlılıklarını yükle ve yerel köprülü Scenie girişini başlat.

```sh
python -m venv .venv
# Linux ve macOS
source .venv/bin/activate
# Windows PowerShell için .venv\Scripts\Activate.ps1 kullan
python -m pip install --extra-index-url https://download.pytorch.org/whl/cpu -r backend/requirements.txt
npm run test:live
npm run start:live
```

[Canlı CNN görünümünde](http://127.0.0.1:3471/?scene=simlearn-cnn&mode=live) **Explore** sekmesini aç. Analitik QA dalı S02 geometrisinden türetilmiş JPEG/PNG sözleşmesini CPU motorunda yürütür. Yerel veri için önce **Veri kökeni** ve **Gruplu bölme** alanlarından manifest, görüntüler ve holdout yayımla. Canlı eğitimde bir adım adayı hazırlar, sonraki adım commit eder. Epoch sonunda JSON checkpoint indirilebilir ve E14 ile aynı veri, split, reçete ve ortamda geri yüklenebilir.

Varsayılan Python komutu `python3`. Windows PowerShell’de proje klasöründe aşağıdaki komutlarla aynı yorumlayıcıyı ayarla.

```powershell
py -3.12 -m venv .venv
$env:SIMLEARN_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
& $env:SIMLEARN_PYTHON -m pip install --extra-index-url https://download.pytorch.org/whl/cpu -r backend/requirements.txt
npm run test:live
npm run start:live
```

`npm start` analitik ve temsili sahneleri Python olmadan açar. Aynı portta `npm start` ve `npm run start:live` için ayrı çalışma oturumları gerekir.

## ResNet18 transferi

[ResNet18 planı](http://127.0.0.1:3471/?scene=simlearn-cnn&mode=transfer) `npm start` ile açılır. Resmi Torchvision CPU yürütümü için aynı sanal ortama ek bağımlılıkları kur, [resmi IMAGENET1K_V1 dosyasını](https://download.pytorch.org/models/resnet18-f37072fd.pth) yerelde sakla ve dosya yolunu `SIMLEARN_RESNET18_WEIGHTS` ile ver.

```sh
python -m pip install --extra-index-url https://download.pytorch.org/whl/cpu -r backend/requirements-transfer.txt
export SIMLEARN_RESNET18_WEIGHTS=/tam/yol/resnet18-f37072fd.pth
python tests/live/transfer.py
npm run start:live
```

PowerShell’de dosya yolunu örneğin `$env:SIMLEARN_RESNET18_WEIGHTS = 'C:\Modeller\resnet18-f37072fd.pth'` ile ver.

**ResNet18** panelinden ağırlık SHA-256 değerini doğrula ve CPU dalını başlat. İlk val yayınının ardından canlı panelde **Faz 2 · layer4 aç** komutu kullanılabilir. Saha kabulü için onaylı parça manifesti, görüntüler ve bağımsız holdout gerekir.

## Bulut çalışma alanı

GitHub Codespaces veya bir Linux sunucusunda aynı komutları çalıştır. Scenie, bulut makinesinde `127.0.0.1` üzerinde dinler.

- Codespaces içinde **Ports** sekmesinden 3471’i özel olarak yönlendir. Açılan HTTPS adresinin sonuna `/?scene=simlearn-cnn&mode=transfer` ekle.
- SSH ile bağlandığın bir sunucuda yerel bilgisayarından `ssh -L 3471:127.0.0.1:3471 kullanıcı@sunucu` komutunu çalıştır. `npm start` komutunu sunucuda aç ve yerel tarayıcıdan yukarıdaki sahne bağlantısını kullan.

## Tarayıcı doğrulaması

İlk terminalde `npm start` açık kalsın. İkinci terminalde aynı proje klasöründen aşağıdaki komutlarla Chromium veya Chrome'u kullan. Özel port için `SIMLEARN_BROWSER_URL`, ekran görüntüleri için `SIMLEARN_BROWSER_OUTPUT` ayarlanabilir.

```powershell
$env:SIMLEARN_CHROMIUM_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run test:browser
```

```sh
SIMLEARN_CHROMIUM_PATH=/usr/bin/chromium npm run test:browser
```

Aynı ayarlarla `npm run test:flow` dört ana akışın aktarımlarını ve kilitlerini sınar. `node tests/browser/camera.mjs` gerçek kamera hareketlerini, arayüz odağını ve duraklatılmış hesap sürümünü denetler.

Yazılım WebGL ortamında `SIMLEARN_SOFTWARE_GL=1` kullanılabilir. CPU akışı ve ağırlık sorgusu için `npm run start:live` açıkken `SIMLEARN_BROWSER_LIVE=1` ile aynı testi çalıştır.

## Proje kayıtları

- [Araştırma paketi](CNN_Teknik_Arastirma_ve_SimStep.zip) ve [kaynak sahneler](scenes/)
- [Testler](tests/) ve [tarayıcı doğrulama görselleri](tests/evidence/)
- [Geliştirme talimatları](AGENTS.md), [plan](PLAN.md), [kapsam izi](COVERAGE.md) ve [durum kaydı](PROGRESS.md)

`npm test` hesaplama ve kaynak sözleşmelerini, `npm run validate` ise ana sahneyi ve üç Scenie örneğini denetler. GitHub Actions bu kontrolleri Linux ve Windows üzerinde çalıştırır.

Scenie ile gelen üç örnek sahne [MIT lisans metniyle](scenes/examples/LICENSE) birlikte saklanır.
