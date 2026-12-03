# SimLearn

SimLearn, bir CNN görüntü sınıflandırıcısının çalışma mekanizmalarını Scenie ve Three.js ile keşfedilebilir bir 3B ortamda gösterir. G01–G21 tamamlandı. Geliştirme durumu [PROGRESS.md](PROGRESS.md) içinde.

## Kurulum ve çalıştırma

Node.js 24 ve npm gerekir. Doğrulanan Node.js sürümü `.nvmrc` içinde kayıtlıdır. Komutlar Windows, macOS ve Linux üzerinde proje kökünden çalışır.

```sh
git clone https://github.com/fatihaybsn/SimLearn.git
cd SimLearn
npm ci
npm test
npm run validate
npm start
```

Tarayıcıda [SimLearn sahnesini](http://127.0.0.1:3471/?scene=simlearn-cnn) aç. Tarayıcı WebGL 2 desteklemeli.

## İlk deneme

1. Sağda **Explore → Bölüme git → Konvolüsyon** yolunu izle. Kamera filtreye ve çıkış hücrelerine yaklaşır.
2. **Pause** ile duraklat. Alttaki **Tek adım** düğmesine basarak filtrenin çarpımlarını ve çıkışa yazdığı sonucu izle. **Play** otomatik ilerletir. **Baştan başlat** deneyi başa alır.
3. Bir çıkış hücresine tıkla. **Genel · G** tüm sahneyi, **Odaklan · F** seçili bölümü gösterir. Fareyle sürükle ve tekerlekle yakınlaş.

**Karar ve kayıp** modelin tahminini, **Geri yayılım** hatanın gradyanını, **Optimizer ve LR** ağırlıkların nasıl güncellendiğini gösterir. Bir deney girdi bekliyorsa sağ üstteki ayarlardan varsa hazır örneği seç. Bağlı girdiyi kullanmak için önce kaynak hesabı tamamla, ardından **Deney dalını uygula** düğmesine bas.

Baştan keşfetmek için **Veri kökeni** bölümünde **Play** ile 13 adımı tamamla. Ardından menüden **Gruplu bölme**ye geç. **Günceli izle** geçmişten etkin denemenin son adımına döner. **Kamerayı sıfırla** genel görüşe döner ve hesap adımını korur.

Scenie 0.1.2 komut listesi için `scenie help` kullan. Çalışan sahne dosyalarındaki değişiklikleri görmek için tarayıcı sayfasını yenile.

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

Varsayılan Python komutu `python3`. Başka yorumlayıcı için `SIMLEARN_PYTHON` değerini ver. `npm start` analitik ve temsili sahneleri Python olmadan açar. Aynı portta `npm start` ve `npm run start:live` için ayrı çalışma oturumları gerekir.

## ResNet18 transferi

[ResNet18 planı](http://127.0.0.1:3471/?scene=simlearn-cnn&mode=transfer) `npm start` ile açılır. Resmi Torchvision CPU yürütümü için aynı sanal ortama ek bağımlılıkları kur, [resmi IMAGENET1K_V1 dosyasını](https://download.pytorch.org/models/resnet18-f37072fd.pth) yerelde sakla ve dosya yolunu `SIMLEARN_RESNET18_WEIGHTS` ile ver.

```sh
python -m pip install --extra-index-url https://download.pytorch.org/whl/cpu -r backend/requirements-transfer.txt
export SIMLEARN_RESNET18_WEIGHTS=/tam/yol/resnet18-f37072fd.pth
python tests/live/transfer.py
npm run start:live
```

**ResNet18** panelinden ağırlık SHA-256 değerini doğrula ve CPU dalını başlat. İlk val yayınının ardından canlı panelde **Faz 2 · layer4 aç** komutu kullanılabilir. Saha kabulü için onaylı parça manifesti, görüntüler ve bağımsız holdout gerekir.

## Bulut çalışma alanı

GitHub Codespaces veya bir Linux sunucusunda aynı komutları çalıştır. Scenie, bulut makinesinde `127.0.0.1` üzerinde dinler.

- Codespaces içinde **Ports** sekmesinden 3471’i özel olarak yönlendir. Açılan HTTPS adresinin sonuna `/?scene=simlearn-cnn&mode=transfer` ekle.
- SSH ile bağlandığın bir sunucuda yerel bilgisayarından `ssh -L 3471:127.0.0.1:3471 kullanıcı@sunucu` komutunu çalıştır. `npm start` komutunu sunucuda aç ve yerel tarayıcıdan yukarıdaki sahne bağlantısını kullan.

## Proje kayıtları

- [Araştırma paketi](CNN_Teknik_Arastirma_ve_SimStep.zip) ve [kaynak sahneler](scenes/)
- [Testler](tests/) ve [tarayıcı doğrulama görselleri](tests/evidence/)
- [Geliştirme talimatları](AGENTS.md), [plan](PLAN.md), [kapsam izi](COVERAGE.md) ve [durum kaydı](PROGRESS.md)

`npm test` hesaplama ve kaynak sözleşmelerini, `npm run validate` ise ana sahneyi ve üç Scenie örneğini denetler. GitHub Actions bu kontrolleri Linux ve Windows üzerinde çalıştırır.

Scenie ile gelen üç örnek sahne [MIT lisans metniyle](scenes/examples/LICENSE) birlikte saklanır.
