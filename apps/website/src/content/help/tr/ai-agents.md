---
title: "Ora profilleri: müşterilerinizi WhatsApp'ta Ora yanıtlasın"
seoTitle: "WhatsApp AI ajanı nasıl kurulur | Messora"
description: "Messora'nın yapay zekâsı Ora için profil kurun: numara başına talimatlar, otomatik yanıt ya da öneri, insana devir kuralları, bilgi toplama, Ora kredisi ve plan bağımlılığı."
category: "ai"
order: 1
updated: 2027-01-02
howto:
  name: "Messora'da bir WhatsApp numarası için Ora profili nasıl kurulur"
  steps:
    - "Ayarlar'da Firmanın Ora ayarları sayfasını açın ve Ora’yı kullan anahtarını açın."
    - "Kenar çubuğunda Ora profilleri'ni açıp Yeni profil'e tıklayın."
    - "Profile bir ad verin ve yanıt vereceği WhatsApp numarasını seçin."
    - "Talimatlar alanına işletmenizi, ürünlerinizi ve üslubunuzu yazın."
    - "Otomatik yanıt, insana devir, bilgi toplama ve izin verilen işlemleri ayarlayın."
    - "Profili kaydedin ve Test konsolu'nda örnek bir konuşmayla deneyin."
faq:
  - q: "Müşteri bir insanla konuşmak isterse ne olur?"
    a: "Ora görüşmeyi hemen ekibinize devreder. Bu kural her zaman açıktır ve kapatılamaz, çünkü Meta'nın politikası müşteriye bir insana hızlı ve açık bir yol sunulmasını zorunlu kılar."
  - q: "Ora kredim biterse müşteriler cevapsız mı kalır?"
    a: "Hayır. Ora'nın yanıt verdiği görüşmeler Ora kredisi bitti nedeniyle ekibinize devredilir ve gelen kutusunda İnsan bekleyen olarak görünür. Krediler ay başında yenilenir."
  - q: "Ora kendi kendine kişi bilgilerini değiştirebilir mi?"
    a: "Yalnızca profilde izin verdiğiniz alanları toplar ve bunları doğrulanmamış olarak işaretler. Bir kişinin, içe aktarmanın ya da API'nin girdiği ya da bir ekip üyesinin doğruladığı değeri asla üzerine yazmaz."
---

Messora'nın yapay zekâsının adı Ora'dır. WhatsApp numaralarınıza gelen mesajları sizin talimatlarınızla yanıtlar ya da ekibinize yanıt önerir. Her numara için bir **Ora profili** açarsınız: ne bildiğini ve nasıl konuşacağını siz yazarsınız, ne zaman bir insana devredeceğini siz belirlersiniz.

## Başlamadan önce: Ora’yı açın

Önce **Market**'ten **AI ajanları** eklentisini kurun. Ardından **Ayarlar → Firmanın Ora ayarları** sayfasında **Ora’yı kullan** anahtarının açık olduğunu kontrol edin. Kapalıyken Ora hiçbir yerde çalışmaz: yanıt, öneri ya da otomasyon adımı yok. Aynı sayfada şunları da ayarlayabilirsiniz:

- **Yapay zekâ bilgilendirmesi**: Ora'nın müşteriye bir yapay zekâ asistanıyla konuştuğunu nasıl söyleyeceği (Türkçe ve İngilizce).
- **Veri paylaşımı bilgilendirmesi**: mesajların AI sağlayıcısına iletildiğini ve eğitimde kullanılmadığını açıklayan metin.
- **Konuşma ve saat başına Ora yanıtı**: hız ve maliyet koruması; aşılınca konuşma bir temsilciye geçer.
- **Ora'nın okuduğu mesaj sayısı**: Ora'nın bir turda gördüğü son mesaj sayısı.
- **Kampanya cevaplarını sınıflandır**: Ora, her kişinin kampanyaya ilk yazılı cevabını olumlu, olumsuz ya da nötr olarak etiketler.

