# Atölye

Atölye, Git depolarında yapay zekâ ajanlarıyla sohbet etmek ve gerçek iş akışını canlı bir izometrik ofiste izlemek için kullanılan yerel masaüstü uygulamasıdır.

## Yönetici sohbeti

1. **Yönetici sohbeti** görünümünde bir Git deposu seçin ve sağlayıcı CLI hesabınıza bağlanın.
2. Yönetici modelini seçin veya sağlayıcının varsayılanını kullanın. Codex model listesi App Server'dan gelir. Claude model alanı CLI takma adlarını önerir ve tam kimliği de kabul eder. Antigravity listesi CLI model komutundan alınır.
3. Yöneticiye bir mesaj gönderin. Yönetici soruları yanıtlayabilir veya mevcut bir çalışanı görevlendirip gerektiğinde yeni bir alt ajan oluşturabilir.
4. Yazma gerektiren bir planı onaylayın. Alt ajanlar ayrı Git çalışma kopyasında çalışır. Raporları Yöneticiye görünür ve son yanıt sohbete gelir.
5. Sonraki mesajla devam edin veya **Yeni sohbet** ile başka bir depoya geçin. Sohbet geçmişi ve son çalışma kopyası yerelde kalır.

**Flutter görevi** görünümü örnek Flutter planı, diff, test ve inceleme akışını da içerir. Ajan sağlayıcılarının CLI uygulamaları ayrı kurulur. Atölye, CLI'ın mevcut hesap oturumunu kullanır.

Linux’ta yerel bir Flutter reposu üzerinde çalışan Türkçe, özelleştirilebilir yapay zekâ atölyesi. Bir görev verin, planı inceleyip onaylayın ve aynı ekranda Git diff’ini, Flutter test çıktısını ve inceleyicinin raporunu görün.

## Başlangıç

Node.js 22+, Git, Flutter ve seçtiğiniz sağlayıcının resmî CLI’ı gerekir. Flutter’ın ilk kurulumunu ve araç indirmelerini tamamlayın.

```bash
npm ci
npm run build
npm run demo
```

