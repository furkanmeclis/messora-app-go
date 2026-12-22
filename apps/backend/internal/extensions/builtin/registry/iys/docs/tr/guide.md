# İYS

## Ne yapar

İYS (İleti Yönetim Sistemi), Türkiye'de ticari elektronik iletiler için izinlerin kaydedildiği sistemdir. Bu eklenti Türk numaralarına giden pazarlama mesajlarınızı, zaten çalıştığınız İYS entegratörü üzerinden İYS'ye göre kontrol eder, WhatsApp'tan gelen retleri İYS'ye bildirir, pazarlama şablonlarınızı kontrol eder ve izin kayıtlarınızı dışa aktarır.

## Neyi ve ne zaman kontrol eder

- Yalnızca **Türk (+90) telefon numaralarına** giden **pazarlama şablonları**. Bilgilendirme ve doğrulama şablonları, müşteri hizmet penceresi içindeki yanıtlar, başka ülkelerin numaraları ve telefon numarası olmayan kişiler kontrol edilmez.
- Bir kampanya gönderilmeden ve tek bir pazarlama şablonu kuyruğa alınmadan önce Messora her numaranın İYS durumunu entegratörünüze sorar (numara başına günde en fazla bir kez):
  - **RET** (İYS'de ret): mesaj gönderilmez.
  - **Kayıt yok**: mesaj gönderilir ve uyarı olarak sayılır.
  - **ONAY**: mesaj gönderilir. İYS onayı yalnızca bir ipucudur; WhatsApp izni yerine geçmez.
  - **İYS'ye ulaşılamıyor**: o numaraya hiçbir şey gönderilmez; kampanya duraklar ve devam ettirilebilir.

## Entegratörünüzü seçin

Kurduktan sonra **Ayarlar › İYS** sayfasını açın ve kullandığınız entegratörü seçin:

- **İleti Merkezi**: İleti Merkezi panelinde *Ayarlar › Güvenlik › Erişim İzinleri › API erişimine izin ver* seçeneğini açın, ardından API anahtarını ve hash değerini *Ayarlar › Güvenlik › API Erişimi* bölümünden kopyalayın. Bunları İYS marka kodunuzla birlikte girin. Orada API erişimini sabit IP adresleriyle sınırlıyorsanız Messora'nın adreslerine de izin verin.
- **NetGSM**: NetGSM kullanıcı kodunuzu, şifrenizi ve İYS marka kodunuzu girin. NetGSM'den İYS değişikliklerini almak için ayarlar sayfasında gösterilen webhook adresini NetGSM'e verin.
- **Doğrudan İYS erişimi** (ileri düzey): kendi İYS API sözleşmesi olan markalar için. İYS API kullanıcısını, şifreyi, İYS kodunu ve marka kodunu girin.

Ardından **Bağlantıyı test et** düğmesine basın. Kontroller ancak başarılı bir testten sonra başlar.

## Gönderici kimliği ve şablonlar

Ticari unvanınızı ve MERSİS numaranızı (esnafsanız adınızı ve T.C. kimlik numaranızı) girin. Messora pazarlama şablonlarınızda ticari unvanı, MERSİS numarasını, iletişim bilgisini ve ret satırını arar, eksik olanları listeler. Bunlar uyarıdır; hiçbir şey engellenmez.

## Retlerin İYS'ye bildirilmesi

Türk bir kişi WhatsApp'ta ret bildirdiğinde Messora numarayı üç iş günü içinde İYS'ye ret (MESAJ RET) olarak bildirebilir:

- **Otomatik**: hemen bildirilir.
- **Onayla**: her bildirimi bir ekip üyesi onaylar; Messora son günden bir iş günü önce hatırlatır.
- **Kapalı**: hiçbir şey bildirilmez; her ret için yine bildirim alırsınız.

Ret ifadeleri izin anahtar kelime listelerinizdir (Ayarlar › İzin). Ayarlar sayfası önerilen Türkçe ifadeleri (ör. "istemiyorum", "beni silin", "RET") tek tıkla ekler.

## Platform zorunluluğu

Messora, Türk numaralarına giden pazarlama şablonları için İYS eklentisini zorunlu tutabilir. Bu durumda eklenti olmadan pazarlama şablonları yalnızca pazarlama izni Messora'da kayıtlı kişilere gider. İstisnaları yalnızca Messora ekibi yapabilir.

## Messora'nın yapmadıkları

Messora sizin yerinize izin almaz, WhatsApp iznini İYS'ye kaydetmez (İYS'de WhatsApp kanalı yoktur) ve gönderimlerinizi tek başına hukuka uygun hâle getirmez. İzin ve mesajların içeriği işletmenizin sorumluluğundadır.

## Kaldırma

Kaldırmak hiçbir veriyi silmez: ayarlarınız, şifreli erişim bilgileriniz, İYS durumları ve bildirimler kalır; yeniden kurduğunuzda her şey geri gelir. Erişim bilgilerinin silinmesini istiyorsanız ayarlar sayfasından silin.

## Verileriniz

Market, gizlilik beyanını eksiksiz gösterir: Messora'dan ne çıkar, nereye gider, Messora neyi ne kadar süre saklar ve neyi asla yapmaz.
