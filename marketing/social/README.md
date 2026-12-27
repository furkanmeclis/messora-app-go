# Messora sosyal medya

30 günlük Instagram içeriği (İngilizce), Türkiye için Meta reklamları (Türkçe ve İngilizce) ve hesap kiti. Hepsi bitmiş dosya olarak `output/` içinde; indirip paylaşabilirsiniz.

**Önce buraya bakın:** [genel bakış resimleri](genel-bakis/) · [30 günlük takvim](takvim.md) · [reklam metinleri](reklam-metinleri.md)

![30 günün akışı](genel-bakis/akis-en.png)

## Ne nerede?

| Ne | Dosya |
|---|---|
| Takvim: gün gün amaç, dosya, metin, etiket, alternatif metin, saat, çıkartma | [takvim.md](takvim.md), tablo: [takvim.csv](takvim.csv) |
| 14 gönderi (8 tek görsel, 6 kaydırmalı) | [output/en/posts](output/en/posts), metni aynı adlı `.txt` |
| 9 Reels: video, kapak, metin, altyazı | [output/en/reels](output/en/reels) (`.mp4`, `-cover.jpg`, `.txt`, `.srt`) |
| 30 günün hikâyeleri (43 ekran) | [output/en/stories](output/en/stories) |
| 7 reklam fikri, 3 boyut; 4'ü ayrıca video | [output/tr/ads](output/tr/ads), [output/en/ads](output/en/ads) |
| Reklam metinleri, hedef sayfalar, UTM | [reklam-metinleri.md](reklam-metinleri.md), tablo: [reklam-metinleri.csv](reklam-metinleri.csv) |
| Kampanya yapısı, testler, eksik ölçümler | [reklam-plani.md](reklam-plani.md) |
| Hesap adları, tanıtım yazıları, profil ve kapaklar | [hesap-kiti.md](hesap-kiti.md), [output/kit](output/kit) |
| LinkedIn ve X metinleri, diğer ağlarda kullanım | [diger-aglar.md](diger-aglar.md) |
| Seslendirme metinleri | [ses-metinleri](ses-metinleri) |
| Lisanslar | [LISANSLAR.md](LISANSLAR.md) |
| Hepsi tek sayfada, oynayan videolarla | `genel-bakis.html` (klasörü indirip tarayıcıda açın) |

`p` gönderi, `r` Reels, `s` hikâye, `a` reklam demektir. `p01-3` ilk gönderinin üçüncü görselidir.

## Bir günü paylaşmak

1. [takvim.md](takvim.md) içinde günü bulun, dosyaları indirin.
2. Metni aynı adlı `.txt` dosyasından kopyalayın. Çizginin altındaki **ALT TEXT** bölümü metne değil, Instagram'da *Gelişmiş ayarlar → Alternatif metin yaz* alanına girer.
3. Reels'te kapak olarak `-cover.jpg` dosyasını seçin.
4. Hikâyede takvimdeki çıkartmayı ekleyin; altta onun için boşluk bırakıldı. “✓” doğru cevaptır, çıkartmaya yazmayın.

## Yeniden üretmek

Node 22 yeter. Bir kez:

```bash
cd marketing/social/studio && npm ci
```

Her tür için tek komut var. Seçenek vermezseniz hepsini, bütün dillerde üretir:

```bash
npm run images -- --lang en --set posts --only p01
```

```bash
npm run videos -- --lang tr --set ads --only a01 --size 9x16
```

```bash
npm run texts
```

```bash
npm run overview
```

```bash
npm run check
```

| Komut | Üretir | Seçenekler |
|---|---|---|
| `images` | Gönderi, hikâye, reklam görseli, Reels kapağı, hesap kiti | `--lang`, `--set posts,stories,ads,covers,kit`, `--only` |
| `videos` | Reels ve reklam videoları, altyazılar | `--lang`, `--set reels,ads`, `--only`, `--size 1x1,4x5,9x16` |
| `texts` | Takvim, metin dosyaları, reklam sayfası, seslendirme metinleri, hesap kiti | yok |
| `overview` | `genel-bakis.html` ve `genel-bakis/*.png` | yok |
| `check` | Uzunluk sınırları, eksik dosya, yazım kontrolü | yok |

