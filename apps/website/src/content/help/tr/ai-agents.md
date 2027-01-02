---
title: "AI ajanları: WhatsApp'ta yapay zekâ ile yanıt verin"
seoTitle: "WhatsApp AI ajanı nasıl kurulur | Messora"
description: "Messora AI ajanlarını kurun: numara başına talimatlar, otomatik yanıt ya da öneri, insana devir kuralları, bilgi toplama, AI kredisi ve plan bağımlılığı."
category: "ai"
order: 1
updated: 2027-01-02
howto:
  name: "Messora'da bir WhatsApp numarası için AI ajanı nasıl kurulur"
  steps:
    - "Ayarlar'da Yapay zekâ ayarları sayfasını açın ve Yapay zekâyı kullan anahtarını açın."
    - "Kenar çubuğunda AI profilleri'ni açıp Yeni profil'e tıklayın."
    - "Profile bir ad verin ve yanıt vereceği WhatsApp numarasını seçin."
    - "Talimatlar alanına işletmenizi, ürünlerinizi ve üslubunuzu yazın."
    - "Otomatik yanıt, insana devir, bilgi toplama ve izin verilen işlemleri ayarlayın."
    - "Profili kaydedin ve Test konsolu'nda örnek bir konuşmayla deneyin."
faq:
  - q: "Müşteri bir insanla konuşmak isterse ne olur?"
    a: "AI görüşmeyi hemen ekibinize devreder. Bu kural her zaman açıktır ve kapatılamaz, çünkü Meta'nın politikası müşteriye bir insana hızlı ve açık bir yol sunulmasını zorunlu kılar."
  - q: "AI kredim biterse müşteriler cevapsız mı kalır?"
    a: "Hayır. AI'ın yanıt verdiği görüşmeler AI kredisi bitti nedeniyle ekibinize devredilir ve gelen kutusunda İnsan bekleyen olarak görünür. Krediler ay başında yenilenir."
  - q: "AI kendi kendine kişi bilgilerini değiştirebilir mi?"
    a: "Yalnızca profilde izin verdiğiniz alanları toplar ve bunları doğrulanmamış olarak işaretler. Bir kişinin, içe aktarmanın ya da API'nin girdiği ya da bir ekip üyesinin doğruladığı değeri asla üzerine yazmaz."
---

AI ajanları, WhatsApp numaralarınıza gelen mesajları sizin talimatlarınızla yanıtlar ya da ekibinize yanıt önerir. Her ajan bir **AI profilidir**: bir numaraya bağlanır, ne bildiğini ve nasıl konuşacağını siz yazarsınız, ne zaman bir insana devredeceğini siz belirlersiniz.

## Başlamadan önce: yapay zekâyı açın

Önce **Market**'ten **AI ajanları** eklentisini kurun. Ardından **Ayarlar → Yapay zekâ ayarları** sayfasında **Yapay zekâyı kullan** anahtarının açık olduğunu kontrol edin. Kapalıyken hiçbir yerde AI işi çalışmaz: yanıt, öneri ya da otomasyon adımı yok. Aynı sayfada şunları da ayarlayabilirsiniz:

- **Yapay zekâ bilgilendirmesi**: AI'ın müşteriye bir yapay zekâ asistanıyla konuştuğunu nasıl söyleyeceği (Türkçe ve İngilizce).
- **Veri paylaşımı bilgilendirmesi**: mesajların AI sağlayıcısına iletildiğini ve eğitimde kullanılmadığını açıklayan metin.
- **Konuşma ve saat başına AI yanıtı**: hız ve maliyet koruması; aşılınca konuşma bir temsilciye geçer.
- **AI'ın okuduğu mesaj sayısı**: AI'ın bir turda gördüğü son mesaj sayısı.
- **Kampanya cevaplarını sınıflandır**: AI, her kişinin kampanyaya ilk yazılı cevabını olumlu, olumsuz ya da nötr olarak etiketler.

