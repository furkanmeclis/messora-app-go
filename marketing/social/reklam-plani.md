# Meta reklam planı: Türkiye

Metinler ve hedef sayfalar: [reklam-metinleri.md](reklam-metinleri.md) (tablo olarak [reklam-metinleri.csv](reklam-metinleri.csv)). Görseller ve videolar: `output/tr/ads`, `output/en/ads`.

## Kısa cevap

1. İlk kampanyayı **Trafik** hedefi ve **açılış sayfası görüntüleme** ya da **bağlantı tıklaması** optimizasyonuyla kurun.
2. Sonucu Meta'daki tıklamayla değil, Messora yönetim panelindeki **kaynak raporuyla** (UTM) ölçün.
3. Meta Pixel ve aşağıdaki eksikler tamamlanınca **Potansiyel müşteri** ya da **Satış** hedefine geçin.

## Sitenin ölçümü bugün neyi destekliyor?

| Ne | Durum |
|---|---|
| UTM etiketleri | ✅ Site ilk ve son kaynağı 90 gün saklar, kayıtla birlikte panele taşır. Reklam bazında kayıt sayısı görülebilir. |
| `fbclid` | ⚠️ Yalnızca pazarlama çerezine izin verenlerde saklanır. |
| Meta Pixel | ❌ Canlı değil. Yönetim panelinin Google sayfasındaki şablonla eklenebilir. |
| Açılış sayfası görüntüleme optimizasyonu | ❌ Pixel ister. O zamana kadar **bağlantı tıklaması** seçin. |
| Kayıt dönüşümü (CompleteRegistration) | ❌ Kayıt `app.messora.tech` üzerinde tamamlanır; sitedeki etiket onu görmez. |
| Dönüşümler API'si (sunucudan) | ❌ Meta için yok. |

### Dönüşüm hedefine geçmeden önce yapılacaklar

Bunlar ürün ve site koduyla ilgili; bu dalda yapılmadı.

1. Çerez politikasını güncelleyin: bugünkü metin başka bir reklam şirketinin etiketinin yüklenmediğini söylüyor. Meta'nın adı, amacı ve saklama süresi eklenmeli.
2. İzin sürümünü artırın (`apps/website/src/scripts/consent.ts`, `CONSENT_VERSION`), böylece ziyaretçilere yeniden sorulur.
3. Pixel'i yalnızca pazarlama iznine bağlı olarak ekleyin; Meta'nın “Olayları Test Et” ekranında deneyin.
4. Kayıt tamamlanınca `CompleteRegistration` gönderecek bir yol kurun: panel tarafında izinli etiket ya da sunucudan Dönüşümler API'si. İkisi birden olursa aynı `event_id` ile tekrarı önleyin.
5. `messora.tech` alan adını Meta Business'ta doğrulayın.

## Kampanya yapısı

```text
Kampanya  TR | Trafik | Türkçe
  Reklam grubu  Geniş | Türkiye | 25–60           a01, a02, a03
  Reklam grubu  E-ticaret ilgisi                  a05, a02, a06
  Reklam grubu  Randevulu işletmeler              a07, a01, a03
  Reklam grubu  Toplu mesaj arayanlar             a04, a06

Kampanya  TR | Trafik | İngilizce
  Reklam grubu  Geniş | Türkiye | Dil: İngilizce  a01, a02, a03, a05
```

