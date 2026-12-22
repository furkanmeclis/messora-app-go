---
title: "Ayarlar alanında gezinme: gruplar ve sayfalar"
seoTitle: "Messora ayarları: gruplar ve sayfalar"
description: "Messora ayarlar alanının grupları, her sayfada neyi değiştirebileceğiniz, kilitli modüller, kaydet çubuğu ve kaydedilmemiş değişiklik uyarısı."
category: "workspace"
order: 1
updated: 2026-12-22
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

{{shot:settings|Ayarlar alanı: solda gruplara ayrılmış ayar menüsü, sağda Genel sayfası.}}

Menüde yalnızca rolünüzün açabildiği sayfalar listelenir. Bir grubun hiçbir sayfasına yetkiniz yoksa grup da görünmez. Rollerin neleri yapabildiğini [Roller ve yetkiler](/help/roles-and-permissions) yazısında anlatıyoruz.

## Gruplar ve sayfalar

### Çalışma alanı

| Sayfa | Ne yapılır? |
|---|---|
| **Genel** | Kuruluşunuzun adı ve logosu. Ad panelde, e-postalarda ve giriş sayfasında görünür. |
| **Dil ve saat** | Firma bölgesi (para birimini ve vergiyi belirler; ilk faturadan sonra yalnızca destek değiştirebilir) ve yeni üyeler için varsayılan dil, saat dilimi, tarih ve saat biçimi. Herkes dilini, saatini ve kendi bölgesini profilinden değiştirebilir. |
| **Ekip ve roller** | Kullanıcıları davet etme, rollerini değiştirme, devre dışı bırakma ve rollerin kapsamı. |
| **Plan ve kullanım** | Planınızın neleri kapsadığı ve ne kadarının kullanıldığı. |
| **Faturalama** | Abonelik, ödemeler, proformalar, faturalar ve AI kredileri. Ayrıntılar: [Faturalama ve planlar](/help/billing-and-plans). |

### Kanallar