Ora ayarlarını ve profilleri **Sahip**, **Yönetici** ve **Müdür** görebilir. Profilleri **Sahip** ve **Yönetici** değiştirir; Ora ayarlarını ise sahip ve sahibin **Kimler değiştirebilir** bölümünde seçtiği kişiler değiştirir.

## Ora profili oluşturma

{{shot:ai-agents|Ora profilleri listesi: her profilin bağlı olduğu numara, otomatik yanıt durumu ve etkin ya da duraklatılmış olduğu.}}

**Ora profilleri** sayfasında **Yeni profil**'e tıklayın. Her numaranın en fazla bir profili olur.

### Talimatlar

**Talimatlar (sistem promptu)** alanı Ora'nın bilgi kaynağıdır: kim olduğu, işletme hakkında bildikleri (ürünler, fiyat politikası, çalışma saatleri, iade koşulları, sık sorulan sorular) ve üslubu. En önemli bilgileri buraya yazın. Web siteniz, dosyalarınız ve uzun soru listeleri için [Ora bilgi bankası](/help/ai-knowledge-base) eklentisini kullanın; Ora yanıt verirken orada arama yapar. Devir, bilgilendirme ve bilgi toplama gibi platform kurallarını Messora kendisi ekler.

Metni **Düzenleyici** görünümünde başlık, liste ve kalın yazıyla biçimlendirebilir ya da **Markdown metni** görünümünde düz yazabilirsiniz. Başlıklar ve kısa listeler, Ora'nın uzun talimatları daha doğru izlemesine yardım eder. Çok uzun metinler yalnızca Markdown görünümünde açılır.

> **İpucu:** Gelen kutusunda bir görüşmeye **Ora’ya not** ekleyerek o görüşmeye özel talimat verebilirsiniz (örneğin "Bu müşteriye kargo ücretsiz"). Ora notu talimat olarak okur ve müşteriye asla aktarmaz.

### Otomatik yanıt mı, öneri mi?

- **Otomatik yanıtla** açıkken Ora müşteriye kendisi yanıt verir.
- Kapalıyken Ora yalnızca **öneri** yazar; ekibiniz gelen kutusunda öneriyi **Kabul et**, **Düzenle** ya da **Reddet** ile değerlendirir.

**Durum** alanıyla profili **Duraklatıldı** yapıp geçici olarak durdurabilirsiniz.

### İnsana devir

**İnsana devir** bölümünde Ora'nın görüşmeyi ne zaman ekibinize vereceğini seçersiniz:

- **Müşteri bir insan istediğinde**: her zaman açık. Meta'nın İş Mesajlaşma Politikası bir insana hızlı ve açık bir yol zorunlu kılar.
- **Güven şunun altındaysa**: Ora yanıtından yeterince emin değilse.
- **Ora yanıt veremediğinde**.
- **Bu niyetleri her zaman devret**: örneğin `complaint`, `refund_request`.
- **Müşteri, Ora’nın yapamayacağı bir işlem istediğinde**.
- **Bir temsilci devraldığında**: **Ora dursun** ya da **Yanıt önermeye devam etsin**.

Devirde görüşme ekibin havuzuna (ya da atanan kişiye) geçer; gelen kutusunda devir nedeni, Ora'nın yazdığı özet, müşterinin ihtiyacı ve önerilen sonraki adım görünür. Devri bekleyen görüşmeler **İnsan bekleyen** filtresinde listelenir ve ilgili kişilere bildirim gider ([Bildirimler](/help/notifications)).

**Devrederken** bölümündeki ayarlar isteğe bağlıdır:

- **Bilmediğinde ekibe sorsun**: Ora yanıtı bilmediğinde görüşmeyi hemen devretmez, müşteriyi yanıtlayabilen herkese sorar. Panelde ve mobil uygulamada bir kart çıkar. **Bakıyorum** diyen kişi soruyu 5 dakika üstlenir; yazdığı yanıt müşteriye aynen gider ve Ora görüşmeye devam eder. Müşteri 10 dakikaya kadar bekleyebilir; yanıt gelmezse görüşme her zamanki gibi devredilir. Kartta öneri yalnızca bilgi bankasında kaynağı varsa görünür ve kendiliğinden gönderilmez. İsterseniz bu sırada müşteriye kısa bir mesaj gönderilir. Yanıttan sonra aynı soruyu soran başka müşterileri tek tek seçebilir, yanıtı bilgi bankasına ekleyebilirsiniz. ClickFix'e bağlı numaralarda ve departmanın mesai saatleri dışında çalışmaz.
- **Bilmediğinde önce bir soru sorsun**: Ora yanıtı bilmediğinde devretmeden önce tek bir netleştirici soru sorar; yine bilemezse devreder. İnsan isteği, kritik konular ve yetkisiz işlemler her zaman hemen devredilir.
- **Devir mesajı**: konuşma devredildiğinde müşteriye bir kez gider (24 saat penceresi açıksa). Tutamayacağınız bir söz ya da süre yazmayın.
- **Devredilen konuşmanın sorumlusu**: sorumlusu olmayan konuşma bu kişiye atanır ve kişiye bildirim gider. Departmanı olan konuşmaları departman dağıtır.

Ora'nın neden devrettiğini **Ayarlar → Ora → Kullanım** sayfasındaki **Ora neden devretti** listesinde görürsünüz.

### Müşterinin dosyalarını okuma

**Müşterinin dosyalarını okusun** açıkken Ora, müşterinin gönderdiği resim, PDF, Word, Excel ve CSV dosyalarını okur ve yanıtında kullanır. Siz açana kadar her profilde kapalıdır.

- **Dekont, kimlik ve sağlık belgelerinde** Ora karar vermez: görüşme her zaman ekibinize geçer.
- Okuyamadığı ya da anlayamadığı dosyayı tahmin etmez; görüşmeyi devreder (açtıysanız önce bir soru sorar).

### Bilgi toplama ve izin verilen işlemler

**Müşterilerden bilgi topla** açıkken Ora yalnızca listelediğiniz alanları sorar (ad, e-posta, özel alanlar) ve bunları birer ikişer, yanıt verdikten sonra ister. Toplanan bilgi "Ora topladı, doğrulanmadı" olarak işaretlenir; ekibiniz kişi kartından doğrulayabilir. **Bilinmeyen numara için kişi oluşturabilir** ve **Mevcut kişi alanlarını güncelleyebilir** ayrı izinlerdir. **Zorunlu alanlar toplanınca yeni kişiyi ekibe devret** ile, örneğin satış ekibinize hazır bir müşteri aktarabilirsiniz. Sağlık, inanç, kimlik ya da kart numarası, parola gibi özel nitelikli veriler alan olarak eklenemez.

**İzin verilen işlemler** Ora'nın yapabileceklerini sınırlar: **Kişi oluşturma**, **Kişi alanlarını güncelleme**, **Etiket ekleme**, **Konuşma atama**, **İç not ekleme** ve **Çalıştırabileceği otomasyonlar**.

### Doğal yanıt hızı

Bu bölüm varsayılan olarak kapalıdır: Ora yanıtı hazır olur olmaz gönderir. **Yanıtı bekleterek gönder** açıkken Ora, müşterinin son mesajından sonra sizin seçtiğiniz **en az** ve **en çok** süre arasında bekler (en çok 120 saniye).

- **Yanıtın uzunluğuna göre bekle**: uzun yanıtlar daha geç gider. Kapalıysa bekleme rastgeledir.
- **Beklerken "yazıyor…" göster**: müşteri göstergeyi görür. Gösterge müşterinin mesajını okundu yapar; **Ayarlar → Genel** sayfasında okundu bilgisi kapalıysa gösterilmez.
- Müşteri beklerken yeniden yazarsa Ora bütün mesajlara tek yanıt verir.
- Bir temsilci yazar ya da görüşmeyi devralırsa, görüşme kapatılırsa bekleyen yanıt gönderilmez. Ora kapatılırsa görüşme ekibinize geçer.