Tasarımlara canlı bakmak için `npm run dev`. Bilgisayarda Chrome yoksa Remotion ilk seferde kendi tarayıcısını indirir; başka birini `REMOTION_BROWSER` ile gösterebilirsiniz.

**Metin değiştirmek:** `texts/<dil>/` içindeki dosyayı düzenleyin, sonra ilgili `images` ya da `videos` komutunu ve `texts` komutunu çalıştırın. `takvim.md`, `reklam-metinleri.md`, `hesap-kiti.md`, `diger-aglar.md` ve `ses-metinleri/` üretilen dosyalardır; elle değiştirmeyin.

**Görünümü değiştirmek:** `studio/src/data/` hangi parçanın hangi düzen ve renkle çizileceğini, `studio/src/slides.tsx` düzenlerin kendisini tutar.

## Ses eklemek

Videolar şimdi sessiz çalışır: anlam ekrandaki yazıda, arkada yalnızca hafif geçiş sesleri var.

1. [ses-metinleri](ses-metinleri) içinden videonun metnini alın; ses tarifi, tempo, okunuş ve ayar önerisi dosyanın başında.
2. Her sahneyi ayrı seslendirip şu ada kaydedin: `studio/public/voice/<dil>/<video>/<sahne>.mp3`. Örneğin `studio/public/voice/en/r01/1.mp3`.
3. `npm run videos -- --lang en --only r01` çalıştırın. Ses sahneden uzunsa sahne uzar, altyazı da ona göre yazılır.

Bazı sahnelere ses koymasanız da olur. Reklamlarda toplamın 16 saniyeyi geçmemesine bakın; geçerse Instagram hikâyede videoyu bölebilir.

## Dil eklemek

1. `texts/en/` klasörünü kopyalayın, örneğin `texts/de/`, ve çevirin. `{{1}}`, `[…]`, `{h}` ve `icon`, `from`, `ok` gibi alanlar aynı kalır. Yalnızca gereken dosyaları koymanız yeterli; olmayan tür atlanır.
2. Ekran görüntüsü kullanan parçalar (p11, p12, r09, s25, s28, a06) için `studio/public/shots/de/` klasörünü doldurun. Nasıl çekildiği: [capture/README.md](capture/README.md).
3. `npm run images -- --lang de` ve `npm run videos -- --lang de`.

Yazılar kutuya göre kendiliğinden küçülür. Okunmayacak kadar uzunsa üretim durur ve hangi metnin sığmadığını söyler; o metni kısaltın.

Türkçe organik içerik için reklam ve hesap kiti metinleri hazır; `texts/tr/` içine `posts.json`, `stories.json`, `reels.json` eklenince aynı komutlar çalışır.

## Verilen kararlar

- **WhatsApp ve Meta logosu yok.** WhatsApp adı yalnızca düz yazıda geçer; kullanıcı adında ya da logonun yanında geçmez. Meta'nın marka kuralları iş ortaklığı izlenimi verilmesini yasaklıyor.
- **Müzik yok.** Ad anma şartı olmayan, reklama uygun ve lisansı kesin bir parça bulunmadığı için.
- **Fiyat, müşteri sayısı, yorum, Android ve “yakında” özellikleri yok.** Ekranlardaki kişi ve sayılar uydurma.
- **Kurucu hikâyesi uydurulmadı.** Ürünün hikâyesi, belgelenmiş beş karar üzerinden anlatıldı (p07).
- **Kare değil 4:5.** Instagram akışında daha çok yer kaplar; profil ızgarasının kenardan kırptığı bölümde yazı yok.
- **İlk ay 23 paylaşım.** Yedi gün yalnızca hikâye var; böylece her paylaşımın yayılacak zamanı olur.

## Bilinmesi gerekenler

- Kullanıcı adlarının boş olup olmadığına bakılmadı.
- Paylaşım saatleri tahmindir, ölçüm değil.
- WhatsApp sınırları ve Meta ölçüleri 27 Aralık 2026'da kontrol edildi; değişebilir. 250 kişi sınırı (r04, s10) ve 24 saat kuralı (p01, s02) yayından önce bir kez daha bakmaya değer.
- iPhone uygulaması ekranındaki kişiler Türkçe adlar taşır; ekran sitedekinin aynısıdır.