Tarayıcıda [yerel Atölye’yi](http://127.0.0.1:4174/) açın. **Örnek görevi kullan** ile sayaç reposuna sıfırlama düğmesi ekleyen görevi yükleyin. Kendi Flutter Git reponuz için `npm start` çalıştırıp Git kökünün tam yolunu girin. Atölye `HEAD` üzerinden izole bir çalışma kopyası açar. Depoda kaydedilmemiş değişiklikler görev kapsamına girmez.

### Masaüstü uygulaması

`npm run desktop` ile Atölye kendi penceresinde açılır. **Depo seç** düğmesi işletim sisteminin klasör seçicisini açar. Bir Flutter deponuz yoksa **Flutter örneğiyle dene** seçeneği yeni bir örnek repo oluşturur. Sağlayıcı CLI'ı, Git ve Flutter sistemde ayrı kurulur.

Masaüstü paketini kaynak koddan üretmek için `npm run package -- --linux AppImage` çalıştırın. Windows x64 taşınabilir paket hedefi `npm run package -- --win portable`. Arch tabanlı sistemler için `npm run package:arch` x86-64 `.pkg.tar.zst` paketi üretir. Ubuntu ve Debian tabanlı sistemler için `npm run package:deb` amd64 `.deb` paketi üretir. `npm run package:linux`, `makepkg` ve `dpkg-deb` kuruluysa iki Linux paketini aynı derlemeden üretir. Linux paketleri GNOME ve KDE Plasma için bir uygulama menüsü kaydı ekler. Başlatıcı, X11 veya XWayland ekranı varsa bu yolu kullanır. Yerel Wayland’ı seçmek için `atolye --ozone-platform=wayland` komutunu kullanabilirsiniz.

### Sağlayıcılar

Sağlayıcıyı üst çubuktan seçin. Her görev seçilen sağlayıcıyla başlar ve biter.

| Sağlayıcı | Bağlanma |
| --- | --- |
| Codex | Resmî CLI’ı kurun. **ChatGPT ile giriş** düğmesi yerel terminalde `codex login` açar. Atölye, Codex App Server ile çalışır. |
| Antigravity | Google’ın `agy` CLI’ını kurun. **Google ile giriş** düğmesi `agy acp --login` açar. Agent çalıştırmaları `agy -p` ve CLI’ın yerel oturumu üzerinden yürür. |
| Claude Code | Claude Console’dan API anahtarı alın. Atölye’yi `ANTHROPIC_API_KEY` ortam değişkeninin bulunduğu terminalden başlatın. |

Atölye hesap parolasını, OAuth belirtecini veya API anahtarını kendi veri dosyalarına kaydetmez. `ATOLYE_CODEX`, `ATOLYE_AGY`, `ATOLYE_CLAUDE` ve `ATOLYE_FLUTTER` CLI yolunu geçersiz kılabilir.

### Görevlerin işleyişi

- Yönetici, geliştirici ve inceleyici ayrı oturumlardır. Yönetici gerek görürse iş başına üçe kadar salt okunur uzman oluşturup görevi kendi atar.
- Plan onayı kod yazımını ve test çalıştırmayı başlatır. Uzman görüşleri geliştiriciye iletilir.
- Atölye, bağlı çalışma kopyasında `flutter pub get --offline` ve ardından `flutter test --no-pub --reporter expanded` yürütür. Bağımlılıklar eksikse kendi reponuzda önce `flutter pub get` çalıştırın. Testler yerel program çalıştırır. Güvendiğiniz repolarla kullanın.
- Diff, test çıkış kodları, ham test çıktısı ve inceleme uygulamada görünür. Görev sonucu, ilk repo üzerine kendiliğinden birleştirilmez veya gönderilmez.

### Özelleştirme

**Görünüm** panelinden atölye adını, vurgu rengini ve üç ana rolün görünen adını düzenleyin. Hazır bir profil dağıtmak için `profile.example.json` dosyasını kopyalayıp `ATOLYE_PROFILE=/tam/yol/profile.json npm start` komutuyla açın. Profil dosyası ekip adını, logo, ekip profilleri ve ajan avatarlarını destekler. Yerel görselleri profil dosyasının yanındaki `assets/` dizinine koyup adreslerini `/profile/dosya.png` biçiminde verin.

Çalışma kopyaları, son görev ve görünüm ayarları `.atolye/` altında saklanır. `ATOLYE_DATA` ile ayrı veri dizini kullanabilirsiniz. Hizmet yalnızca `127.0.0.1` üzerinde açılır. Varsayılan port `4174`, geçersiz kılmak için `ATOLYE_PORT`.

Birden fazla kalıcı karakter ve masa düzeni için profile isteğe bağlı `office` alanı ekleyebilirsiniz. `office.desks` içindeki her masaya bir kimlik, görüntü yüzdesiyle `marker` ve karakter için `position` verin. `office.staff` içindeki bir karakteri `desk` ile masaya bağlayın. `focus` ve `area` alanları o karakteri yöneticinin görev atayabileceği bir uzman yapar. `passive: true` ile ofiste dolaşan bir karakter tanımlayabilirsiniz. Roller `office.designs` içindeki yerel görsellerle özelleştirilebilir. Yönetici boş masa olduğu sürece yeni uzman oluşturabilir. Kadro yerel veri dizininde saklanır. Boştaki ajanlar ofis içinde gezinir. Görev alan ajan masasına döner. Ek odalar tanımlıysa ajanlar molalarında bu odaları da ziyaret eder.

## English quick start

Atölye is a local, Turkish-language workshop for Flutter repositories. It uses three agent roles, can add read-only specialists automatically, and displays a real Git diff, Flutter test output, and reviewer feedback after explicit plan approval. Run `npm ci`, `npm run build`, and `npm run demo`. For your own repository, use `npm start`. See the provider table for the supported local authentication flows. The wall and custom appearance are local to your instance.

## Lisans

MIT. Ofis illüstrasyonu Atölye için ImageGen ile oluşturuldu.

İzometrik sahnede karakterler ayak konumuna göre sıralanır. Özel oda çizimlerinde `foreground` alanı isteğe bağlıdır. Her öğede `points` sahne üzerinde yüzde cinsinden bir poligon, `depth` ise öğenin zeminle temas ettiği y yüzdesidir. Üst kat için varsayılan katmanlar beraber gelen ofis görseliyle eşleşir.

Ofisin çizimdeki masaları ve ekranları oturma noktalarına bağlıdır. Masalara, kahve tezgâhına, balkona, banka ve çeşmeye sahneden tıklanabilir. Boş bir ajan varsa şehirdeki seçili noktaya gider.

Poz kütüphanesi her tasarımı ayrı kaydeder. Klipler 24 kare/saniye örneklenir ve baş, gövde, kollar, bacaklar, koltuk ve eldeki eşya için dönüşüm kanalları içerir. `node scripts/author-motion-banks.mjs` açık sürümün kitaplığını yeniden oluşturur. Özel profil dizinini argüman olarak verdiğinizde o profilin `assets/motions.json` kitaplığı da oluşur.
