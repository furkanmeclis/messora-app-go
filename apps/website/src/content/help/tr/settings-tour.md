---
title: "Ayarlar alanında gezinme: gruplar ve sayfalar"
seoTitle: "Messora ayarları: gruplar ve sayfalar"
description: "Messora ayarlar alanının grupları, her sayfada neyi değiştirebileceğiniz, kilitli modüller, kaydet çubuğu ve kaydedilmemiş değişiklik uyarısı."
category: "workspace"
order: 1
updated: 2026-12-27
faq:
  - q: "Neden bazı ayar sayfalarını göremiyorum?"
    a: "Ayar menüsü yalnızca rolünüzün yetki verdiği sayfaları gösterir. Örneğin Ekip ve roller sayfası kullanıcı yönetme yetkisi olan rollere, API anahtarları sayfası API anahtarı yönetme yetkisi olan rollere açıktır."
  - q: "Bir sayfanın yanındaki kilit simgesi ne anlama geliyor?"
    a: "O modül mevcut planınıza dahil değil. Sayfayı açtığınızda modülün ne işe yaradığı, hangi planlarda bulunduğu ve Planı yükselt düğmesi görünür."
  - q: "Bir ayarı görebiliyorum ama değiştiremiyorum, neden?"
    a: "Rolünüz ayarları görüntüleyebiliyor ama değiştiremiyor olabilir. Örneğin Müdür rolü çalışma alanı ayarlarını okur, değiştirmek için Sahip ya da Yönetici olmanız gerekir."
---

Messora'da çalışma alanının bütün yapılandırması tek bir yerde, **Ayarlar** alanında toplanır. Bu yazıda ayarların nasıl gruplandığını, her sayfada neyi değiştirebileceğinizi ve kaydetme düzeninin nasıl çalıştığını bulacaksınız.

## Ayarlara nasıl ulaşılır?

Kenar çubuğundaki **Yönetim** grubunda **Ayarlar**'a tıklayın. Geniş ekranlarda solda gruplanmış bir menü açılır; dar ekranlarda ve telefonda aynı menü sayfanın üstünde **Bir ayar sayfasına git** seçim kutusu olarak görünür.

{{shot:settings|Ayarlar alanı: solda gruplara ayrılmış ayar menüsü, sağda Firma ayarları sayfası.}}

Menüde yalnızca rolünüzün açabildiği sayfalar listelenir. Bir grubun hiçbir sayfasına yetkiniz yoksa grup da görünmez. Rollerin neleri yapabildiğini [Roller ve yetkiler](/help/roles-and-permissions) yazısında anlatıyoruz.

## Gruplar ve sayfalar

### Firma

| Sayfa | Ne yapılır? |
|---|---|
| **Firma ayarları** | Firmanızın adı ve logosu; yeni üyeler için varsayılan dil, saat dilimi, tarih ve saat biçimi; firma bölgesi (para birimini ve vergiyi belirler; ilk proforma ya da faturadan sonra yalnızca destek değiştirebilir); hangi rollerin iki adımlı doğrulama kullanmak zorunda olduğu; hareketsizlikte ne zaman çıkış yapılacağı ve bir oturumun en fazla ne kadar süreceği; okundu bilgisi. Kendi e-posta sunucunuz yoksa çalışma alanınızın e-postalarının gönderen adı ve yanıt adresi de buradadır. |
| **Ekip ve roller** | Kullanıcıları davet etme, rollerini değiştirme, devre dışı bırakma ve rollerin kapsamı. |
| **Bildirim varsayılanları** | Üyelerin varsayılan olarak hangi bildirimleri alacağı. Her üye kendi tercihlerini hesabından değiştirebilir. Bkz. [Bildirimler](/help/notifications). |
| **E-posta sunucusu** | Kendi SMTP sunucunuz üzerinden gönderim. Yalnızca bu özelliği içeren planlarda görünür. |

### Plan ve ödeme

| Sayfa | Ne yapılır? |
|---|---|
| **Plan ve kullanım** | Planınızın neleri kapsadığı ve ne kadarının kullanıldığı. |
| **Faturalama** | Abonelik, ödemeler, proformalar, faturalar ve AI kredileri. Ayrıntılar: [Faturalama ve planlar](/help/billing-and-plans). |
| **Tavsiye programı** | Davet bağlantınız ve ödülleriniz; [tavsiye programı](/help/referral-programme) çalışma alanınızda açıksa görünür. |

### WhatsApp