| Sayfa | Ne yapılır? |
|---|---|
| **WhatsApp bağlantısı** | Messora'nın WhatsApp numaralarınız için Meta'ya nasıl bağlandığı. Bkz. [WhatsApp'ı bağlama](/help/connect-whatsapp). |
| **Numaralar** | Bağlı telefon numaraları ve görünen adları. Bkz. [Telefon numaraları ve görünen ad](/help/phone-numbers-and-display-name). |
| **Meta ücretleri** | Maliyet tahminlerinde kullanılan, Meta'nın mesaj başı ücret tarifesi. |

### Mesajlaşma

| Sayfa | Ne yapılır? |
|---|---|
| **İzin ve abonelikten çıkma** | Durdurma ve yeniden başlatma kelimeleri, onay mesajları ve izni bilinmeyen kişilere nasıl davranılacağı. |
| **Kampanya koruması** | Çalışan bir kampanyanın numaranızı korumak için kendini ne zaman durduracağı. |
| **Medya kütüphanesi** | Yeni yüklenen dosyaların varsayılan olarak bütün ekiple paylaşılıp paylaşılmayacağı. Bkz. [Medya kütüphanesi](/help/media-library). |

### Yapay zekâ

**Yapay zekâ ayarları**, **Yapay zekâ ajanları**, **Modeller** ve **Kullanım** sayfalarında yapay zekânın çalışma alanınızdaki varsayılanlarını, ajanlarınızı ve kredi kullanımını yönetirsiniz. **Sağlayıcılar** sayfası, kendi yapay zekâ anahtarlarınızı kullanmanızı sağlar ve yalnızca planınız bu özelliği içeriyorsa menüde görünür. Ayrıntılar: [Yapay zekâ ajanları](/help/ai-agents).

### Geliştirici

| Sayfa | Ne yapılır? |
|---|---|
| **API anahtarları** | Entegrasyonlarınız için yetki kapsamlı anahtarlar. |
| **Webhook'lar** | Olaylar olduğunda sistemlerinize gönderilen imzalı istekler. |
| **Bağlı uygulamalar (MCP)** | Sizin adınıza çalışan Claude, ChatGPT, Cursor gibi yapay zekâ istemcileri. Her üye kendi bağlantılarını görür. |
| **API dokümanı** | Etkileşimli API referansını yeni sekmede açar. |

Bu sayfaları [API anahtarları ve webhook'lar](/help/api-keys-and-webhooks) ile [MCP ve bağlı uygulamalar](/help/mcp-connected-apps) yazılarında adım adım anlatıyoruz.

### E-posta

**E-posta sunucusu** sayfasında çalışma alanınızın e-postalarının gönderen adını ve yanıt adresini belirlersiniz; bu ayar her planda vardır. Kendi SMTP sunucunuz üzerinden gönderim bölümü ise yalnızca bu özelliği içeren planlarda açılır.

### Güvenlik

| Sayfa | Ne yapılır? |
|---|---|
| **İki adımlı doğrulama ve oturumlar** | Hangi rollerin iki adımlı doğrulama kullanmak zorunda olduğu, hareketsizlikte kaç saat sonra çıkış yapılacağı ve bir oturumun en fazla kaç gün süreceği. |
| **Denetim kaydı** | Güvenlikle ilgili bütün işlemler, en yeniden eskiye. Kayıtlar değiştirilemez ve silinemez. |

Kişisel şifreniz, iki adımlı doğrulamanız ve passkey'leriniz bu bölümde değil, hesabınızda yer alır: [Hesap güvenliği](/help/account-security).

### Bildirimler

**Bildirim varsayılanları**, çalışma alanının üyelerinin varsayılan olarak hangi bildirimleri alacağını belirler. Her üye kendi tercihlerini hesabından değiştirebilir. Bkz. [Bildirimler](/help/notifications).

## Kilitli modüller

Planınıza dahil olmayan bir modülün yanında kilit simgesi görürsünüz. Kenar çubuğunda kilitli bir öğeye tıkladığınızda bir tanıtım penceresi açılır; sayfanın adresine doğrudan gittiğinizde aynı tanıtım tam sayfa görünür. Tanıtımda şunlar yer alır:

- modülün ne işe yaradığı ve üç kısa madde,
- **Dahil olduğu planlar**,
- **Planı yükselt** (sizi **Plan ve kullanım** sayfasına götürür),
- **Daha fazla bilgi** (messora.tech'teki özellik sayfası) ve **Şimdi değil**.

Kilitli olabilen modüller arasında API anahtarları, webhook'lar, yapay zekâ ajanları, kendi yapay zekâ anahtarlarınız, MCP sunucusu ve yapay zekâ asistanı bulunur.

> **Not:** Planınızı düşürdüyseniz daha önce kurduğunuz kayıtlar (API anahtarları, webhook uç noktaları, ajanlar) silinmez. Sayfanın üstünde bir uyarı görünür; kayıtları inceleyip silebilirsiniz, ama değiştiremez ya da yenisini ekleyemezsiniz.

## Kaydet çubuğu ve kaydedilmemiş değişiklikler

Ayar sayfaları bölümlere ayrılmıştır ve her bölüm kendi başına kaydedilir:

1. Bir alanı değiştirdiğinizde bölümün altındaki çubukta **Kaydedilmemiş değişiklikler** yazısı belirir ve çubuk ekranın altına yapışır; böylece uzun sayfalarda da görünür kalır.
2. Değişikliği uygulamak için **Kaydet**'e basın.
3. Değişikliği geri almak için **Vazgeç**'e basın; alanlar kayıtlı değerlerine döner.

Kaydetmediğiniz bir değişiklik varken panel içinde başka bir sayfaya geçmek isterseniz **Kaydetmeden çıkılsın mı?** penceresi açılır. **Çık** derseniz değişiklikler kaybolur; sayfada kalıp kaydetmek için pencereyi kapatın. Tarayıcı sekmesini kapatmaya ya da sayfayı yenilemeye çalıştığınızda da tarayıcınız sizi uyarır.

> **İpucu:** Rolünüz bir ayarı yalnızca görüntüleyebiliyorsa alanlar salt okunur gösterilir ve kaydet çubuğu çıkmaz.