AI ayarlarını ve profilleri **Sahip**, **Yönetici** ve **Müdür** görebilir. Profilleri **Sahip** ve **Yönetici** değiştirir; AI ayarlarını ise sahip ve sahibin **Kimler değiştirebilir** bölümünde seçtiği kişiler değiştirir.

## AI profili oluşturma

{{shot:ai-agents|Yapay zekâ profilleri listesi: her profilin bağlı olduğu numara, otomatik yanıt durumu ve etkin ya da duraklatılmış olduğu.}}

**AI profilleri** sayfasında **Yeni profil**'e tıklayın. Her numaranın en fazla bir profili olur.

### Talimatlar

**Talimatlar (sistem promptu)** alanı ajanın bilgi kaynağıdır: kim olduğu, işletme hakkında bildikleri (ürünler, fiyat politikası, çalışma saatleri, iade koşulları, sık sorulan sorular) ve üslubu. En önemli bilgileri buraya yazın. Web siteniz, dosyalarınız ve uzun soru listeleri için [AI bilgi bankası](/help/ai-knowledge-base) eklentisini kullanın; ajanlar yanıt verirken orada arama yapar. Devir, bilgilendirme ve bilgi toplama gibi platform kurallarını Messora kendisi ekler.

Metni **Düzenleyici** görünümünde başlık, liste ve kalın yazıyla biçimlendirebilir ya da **Markdown metni** görünümünde düz yazabilirsiniz. Başlıklar ve kısa listeler, ajanın uzun talimatları daha doğru izlemesine yardım eder. Çok uzun metinler yalnızca Markdown görünümünde açılır.

> **İpucu:** Gelen kutusunda bir görüşmeye **AI’a not** ekleyerek o görüşmeye özel talimat verebilirsiniz (örneğin "Bu müşteriye kargo ücretsiz"). AI notu talimat olarak okur ve müşteriye asla aktarmaz.

### Otomatik yanıt mı, öneri mi?

- **Otomatik yanıtla** açıkken AI müşteriye kendisi yanıt verir.
- Kapalıyken AI yalnızca **öneri** yazar; ekibiniz gelen kutusunda öneriyi **Kabul et**, **Düzenle** ya da **Reddet** ile değerlendirir.

**Durum** alanıyla profili **Duraklatıldı** yapıp geçici olarak durdurabilirsiniz.

### İnsana devir

**İnsana devir** bölümünde AI'ın görüşmeyi ne zaman ekibinize vereceğini seçersiniz:

- **Müşteri bir insan istediğinde**: her zaman açık. Meta'nın İş Mesajlaşma Politikası bir insana hızlı ve açık bir yol zorunlu kılar.
- **Güven şunun altındaysa**: AI yanıtından yeterince emin değilse.
- **Yapay zekâ yanıt veremediğinde**.
- **Bu niyetleri her zaman devret**: örneğin `complaint`, `refund_request`.
- **Müşteri, yapay zekânın yapamayacağı bir işlem istediğinde**.
- **Bir temsilci devraldığında**: **AI dursun** ya da **Yanıt önermeye devam etsin**.

Devirde görüşme ekibin havuzuna (ya da atanan kişiye) geçer; gelen kutusunda devir nedeni, AI'ın yazdığı özet, müşterinin ihtiyacı ve önerilen sonraki adım görünür. Devri bekleyen görüşmeler **İnsan bekleyen** filtresinde listelenir ve ilgili kişilere bildirim gider ([Bildirimler](/help/notifications)).

**Devrederken** bölümündeki ayarlar isteğe bağlıdır:

- **Bilmediğinde ekibe sorsun**: AI yanıtı bilmediğinde görüşmeyi hemen devretmez, müşteriyi yanıtlayabilen herkese sorar. Panelde ve mobil uygulamada bir kart çıkar. **Bakıyorum** diyen kişi soruyu 5 dakika üstlenir; yazdığı yanıt müşteriye aynen gider ve AI görüşmeye devam eder. Müşteri 10 dakikaya kadar bekleyebilir; yanıt gelmezse görüşme her zamanki gibi devredilir. Kartta öneri yalnızca bilgi bankasında kaynağı varsa görünür ve kendiliğinden gönderilmez. İsterseniz bu sırada müşteriye kısa bir mesaj gönderilir. Yanıttan sonra aynı soruyu soran başka müşterileri tek tek seçebilir, yanıtı bilgi bankasına ekleyebilirsiniz. ClickFix'e bağlı numaralarda ve departmanın mesai saatleri dışında çalışmaz.
- **Bilmediğinde önce bir soru sorsun**: AI yanıtı bilmediğinde devretmeden önce tek bir netleştirici soru sorar; yine bilemezse devreder. İnsan isteği, kritik konular ve yetkisiz işlemler her zaman hemen devredilir.
- **Devir mesajı**: konuşma devredildiğinde müşteriye bir kez gider (24 saat penceresi açıksa). Tutamayacağınız bir söz ya da süre yazmayın.
- **Devredilen konuşmanın sorumlusu**: sorumlusu olmayan konuşma bu kişiye atanır ve kişiye bildirim gider. Departmanı olan konuşmaları departman dağıtır.

AI'ın neden devrettiğini **Ayarlar → AI → Kullanım** sayfasındaki **Yapay zekâ neden devretti** listesinde görürsünüz.

### Müşterinin dosyalarını okuma

**Müşterinin dosyalarını okusun** açıkken AI, müşterinin gönderdiği resim, PDF, Word, Excel ve CSV dosyalarını okur ve yanıtında kullanır. Siz açana kadar her profilde kapalıdır.

- **Dekont, kimlik ve sağlık belgelerinde** AI karar vermez: görüşme her zaman ekibinize geçer.
- Okuyamadığı ya da anlayamadığı dosyayı tahmin etmez; görüşmeyi devreder (açtıysanız önce bir soru sorar).

### Bilgi toplama ve izin verilen işlemler

**Müşterilerden bilgi topla** açıkken AI yalnızca listelediğiniz alanları sorar (ad, e-posta, özel alanlar) ve bunları birer ikişer, yanıt verdikten sonra ister. Toplanan bilgi "yapay zekâ topladı, doğrulanmadı" olarak işaretlenir; ekibiniz kişi kartından doğrulayabilir. **Bilinmeyen numara için kişi oluşturabilir** ve **Mevcut kişi alanlarını güncelleyebilir** ayrı izinlerdir. **Zorunlu alanlar toplanınca yeni kişiyi ekibe devret** ile, örneğin satış ekibinize hazır bir müşteri aktarabilirsiniz. Sağlık, inanç, kimlik ya da kart numarası, parola gibi özel nitelikli veriler alan olarak eklenemez.

**İzin verilen işlemler** AI'ın yapabileceklerini sınırlar: **Kişi oluşturma**, **Kişi alanlarını güncelleme**, **Etiket ekleme**, **Konuşma atama**, **İç not ekleme** ve **Çalıştırabileceği otomasyonlar**.

### Doğal yanıt hızı

Bu bölüm varsayılan olarak kapalıdır: AI yanıtı hazır olur olmaz gönderir. **Yanıtı bekleterek gönder** açıkken AI, müşterinin son mesajından sonra sizin seçtiğiniz **en az** ve **en çok** süre arasında bekler (en çok 120 saniye).

- **Yanıtın uzunluğuna göre bekle**: uzun yanıtlar daha geç gider. Kapalıysa bekleme rastgeledir.
- **Beklerken "yazıyor…" göster**: müşteri göstergeyi görür. Gösterge müşterinin mesajını okundu yapar; **Ayarlar → Genel** sayfasında okundu bilgisi kapalıysa gösterilmez.
- Müşteri beklerken yeniden yazarsa AI bütün mesajlara tek yanıt verir.
- Bir temsilci yazar ya da görüşmeyi devralırsa, görüşme kapatılırsa bekleyen yanıt gönderilmez. AI kapatılırsa görüşme ekibinize geçer.