| Sayfa | Ne yapılır? |
|---|---|
| **Numaralar** | Bağlı telefon numaraları ve görünen adları. Bkz. [Telefon numaraları ve görünen ad](/help/phone-numbers-and-display-name). |
| **WhatsApp bağlantısı** | WhatsApp numaralarınızı Meta üzerinden bağlama. Bkz. [WhatsApp'ı bağlama](/help/connect-whatsapp). |
| **Meta ücretleri** | Maliyet tahminlerinde kullanılan, Meta'nın mesaj başı ücret tarifesi. |

### Mesajlaşma

| Sayfa | Ne yapılır? |
|---|---|
| **Hazır yanıtlar** | Ekibin gelen kutusunda "/" ile eklediği kayıtlı yanıtlar. |
| **İzin ve abonelikten çıkma** | Durdurma ve yeniden başlatma kelimeleri, onay mesajları ve izni bilinmeyen kişilere nasıl davranılacağı. |
| **Sessiz saatler** | Kampanyaların ve otomasyonların mesajlarını sabaha kadar beklettiği saatler. |
| **Kampanya koruması** | Çalışan bir kampanyanın numaranızı korumak için kendini ne zaman durduracağı. |
| **Şablon varsayılanları** | Yeni bir şablonun başlangıçtaki dili, kategorisi ve alt bilgisi. |
| **Onaylar** | Sahip ya da yönetici bekleyen şablon talepleri. |
| **İYS** | Ücretsiz İYS eklentisiyle Türkiye (+90) numaraları için onay kontrolü. Bkz. [İYS](/help/iys-scope-and-checks). |

### Yapay zekâ

**Yapay zekâ ayarları** sayfasında yapay zekâyı açar ve sınırlarını belirlersiniz; **Kullanım** harcanan AI kredilerini gösterir. AI profilleri kenar çubuğundadır. Ayrıntılar: [Yapay zekâ ajanları](/help/ai-agents).

### Bağlantılar

| Sayfa | Ne yapılır? |
|---|---|
| **API anahtarları** | Entegrasyonlarınız için yetki kapsamlı anahtarlar. |
| **Webhook'lar** | Olaylar olduğunda sistemlerinize gönderilen imzalı istekler. |
| **Bağlı uygulamalar (MCP)** | Sizin adınıza çalışan Claude, ChatGPT, Cursor gibi yapay zekâ istemcileri. Her üye kendi bağlantılarını görür. |

Bu sayfaların her biri, eklentisi [Market](/help/market)'ten kurulunca görünür. Adım adım anlatım: [API anahtarları ve webhook'lar](/help/api-keys-and-webhooks) ile [MCP ve bağlı uygulamalar](/help/mcp-connected-apps).

### Kayıtlar ve veriler

| Sayfa | Ne yapılır? |
|---|---|
| **Denetim kaydı** | Güvenlikle ilgili bütün işlemler, en yeniden eskiye. Kayıtlar değiştirilemez ve silinemez. |
| **Başarısız işler** | Birkaç denemeden sonra tamamlanamayan arka plan işleri; yeniden deneyin ya da silin. |
| **Veri ve gizlilik** | Firmanızın verilerini dışa aktarma, anonimleştirme ya da silme talepleri. Bkz. [Firma veri talepleri](/help/company-data-requests). |

Kişisel şifreniz, iki adımlı doğrulamanız ve passkey'leriniz bu bölümde değil, hesabınızda yer alır: [Hesap güvenliği](/help/account-security).

## Kilitli modüller

Planınıza dahil olmayan bir modülün yanında kilit simgesi görürsünüz. Kenar çubuğunda kilitli bir öğeye tıkladığınızda bir tanıtım penceresi açılır; sayfanın adresine doğrudan gittiğinizde aynı tanıtım tam sayfa görünür. Tanıtımda şunlar yer alır:

- modülün ne işe yaradığı ve üç kısa madde,
- **Dahil olduğu planlar**,
- **Planı yükselt** (sizi **Plan ve kullanım** sayfasına götürür),
- **Daha fazla bilgi** (messora.tech'teki özellik sayfası) ve **Şimdi değil**.

Kilitli olabilen modüller arasında API anahtarları, webhook'lar, yapay zekâ ajanları, MCP sunucusu ve yapay zekâ asistanı bulunur.

> **Not:** Planınızı düşürdüyseniz daha önce kurduğunuz kayıtlar (API anahtarları, webhook uç noktaları, ajanlar) silinmez. Sayfanın üstünde bir uyarı görünür; kayıtları inceleyip silebilirsiniz, ama değiştiremez ya da yenisini ekleyemezsiniz.

## Kaydet çubuğu ve kaydedilmemiş değişiklikler

Ayar sayfaları bölümlere ayrılmıştır ve her bölüm kendi başına kaydedilir:

1. Bir alanı değiştirdiğinizde bölümün altındaki çubukta **Kaydedilmemiş değişiklikler** yazısı belirir ve çubuk ekranın altına yapışır; böylece uzun sayfalarda da görünür kalır.
2. Değişikliği uygulamak için **Kaydet**'e basın.
3. Değişikliği geri almak için **Vazgeç**'e basın; alanlar kayıtlı değerlerine döner.

Kaydetmediğiniz bir değişiklik varken panel içinde başka bir sayfaya geçmek isterseniz **Kaydetmeden çıkılsın mı?** penceresi açılır. **Kaydetmeden çık** derseniz değişiklikler kaybolur; kaydetmek için **Sayfada kal**'ı seçin. Tarayıcı sekmesini kapatmaya ya da sayfayı yenilemeye çalıştığınızda da tarayıcınız sizi uyarır.

> **İpucu:** Rolünüz bir ayarı yalnızca görüntüleyebiliyorsa alanlar salt okunur gösterilir ve kaydet çubuğu çıkmaz.