- **Neden iki kampanya?** Türkçe ve İngilizce kitlenin büyüklüğü çok farklı. Ayrı durursa biri diğerinin payını almaz, raporu da ayrı okunur.
- **Kitle:** Önce geniş bırakın; ilgi alanlarını (küçük işletme, e-ticaret, WooCommerce, çevrimiçi alışveriş yöneticiliği gibi Ads Manager'ın o gün sunduğu başlıklar) öneri olarak ekleyin. Müşteri listesi yüklemeyin; henüz gerek de yok.
- **Yerleşim:** Advantage+ yerleşimler. Her reklamda üç boyutu da yükleyin: akış için 4:5, sağ sütun ve arama için 1:1, Hikâyeler ve Reels için 9:16. Yerleşime göre dosyayı “yerleşimi özelleştir” ile seçin.
- **Başlangıç:** İşletme sahipleri için iki reklam grubu (Geniş ve E-ticaret) yeter. Diğerlerini ilk sonuçlardan sonra açın.
- **Bütçe:** Bilerek yazılmadı. Karar verirken tek kural: her reklam grubunun birkaç gün boyunca kıyaslanabilir sayıda tıklama toplamasına yetsin. Yetmiyorsa grup sayısını azaltın.
- **Özel kategori:** Bu reklamlar kredi, iş, konut ya da siyaset konusu değildir; özel reklam kategorisi seçilmez.

## Ne test edilecek?

Aynı anda tek şey değiştirin. Sıra önemli:

| Adım | Sabit | Değişen | Karar ölçüsü |
|---|---|---|---|
| 1. Fikir | 4:5 görsel, 1. metin | a01 / a02 / a03 (Geniş), a05 / a02 (E-ticaret) | Kayıt başına tıklama (UTM raporu); kayıt azsa bağlantı tıklama oranı |
| 2. Biçim | Kazanan fikir, 1. metin | Görsel / video | Aynı; videoda ek olarak 3 saniye izlenme ve tamamlama |
| 3. Metin | Kazanan biçim | 1. / 2. / 3. ana metin | Aynı |
| 4. Başlık | Kazanan metin | 1. / 2. / 3. başlık | Aynı |

Meta'nın A/B testi aracını kullanın; iki reklamı aynı grupta yan yana bırakmak eşit dağıtım yapmaz. Her fikir için hangi açıların karşılaştırılacağı metin sayfasında yazıyor.

## UTM düzeni

Hedef sayfayı “İnternet sitesi URL'si”ne, kalanını “URL parametreleri” alanına yazın.

```text
utm_source=meta&utm_medium=paid_social&utm_campaign=tr-start-tr&utm_content=a01-img-t1
```

- `utm_campaign`: ülke, dönem, dil (`tr-start-tr`, `tr-start-en`)
- `utm_content`: fikir, biçim (`img` / `vid`), metin numarası
- İsterseniz sonuna `&utm_term={{placement}}` ekleyin; Meta yerleşimi kendisi yazar.
- Kişisel bilgi (ad, e-posta, telefon, müşteri numarası) hiçbir parametreye yazılmaz.

## Haftalık bakılacaklar

- Kaynak raporunda kampanya ve içerik bazında **kayıt** ve **denemeden ücretliye geçiş**
- Meta'da **bağlantı tıklama oranı**, **bin gösterim maliyeti**, **sıklık** (yükseliyorsa görseli değiştirin)
- Reddedilen reklam varsa gerekçesi; itiraz etmeden önce metni kontrol edin

## Meta'nın biçim ve metin sınırları

27 Aralık 2026'da Meta'nın Reklam Rehberi'nden okundu.

| Yerleşim | Boyut | Metin | Bizim dosyamız |
|---|---|---|---|
| Facebook akış, görsel | 4:5, 1440×1800 öneri; JPG/PNG, en çok 30 MB | Ana metin 50–150, başlık 27 karakter | 1080×1350 JPG |
| Instagram akış | 4:5 ya da 1:1 | Ana metin 125, başlık 40 karakter | 1080×1350, 1080×1080 |
| Instagram Hikâyeler | 9:16 | Ana metin 125; 16 saniyeden kısa video bölünmeden oynar | 1080×1920; videolar 16 sn altında |
| Reels | 9:16, MP4/MOV, H.264, AAC 128 kbps+ | İlk 44 karakter görünür | 1080×1920 MP4 |
| 9:16 güvenli alan | Üstte %14, altta %35, yanlarda %6 boş | | Yazılar ve ekranlar bu alanın içinde |

- Başlıklarımız en çok 40 karakterdir; Facebook akışında 27'den uzun olanların sonu kesilebilir. Önemli söz başta.
- Açıklama alanının sınırı bu sayfalarda yazmıyordu; 30 karakterde tuttuk. Alan her yerleşimde görünmez.
- Görseller 1080 genişliğindedir; 1440 istenirse `studio/scripts/images.mjs` içindeki `renderStill` çağrısına `scale: 4 / 3` ekleyin.

## Reklam kuralları açısından

- WhatsApp yalnızca düz yazıyla ve ürünü anlatmak için geçer. Logo, WhatsApp yeşili ya da “resmi iş ortağı” gibi bir ifade yok.
- Görsellerdeki ekranlar Messora'nın kendi ekranı ya da çizimidir; kayıtların hepsi uydurma.
- Metinlerde sağlık, para durumu, köken gibi kişisel özelliklere değinilmez.
- Sonuç vaadi, müşteri sözü, sıralama ya da fiyat yok.
- Meta'nın fikri mülkiyet bölümünü otomatik okuyamadık; yayından önce [Reklam Standartları](https://transparency.meta.com/policies/ad-standards/) sayfasına bir kez göz atın.