Bu ayar yalnızca yanıtın ne zaman gideceğini değiştirir. AI'ın yapay zekâ olduğunu söylemesi aşağıdaki ayara bağlıdır; sorulduğunda her zaman doğruyu söyler.

### Aramalar

**Aramalar** bölümünde AI'ın yanıt verirken nelere bakabileceğini seçersiniz. **İnternet mağazası** açıkken AI, bağlı mağazanızdaki ürünlere, fiyatlara, stoklara ve müşterinin kendi siparişlerine bakar ([WooCommerce](/help/woocommerce)). Yalnızca okur; bir siparişi yalnızca siparişin verildiği telefon numarasıyla paylaşır. Yaptığı aramalar konuşmanın **Aktivite** sekmesinde görünür. AI'ın mağazaya baktığı bir yanıt, birden çok AI isteği yaptığı için daha fazla kredi harcar.

### Yapay zekâ olduğunu söyleme

**İlk mesajda** (varsayılan), **Sorulduğunda** ya da **Hiçbir zaman**. "Hiçbir zaman" seçilirse panel uyarır, çünkü müşteriler bir insanla konuştuğunu sanabilir.

### Test konsolu

Kaydettiğiniz profili **Test konsolu**'nda örnek mesajlarla deneyin. Yanıtı, güven değerini, niyeti, devir kararını ve toplanan bilgileri görürsünüz. Müşteriye hiçbir şey gitmez. Aramalar açıksa konsol örnek mağaza verileri kullanır.

## Gelen kutusunda AI

Bir görüşmenin başlığında kimin yanıt verdiği ve **Ora modu** görünür: **Kapalı**, **Öneri**, **Otomatik yanıt** ya da **Yanıtları siz onaylayın** (Ora yazar, bir temsilci onaylayınca gönderilir). **Ora’ya devret** görüşmeyi Ora'ya verir; **Devral** ile siz devralırsınız ve bir temsilcinin yanıt yazması da görüşmeyi devralır. Müşteri panelindeki **Bu kişi için Ora** anahtarı kapalıyken Ora o kişiye hiç yanıt vermez. Ora serbest metin gönderdiği için yalnızca 24 saatlik müşteri hizmeti penceresi içinde yanıt verir. Ayrıntılar için [Ekip gelen kutusu](/help/team-inbox).

AI'ı otomasyonlarda da kullanabilirsiniz (**AI: otomatik cevap**, **AI: niyet tespit et** gibi adımlar): [Otomasyonlar](/help/automations).

## AI kredisi ve plan

AI ajanları bütün planlarda vardır; oluşturabileceğiniz profil sayısı ve her ay dahil olan **AI kredisi** planınıza bağlıdır ([Fiyatlandırma](/pricing)). AI istekleri Messora AI ile yapılır ve kredi harcar; kurulum ya da model seçimi gerekmez.

Kalan krediyi **Ayarlar → Plan ve kullanım** sayfasında, yapay zekâ kullanımını **Ayarlar → Kullanım** (Yapay zekâ grubu) sayfasında görürsünüz. Kredi bittiğinde:

- AI'ın yanıt verdiği görüşmeler **AI kredisi bitti** nedeniyle ekibinize devredilir;
- otomasyonların AI adımları durur;
- her sayfada bir uyarı görünür.

Krediler her ay yenilenir. Plan ayrıntıları için [Plan ve faturalama](/help/billing-and-plans).

> **Önemli:** Messora konuşmaları yalnızca yapılandırılmış AI sağlayıcısına gönderir ve sağlayıcılardan, seçenek sundukları yerde, veriyi saklamamalarını ister. WhatsApp verileri model eğitiminde kullanılmaz. Ayrıntılar: [Güvenlik](/security).
