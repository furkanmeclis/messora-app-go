---
title: "AI ajanları: WhatsApp'ta yapay zekâ ile yanıt verin"
seoTitle: "WhatsApp AI ajanı nasıl kurulur | Messora"
description: "Messora AI ajanlarını kurun: numara başına talimatlar, otomatik yanıt ya da öneri, insana devir kuralları, bilgi toplama, AI kredisi ve plan bağımlılığı."
category: "ai"
order: 1
updated: 2026-11-29
howto:
  name: "Messora'da bir WhatsApp numarası için AI ajanı nasıl kurulur"
  steps:
    - "Ayarlar'da Yapay zekâ ayarları sayfasını açın ve Yapay zekâ açık anahtarını açın."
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

> **Not:** Kenar çubuğunda bu bölüm **AI profilleri**, Ayarlar'da **Yapay zekâ ajanları** olarak geçer; ikisi aynı sayfayı açar.

## Başlamadan önce: yapay zekâyı açın

Yapay zekâ çalışma alanında varsayılan olarak kapalıdır. **Ayarlar → Yapay zekâ ayarları** sayfasında **Yapay zekâ açık** anahtarını açın. Kapalıyken hiçbir yerde AI işi çalışmaz: yanıt, öneri ya da otomasyon adımı yok. Aynı sayfada şunları da ayarlayabilirsiniz:

- **Varsayılan model**: Messora AI kurulum gerektirmeden yanıt verir ve AI kredisiyle ödenir. Kendi AI anahtarınızı bağladıysanız (Kurumsal plan) sağlayıcısını ve modelini burada seçersiniz; kendi modelini seçmeyen profiller bunu kullanır.
- **Yapay zekâ bilgilendirmesi**: AI'ın müşteriye bir yapay zekâ asistanıyla konuştuğunu nasıl söyleyeceği (Türkçe ve İngilizce).
- **Veri paylaşımı bilgilendirmesi**: mesajların AI sağlayıcısına iletildiğini ve eğitimde kullanılmadığını açıklayan metin.
- **Konuşma ve saat başına AI yanıtı**: hız ve maliyet koruması; aşılınca konuşma bir temsilciye geçer.

AI ayarlarını ve profilleri **Sahip**, **Yönetici** ve **Müdür** görebilir; değiştirmek **Sahip** ve **Yönetici** rollerine açıktır.

## AI profili oluşturma

{{shot:ai-agents|Yapay zekâ profilleri listesi: her profilin bağlı olduğu numara, modeli, otomatik yanıt durumu ve etkin ya da duraklatılmış olduğu.}}

**AI profilleri** sayfasında **Yeni profil**'e tıklayın. Her numaranın en fazla bir profili olur.

### Talimatlar

**Talimatlar (sistem promptu)** alanı ajanın bilgi kaynağıdır: kim olduğu, işletme hakkında bildikleri (ürünler, fiyat politikası, çalışma saatleri, iade koşulları, sık sorulan sorular) ve üslubu. Ayrı bir belge yükleme alanı yoktur; ajanın bilmesi gereken her şeyi buraya yazın. Devir, bilgilendirme ve bilgi toplama gibi platform kurallarını Messora kendisi ekler.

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

### Bilgi toplama ve izin verilen işlemler

**Müşterilerden bilgi topla** açıkken AI yalnızca listelediğiniz alanları sorar (ad, e-posta, özel alanlar) ve bunları birer ikişer, yanıt verdikten sonra ister. Toplanan bilgi "yapay zekâ topladı, doğrulanmadı" olarak işaretlenir; ekibiniz kişi kartından doğrulayabilir. **Bilinmeyen numara için kişi oluşturabilir** ve **Mevcut kişi alanlarını güncelleyebilir** ayrı izinlerdir. **Zorunlu alanlar toplanınca yeni kişiyi ekibe devret** ile, örneğin satış ekibinize hazır bir müşteri aktarabilirsiniz. Sağlık, inanç, kimlik ya da kart numarası, parola gibi özel nitelikli veriler alan olarak eklenemez.

**İzin verilen işlemler** AI'ın yapabileceklerini sınırlar: **Kişi oluşturma**, **Kişi alanlarını güncelleme**, **Etiket ekleme**, **Konuşma atama**, **İç not ekleme** ve **Çalıştırabileceği otomasyonlar**.

### Yapay zekâ olduğunu söyleme

**İlk mesajda** (varsayılan), **Sorulduğunda** ya da **Hiçbir zaman**. "Hiçbir zaman" seçilirse panel uyarır, çünkü müşteriler bir insanla konuştuğunu sanabilir.

### Test konsolu

Kaydettiğiniz profili **Test konsolu**'nda örnek mesajlarla deneyin. Yanıtı, güven değerini, niyeti, devir kararını ve toplanan bilgileri görürsünüz. Müşteriye hiçbir şey gitmez.

## Gelen kutusunda AI

Bir görüşmenin başlığında kimin yanıt verdiği ve **AI modu** görünür: **Kapalı**, **Öneri**, **Otomatik yanıt** ya da **Onay bekleyen** (AI yazar, bir temsilci onaylayınca gönderilir). **AI’a devret** görüşmeyi AI'a verir; **Devral** ile siz devralırsınız ve bir temsilcinin yanıt yazması da görüşmeyi devralır. Müşteri panelindeki **Bu kişi için AI** anahtarı kapalıyken AI o kişiye hiç yanıt vermez. AI serbest metin gönderdiği için yalnızca 24 saatlik müşteri hizmeti penceresi içinde yanıt verir. Ayrıntılar için [Ekip gelen kutusu](/help/team-inbox).

AI'ı otomasyonlarda da kullanabilirsiniz (**AI: otomatik cevap**, **AI: niyet tespit et** gibi adımlar): [Otomasyonlar](/help/automations).

## AI kredisi ve plan

AI ajanları bütün planlarda vardır; oluşturabileceğiniz profil sayısı ve her ay dahil olan **AI kredisi** planınıza bağlıdır ([Fiyatlandırma](/pricing)). AI istekleri Messora AI ile yapılır ve kredi harcar; kurulum ya da model seçimi gerekmez. Kurumsal planda kendi AI sağlayıcı anahtarlarınızı bağlayıp modeli seçebilirsiniz; bu istekler kredi harcamaz. Kendi anahtarınız kapalıyken Messora AI yanıt verir ve kredi harcanır.

Kalan krediyi **Ayarlar → Plan ve kullanım** sayfasında, yapay zekâ kullanımını **Ayarlar → Kullanım** (Yapay zekâ grubu) sayfasında görürsünüz: Messora AI için AI kredisi, kendi anahtarınızla yapılan istekler için token ve maliyet. Kredi bittiğinde:

- AI'ın yanıt verdiği görüşmeler **AI kredisi bitti** nedeniyle ekibinize devredilir;
- otomasyonların AI adımları durur;
- her sayfada bir uyarı görünür.

Krediler her ay yenilenir. Plan ayrıntıları için [Plan ve faturalama](/help/billing-and-plans).

> **Önemli:** Messora konuşmaları yalnızca yapılandırılmış AI sağlayıcısına gönderir ve sağlayıcılardan, seçenek sundukları yerde, veriyi saklamamalarını ister. WhatsApp verileri model eğitiminde kullanılmaz. Ayrıntılar: [Güvenlik](/security).
