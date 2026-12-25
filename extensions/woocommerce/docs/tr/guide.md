# WooCommerce eklentisi

WooCommerce mağazalarınızı Messora'ya bağlayın. Mağazadaki siparişler ve müşteriler WhatsApp otomasyonlarınızı başlatır; otomasyon adımları siparişe geri yazabilir.

## Başlamadan önce

- Mağaza internetten **https** adresiyle erişilebilir olmalı; WooCommerce REST API açık (varsayılan) ve **kalıcı bağlantılar** "Düz" dışında bir ayarda olmalı (Ayarlar → Kalıcı bağlantılar).
- WordPress'te bir yönetici hesabı (ya da REST API anahtarı oluşturabilen bir mağaza yöneticisi) gerekir.
- Güvenlik eklentisi ya da güvenlik duvarı Messora'nın `/wp-json/wc/v3/` adresine ulaşmasına ve mağazanın `https://extensions.messora.tech` adresine webhook göndermesine izin vermelidir.

## Mağaza bağlama

1. **Market → WooCommerce → Kur**, veri beyanını kabul edin.
2. **Bağla**, mağaza adresini girin ve **Onaya devam et**'e tıklayın.
3. Mağazanız giriş yapmanızı ister ve **Okuma/Yazma** erişimiyle *Messora mağazanıza bağlanmak istiyor* der. **Onayla**'ya tıklayın.
4. Messora'ya dönersiniz; bağlantı birkaç saniye içinde **Bağlı** olur. Messora mağazanızda webhook'larını oluşturur (WooCommerce → Ayarlar → Gelişmiş → Webhook'lar, "Messora …" adıyla).

Birden fazla mağaza mı var? Her biri için yeniden **Bağla**'ya tıklayın. Her otomasyon tek bir mağazayı ya da hepsini kullanabilir.

### Anahtarları elle girme

Onay sayfası çalışmazsa (bazı barındırma firmaları engeller) anahtarı kendiniz oluşturun: **WooCommerce → Ayarlar → Gelişmiş → REST API → Anahtar ekle**, kullanıcı bir yönetici, izin **Okuma/Yazma**. Messora'da **Bunun yerine anahtarları elle gir**'i seçip consumer key (`ck_…`) ve secret (`cs_…`) değerlerini yapıştırın.

## Otomasyonlar

### Tetikleyiciler

| Tetikleyici | Ne zaman |
|---|---|
| **Sipariş oluşturuldu** | Yeni bir sipariş verildiğinde. |
| **Sipariş durumu değişti** | Sipariş başka bir duruma geçtiğinde. Bir durum seçin (Hazırlanıyor, Tamamlandı, İptal edildi …) ya da herhangi biri. *Kargoda* ve *Teslim edildi* yalnızca bir eklenti bu durumları eklediyse vardır. |
| **Ödeme hâlâ bekleniyor** | Sipariş verildikten bir saat sonra hâlâ *Ödeme bekleniyor* ya da *Askıda* ise (örneğin tamamlanmamış havale). Sipariş başına bir kez kontrol edilir. |
| **Müşteri oluşturuldu** | Bir müşteri hesabı açıldığında. |

Otomasyonlara yalnızca **telefon numarası** olan siparişler ve müşteriler ulaşır: fatura telefonu kişinin WhatsApp numarası olur (ülke kodu yoksa fatura ülkesinin kodu eklenir). O numarayla kayıtlı bir kişi varsa o kullanılır.

Siparişin bilgilerini mesajlarda ve şablon değişkenlerinde kullanın: `{{event:order_number}}`, `{{event:total}}`, `{{event:currency}}`, `{{event:items}}`, `{{event:status}}`, `{{event:payment_url}}`, `{{event:first_name}}`, `{{event:store_name}}` ve diğerleri (editör listeler). `{{event:tracking_number}}` ve `{{event:tracking_url}}` bir kargo takip eklentisi bunları siparişe kaydettiğinde dolar. Koşullarda `event.data.<ad>` kullanın, örneğin `event.data.payment_method`.

### Adımlar

| Adım | Ne yapar |
|---|---|
| **Siparişe not ekle** | Çalışmayı başlatan siparişe not ekler. *Müşteriye not* olarak eklenirse WooCommerce müşteriye e-postayla gönderir. |
| **Sipariş durumunu değiştir** | Siparişin durumunu değiştirir. |

Adımın sonucu Messora'da kaydedilir; çalışma sonucu beklemez.

## Ürünler ve siparişler

Mağaza bağlandıktan sonra Messora ürünlerinizi ve son 180 günün siparişlerini okur. Bu işlem arka planda, sayfa sayfa ve dakikada en fazla 60 istekle yürür; büyük kataloglarda bir saat ya da daha uzun sürebilir. Sonrasında değişiklikler webhook'larla hemen gelir; Messora ayrıca kaçırılmış değişiklikler için 15 dakikada bir kontrol yapar. Haftada bir tüm ürünleri yeniden okur ve mağazanızda artık bulunmayanları kaldırır.

Messora bir siparişin numarasını, durumunu, ürünlerini, tutarlarını, ödeme yöntemini, kargo takibini ve telefon numarasını en fazla iki yıl saklar. Siparişle birlikte ad, adres ya da not saklamaz.

İki kontrol arasındaki değişiklikleri okumak için WooCommerce 5.8 ya da daha yeni bir sürüm gerekir; eski sürümlerde her kontrolde tüm liste okunur.

Bağlantıdaki **Mağaza sayfası** bu işlemin durumunu gösterir: son güncelleme, saklanan ürün ve sipariş sayısı ve varsa hatalar. Oradaki **Yeniden eşitle** her şeyi baştan okur. Gelen kutusunda konuşmanın yanındaki **Siparişler** sekmesi o müşterinin siparişlerini gösterir.

### Yapay zekânın yanıtları

AI profilinde **Aramalar → İnternet mağazası** anahtarını açın. Yapay zekâ artık "Siparişim nerede?" ya da "Bunun M bedeni var mı?" gibi soruları yanıtlayabilir:

- Sipariş bilgisi yalnızca siparişteki telefon numarası müşterinin yazdığı numarayla aynıysa verilir. Diğer siparişlerde yapay zekâ bilgiyi paylaşamayacağını söyler ve ekibinizden birine aktarmayı önerir.
- Yapay zekâ yalnızca okur; sipariş iptal edemez, değiştiremez ya da iade edemez.
- Mağazanız yanıt vermezse yapay zekâ tahmin yürütmez: siparişin Messora'daki son hâlini kullanır ya da konuşmayı ekibinize aktarır.
- Gizli ve yayımlanmamış ürünler önerilmez.

## Hazır mesajlar

Kurulum, dört WhatsApp şablonu **taslağı** ve bunları kullanan dört otomasyon ekler. Otomasyonlar **kapalı** olarak gelir:

| Otomasyon | Ne zaman başlar | Ne gönderir |
|---|---|---|
| Sipariş onayı | yeni bir sipariş | `woo_siparis_onayi`, ardından siparişe not ekler |
| Kargoya verildi | "Kargoya verildi" durumu | takip numarasıyla `woo_kargoya_verildi` |
| Teslim edildi | "Teslim edildi" durumu | `woo_teslim_edildi` |
| Ödeme hatırlatması | bir saat sonra hâlâ ödenmemiş sipariş | ödeme bağlantısıyla `woo_odeme_hatirlatma` |

Kurulumda Messora Meta'ya hiçbir şey göndermez. Her taslağı **Şablonlar** sayfasında inceleyin, isterseniz değiştirin ve onaya gönderin; gönderilebilmesi için Meta'nın onaylaması gerekir. Şablon onaylanınca otomasyonunu açın ve etkinleştirin.

"Kargoya verildi" ve "Teslim edildi" WooCommerce'in kendi durumları değildir. Bunları bir kargo ya da sipariş durumu eklentisi ekler. Mağazanız başka durumlar kullanıyorsa otomasyonun tetikleyicisinde onları seçin. Kargo mesajı takip numarasını Shipment Tracking eklentisinden alır; eklenti yoksa numaranın kısa süre içinde paylaşılacağını yazar.

Her otomasyon bağlı tüm mağazalar için çalışır. Yalnızca bir mağaza için kullanmak isterseniz tetikleyicide o mağazayı seçin. Eklentiyi kaldırmak, değiştirmediğiniz taslakları ve hiç değiştirmediğiniz, açmadığınız ya da çalışmamış otomasyonları siler; diğerleri kalır.

## Sağlık ve sorunlar

Messora her mağazayı beş dakikada bir kontrol eder. Anahtarlar çalışmazsa (iptal edildiyse ya da kullanıcı yetkisini kaybettiyse), mağazaya ulaşılamazsa ya da mağaza hata döndürürse bağlantı nedeniyle birlikte **Sorun var** gösterir. **Kontrol et** hemen yeniden dener ve eksik webhook'ları yeniden oluşturur. WooCommerce çok sayıda başarısız teslimden sonra webhook'u kapatır; kontrol onu yeniden oluşturur.

## Kaldırma

Bir bağlantıyı (ya da eklentiyi) kaldırmak Messora'nın webhook'larını mağazadan ve saklanan anahtarları siler. **WooCommerce bir uygulamanın kendi anahtarını iptal etmesine izin vermez**: anahtarı **WooCommerce → Ayarlar → Gelişmiş → REST API** sayfasından silin ("Messora …" adlı anahtar). Siparişlerden oluşturulan kişiler çalışma alanınızda kalır.

## Veriler

Eklentinin sayfasındaki veri beyanına bakın: mağazanın Messora'ya ne gönderdiği, Messora'nın mağazaya ne yazdığı ve neyin saklandığı.