Bu ayar yalnızca yanıtın ne zaman gideceğini değiştirir. Ora'nın yapay zekâ olduğunu söylemesi aşağıdaki ayara bağlıdır; sorulduğunda her zaman doğruyu söyler.

### Aramalar

**Aramalar** bölümünde Ora'nın yanıt verirken nelere bakabileceğini seçersiniz. **İnternet mağazası** açıkken Ora, bağlı mağazanızdaki ürünlere, fiyatlara, stoklara ve müşterinin kendi siparişlerine bakar ([WooCommerce](/help/woocommerce)). Yalnızca okur; bir siparişi yalnızca siparişin verildiği telefon numarasıyla paylaşır. Yaptığı aramalar konuşmanın **Aktivite** sekmesinde görünür. Ora'nın mağazaya baktığı bir yanıt, birden çok Ora isteği yaptığı için daha fazla kredi harcar.

### Yapay zekâ olduğunu söyleme

**İlk mesajda** (varsayılan), **Sorulduğunda** ya da **Hiçbir zaman**. "Hiçbir zaman" seçilirse panel uyarır, çünkü müşteriler bir insanla konuştuğunu sanabilir.

### Test konsolu

Kaydettiğiniz profili **Test konsolu**'nda örnek mesajlarla deneyin. Yanıtı, güven değerini, niyeti, devir kararını ve toplanan bilgileri görürsünüz. Müşteriye hiçbir şey gitmez. Aramalar açıksa konsol örnek mağaza verileri kullanır.

## Gelen kutusunda Ora

Bir görüşmenin başlığında kimin yanıt verdiği ve **Ora modu** görünür: **Kapalı**, **Öneri**, **Otomatik yanıt** ya da **Onay bekleyen** (Ora yazar, bir temsilci onaylayınca gönderilir). **Ora’ya devret** görüşmeyi Ora'ya verir; **Devral** ile siz devralırsınız ve bir temsilcinin yanıt yazması da görüşmeyi devralır. Müşteri panelindeki **Bu kişi için Ora** anahtarı kapalıyken Ora o kişiye hiç yanıt vermez. Ora serbest metin gönderdiği için yalnızca 24 saatlik müşteri hizmeti penceresi içinde yanıt verir. Ayrıntılar için [Ekip gelen kutusu](/help/team-inbox).

Ora'yı otomasyonlarda da kullanabilirsiniz (**Ora: otomatik cevap**, **Ora: niyet tespit et** gibi adımlar): [Otomasyonlar](/help/automations).

## Ora kredisi ve plan

Ora bütün planlarda müşterilere yanıt verebilir; oluşturabileceğiniz profil sayısı ve her ay dahil olan **Ora kredisi** planınıza bağlıdır ([Fiyatlandırma](/pricing)). Ora'nın her isteği kredi harcar; kurulum ya da model seçimi gerekmez.

Kalan krediyi **Ayarlar → Plan ve kullanım** sayfasında, Ora kullanımını **Ayarlar → Kullanım** (Ora grubu) sayfasında görürsünüz. Kredi bittiğinde:

- Ora'nın yanıt verdiği görüşmeler **Ora kredisi bitti** nedeniyle ekibinize devredilir;
- otomasyonların Ora adımları durur;
- her sayfada bir uyarı görünür.

Krediler her ay yenilenir. Plan ayrıntıları için [Plan ve faturalama](/help/billing-and-plans).

> **Önemli:** Messora konuşmaları yalnızca yapılandırılmış AI sağlayıcısına gönderir ve sağlayıcılardan, seçenek sundukları yerde, veriyi saklamamalarını ister. WhatsApp verileri model eğitiminde kullanılmaz. Ayrıntılar: [Güvenlik](/security).
