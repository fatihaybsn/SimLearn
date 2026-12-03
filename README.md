# SimLearn

SimLearn, bir CNN görüntü sınıflandırıcısının çalışma mekanizmalarını Scenie ve Three.js ile keşfedilebilir bir 3B ortamda gösterir. G01–G19 tamamlandı. Geliştirme durumu [PROGRESS.md](PROGRESS.md) içinde.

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

Tarayıcıda [SimLearn sahnesini](http://127.0.0.1:3471/?scene=simlearn-cnn) aç ve **Explore** sekmesine geç. Son tamamlanan aşamaya [hata dilimleri ve grup belirsizliği görünümünden](http://127.0.0.1:3471/?scene=simlearn-cnn&mode=errors) doğrudan erişebilirsin. Tarayıcı WebGL 2 desteklemeli.

`npm ci`, Scenie ve Three.js sürümlerini kilit dosyasından kurar. Komutlar projeye ait geçici Scenie yapılandırmasını kullanır. Varsayılan port 3471. Başka bir port kullanmak için `npm start` öncesinde ortamda `SIMLEARN_PORT` değerini ayarla ve tarayıcı adresini güncelle.

## Bulut çalışma alanı

GitHub Codespaces veya bir Linux sunucusunda aynı komutları çalıştır. Scenie, bulut makinesinde `127.0.0.1` üzerinde dinler.

- Codespaces içinde **Ports** sekmesinden 3471’i özel olarak yönlendir. Açılan HTTPS adresinin sonuna `/?scene=simlearn-cnn&mode=errors` ekle.
- SSH ile bağlandığın bir sunucuda yerel bilgisayarından `ssh -L 3471:127.0.0.1:3471 kullanıcı@sunucu` komutunu çalıştır. `npm start` komutunu sunucuda aç ve yerel tarayıcıdan yukarıdaki sahne bağlantısını kullan.

## Proje kayıtları

- [Araştırma paketi](CNN_Teknik_Arastirma_ve_SimStep.zip) ve [kaynak sahneler](scenes/)
- [Testler](tests/) ve [tarayıcı doğrulama görselleri](tests/evidence/)
- [Geliştirme talimatları](AGENTS.md), [plan](PLAN.md), [kapsam izi](COVERAGE.md) ve [durum kaydı](PROGRESS.md)

`npm test` hesaplama ve kaynak sözleşmelerini, `npm run validate` ise ana sahneyi ve üç Scenie örneğini denetler. GitHub Actions bu kontrolleri Linux ve Windows üzerinde çalıştırır.

Scenie ile gelen üç örnek sahne [MIT lisans metniyle](scenes/examples/LICENSE) birlikte saklanır.
