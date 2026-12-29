---
title: "API anahtarları ve webhook'lar"
seoTitle: "API anahtarları ve webhook'lar | Messora"
description: "Messora API anahtarı oluşturma, yetki kapsamları ve istek sınırları; imzalı webhook uç noktası ekleme, olaylar, test gönderimi ve yeniden denemeler."
category: "developers"
order: 1
updated: 2026-12-29
howto:
  name: "Messora'da API anahtarı ve webhook uç noktası oluşturma"
  steps:
    - "Ayarlar menüsünde Bağlantılar grubundan API anahtarları sayfasını açın."
    - "Anahtar oluştur'a tıklayın, bir ad ve gerekirse geçerlilik süresi girin, yalnızca gereken yetki kapsamlarını seçin."
    - "Gösterilen anahtarı hemen kopyalayıp güvenli bir yerde saklayın; bir daha gösterilmez."
    - "Webhook'lar sayfasında Uç nokta ekle'ye tıklayın ve olayları alacak HTTPS adresini girin."
    - "Göndermek istediğiniz olayları seçin, özeti kontrol edip uç noktayı ekleyin."
    - "İmzalama anahtarını kopyalayın ve alıcınızda Messora-Signature başlığını bu anahtarla doğrulayın."
    - "Test olayı gönder ile alıcınızın yanıtını kontrol edin."
faq:
  - q: "API anahtarımı kaybettim, tekrar görebilir miyim?"
    a: "Hayır. Anahtar güvenliğiniz için yalnızca oluşturulduğu anda gösterilir. Eski anahtarı iptal edip yenisini oluşturun."
  - q: "Webhook alıcım bir süre kapalı kalırsa olaylar kaybolur mu?"
    a: "Hayır, hemen kaybolmaz. Başarısız gönderimler yaklaşık 24 saat boyunca 10 kez denenir; kaçırdıklarınızı gönderim kaydından yeniden gönderebilirsiniz. Olaylar ve gönderim kaydı 30 gün saklanır."
  - q: "API erişimi hangi planlarda var?"
    a: "API anahtarları Büyüme ve üstü planlarda kullanılabilir. Webhook'lar her planda vardır; ekleyebileceğiniz uç nokta sayısı planınıza bağlıdır."
---

Messora'yı mağazanıza, CRM'inize ya da kendi yazılımınıza iki yoldan bağlarsınız: **API anahtarlarıyla** sisteminiz Messora'ya istek gönderir, **webhook'larla** Messora bir olay olduğunda sisteminize haber verir. Bu yazı ikisini de adım adım anlatır.

## API anahtarları

API anahtarlarını **Ayarlar** → **Bağlantılar** → **API anahtarları** sayfasında yönetirsiniz. Sayfayı API anahtarı yönetme yetkisi olan roller (varsayılan olarak **Sahip** ve **Yönetici**) açabilir. API erişimi Büyüme ve üstü planlarda vardır. Önce **Market**'ten **Public API** eklentisini kurun; sayfa Ayarlar'da eklenti kurulunca görünür.

{{shot:api-keys|API anahtarları sayfası: çalışma alanının API adresi ve anahtar listesi.}}

### API adresiniz

Sayfanın üstündeki **API adresiniz** kartı, çalışma alanınızın kendi API taban adresini gösterir. İsteklerinizi bu adrese gönderin. Bir anahtar yalnızca kendi çalışma alanını açar; başka bir firmanın adresinde `401` yanıtı alır. **Taban adresi kopyala** ile adresi alabilirsiniz.

### Anahtar oluşturma

1. **Anahtar oluştur**'a tıklayın.
2. **Ad** alanına anahtarın nerede kullanılacağını yazın (örneğin "CRM senkronizasyonu").
3. İsterseniz **Geçerlilik süresi (gün)** girin; süresiz bir anahtar için boş bırakın.
4. **Yetki kapsamları** listesinden yalnızca entegrasyonun ihtiyaç duyduklarını seçin. Listede sizin rolünüzün sahip olduğu yetkiler bulunur; kendinizde olmayan bir yetkiyi bir anahtara veremezsiniz.
5. Anahtar gösterildiğinde **Anahtarı kopyala** ile hemen kopyalayın.

> **Önemli:** Anahtar güvenliğiniz için bir daha gösterilmez. Kaybederseniz eskisini iptal edip yenisini oluşturun.

İsteklerde anahtarı `Authorization: Bearer msk_live_…` başlığıyla gönderin. Yetki kapsamları, [Roller ve yetkiler](/help/roles-and-permissions) yazısındaki yetki anahtarlarıyla aynıdır; örneğin mesaj göndermek için `messages.send`, kişileri okumak için `contacts.read` gerekir.

### Anahtarı iptal etme

Listede bir anahtarın satırından **İptal et**'i seçin; birden çok anahtarı seçip birlikte de iptal edebilirsiniz. İptal edilen anahtarla yapılan istekler hemen reddedilir. Tabloda her anahtarın kapsamlarını, son kullanımını ve son geçerlilik tarihini görürsünüz.

### İstek sınırları

- Her anahtarın dakikalık bir istek bütçesi vardır (varsayılan olarak dakikada 300 istek). Bütçe aşılırsa API `429` yanıtı ve `Retry-After` başlığı döner; yanıtlardaki `RateLimit-*` başlıkları kalan hakkınızı gösterir.
- Planınıza bağlı olarak bütün anahtarların toplamı için aylık bir API çağrısı kotası da vardır. Bu ayki kullanımınızı **Plan ve kullanım** sayfasında görürsünüz.

### CRM'den kişi aktarma ve taslak kampanya bırakma

CRM'iniz kişileri aktarıp kampanyayı taslak olarak bırakabilir; kampanyayı yine sizin ekibinizden biri kontrol edip başlatır.

1. Anahtara `contacts.create`, `contacts.update`, `campaigns.create` ve `campaigns.read` yetkilerini verin, `campaigns.start` yetkisini **vermeyin**. Bu anahtar taslak bırakabilir ve izleyebilir; hiçbir kampanyayı başlatamaz, zamanlayamaz ya da devam ettiremez.
2. CRM kişileri `POST /contacts/batch` ile aktarır: bir istekte en çok 1.000 kişi, telefon numarasına göre eklenir ya da güncellenir ve isterse aynı istekte bir gruba eklenir. Her satırın sonucu ayrı döner. Pazarlama izinleri değişmez: yeni kişinin izni bilinmiyor olarak kalır, reddeden kişinin reddi korunur.
3. Grubu `POST /groups` ile oluşturur. Aynı adda bir grup varsa (büyük/küçük harf fark etmez) `409` ve `GROUP_EXISTS` döner.
4. Taslağı `POST /campaigns` ile bırakır ve isterse `suggested_start_at` ile bir saat önerir. Bu saat hiçbir şeyi kendiliğinden başlatmaz.
5. Kampanya başlatma yetkisi olanlara bildirim gider. Kampanya zamanlandığında, başladığında ve bittiğinde CRM'iniz webhook ile haber alır.

Biri kampanyayı zamanladıktan ya da başlattıktan sonra bu anahtar kampanyayı değiştiremez (`409`, `CAMPAIGN_APPROVED`). Taslağın panelde nasıl göründüğü için bkz. [Kampanyalar](/help/campaigns).

### API dokümanı

Bütün uç noktalar, istek ve yanıt örnekleri ve kod parçalarıyla etkileşimli API referansı [https://app.messora.tech/docs/api](https://app.messora.tech/docs/api) adresindedir. Panelde API anahtarları sayfasındaki **API dokümantasyonu** düğmesi ya da kenar çubuğunun altındaki **API dokümantasyonu** bağlantısı da aynı referansı açar; örneklerde çalışma alanınızın kendi adresi kullanılır.

## Webhook'lar

Webhook'ları **Ayarlar** → **Bağlantılar** → **Webhook'lar** sayfasında yönetirsiniz (webhook yönetme yetkisi gerekir). Önce **Market**'ten **Webhook'lar** eklentisini kurun; sayfa Ayarlar'da eklenti kurulunca görünür. Messora, seçtiğiniz her olay için adresinize imzalı bir HTTPS `POST` isteği gönderir.

{{shot:webhooks|Webhook'lar sayfası: uç nokta listesi, olaylar ve durum sütunları.}}

### Uç nokta ekleme

**Uç nokta ekle**'ye tıkladığınızda sağdan üç adımlı bir pencere açılır:

1. **Adres**: olayları alacak URL ve isteğe bağlı bir açıklama. Yalnızca `https://` adresleri kabul edilir; özel ağlardaki adreslere gönderim yapılmaz.
2. **Olaylar**: olaylar gruplar hâlinde listelenir. Arayabilir, bir grubu topluca seçebilir ve her olayın **Örnek veri**'sine bakabilirsiniz.
3. **Özet**: adresi ve seçilen olayları kontrol edip **Uç nokta ekle** ile kaydedin.

Kaydettiğinizde **İmzalama anahtarı** (`whsec_…`) bir kez gösterilir. Hemen kopyalayın.

| Grup | Olaylar |
|---|---|
| Mesajlar | `message.received` (müşteri mesaj gönderdi), `message.status` (gönderdiğiniz mesaj gönderildi, iletildi, okundu ya da başarısız oldu) |
| Konuşmalar | `conversation.assigned`, `conversation.closed`, `conversation.reopened` |
| Kampanyalar | `campaign.scheduled` (zamanlandı ya da zamanı değişti), `campaign.unscheduled` (zamanlama kaldırıldı), `campaign.started` (göndermeye başladı; kampanya başına bir kez), `campaign.completed`, `campaign.failed`, `campaign.cancelled` |
| Kişiler | `contact.created`, `contact.updated`, `contact.opted_out`, `contact.opted_in` |
| Şablonlar | `template.status` (Meta bir şablonu onayladı, reddetti, duraklattı ya da devre dışı bıraktı ya da şablon düzenlenip yeniden incelemeye girdi) |
| Diğer | `approval.requested`, `approval.decided` (şirket onayı bekleyen yeni şablon ya da şablon değişikliği) |

Bazı olaylar bir eklentiyle gelir; eklenti kuruluyken listede görünür:

| Eklenti | Olaylar |
|---|---|
| Departmanlar | `conversation.routed`, `conversation.transferred`, `conversation.routing_requested`, `department.created`, `department.updated`, `department.archived` |
| Talepler | `ticket.created`, `ticket.updated`, `ticket.status_changed` |
| SLA | `sla.warning`, `sla.breached` |

Her istek aynı zarfla gelir:

```json
{"id": "01a207bd-…", "type": "message.received", "version": 1,
 "created_at": "2026-11-23T09:30:05.123Z", "data": {…}}
```

Gönderim "en az bir kez" yapılır ve sıra garanti edilmez: aynı olay birden fazla gelebilir, yinelenenleri `id` ile ayıklayın.

> **Not:** Webhook gövdeleri müşteri verisi içerir (telefon numarası, ad ve `message.received` için mesaj metni). Bunları diğer müşteri verileriniz gibi koruyun. Gövdelerde hiçbir zaman gizli anahtar, token ya da medya dosyası bulunmaz.

### İmzayı doğrulama

Her istekte `Messora-Signature: t=<unix saniye>,v1=<hex>` başlığı bulunur. `v1`, uç noktanın imzalama anahtarıyla `"<t>.<ham gövde>"` metni üzerinden hesaplanan HMAC-SHA256 değeridir. Ham gövdeyle doğrulayın, karşılaştırmayı sabit zamanlı yapın ve saatinizden beş dakikadan fazla sapan zaman damgalarını reddedin. Birden fazla `v1` değeri gelirse herhangi biri eşleştiğinde isteği kabul edin.

Anahtarı **Anahtarı yenile** ile değiştirebilirsiniz. **Eski anahtar geçerli kalsın** seçeneğiyle (geçiş yok, 24 saat, 3 gün ya da 7 gün) geçiş süresince her gönderim iki anahtarla imzalanır; alıcınızı olay kaybetmeden güncellersiniz.

### Test gönderimi

Satırdaki **Test olayı gönder** ile yalnızca o uç noktaya (etkin değilse de) bir `webhook.test` olayı gidir. Pencere alıcınızın yanıtını bekler ve durum kodunu, gecikmeyi ve yanıt gövdesinin başını gösterir. Henüz yanıt yoksa gönderim kuyruktadır; birazdan gönderim kaydına bakın.

### Yanıtlar, yeniden denemeler ve gönderim kaydı

- 10 saniye içinde `2xx` ile yanıt verin; uzun işleri yanıttan sonra yapın.
- `408`, `429`, `5xx`, zaman aşımı ya da bağlantı hatasında gönderim yeniden denenir: bir olay yaklaşık 24 saat içinde toplam 10 kez denenir.
- Diğer `4xx` ve `3xx` yanıtları yeniden denenmez. `410 Gone` yanıtı uç noktayı hemen kapatır.
- Art arda 20 deneme başarısız olur ve bu durum en az 24 saat sürerse Messora uç noktayı kapatır, sahiplere ve yöneticilere e-posta gönderir. Durum sütunundaki **Yeniden etkinleştir** ile tekrar açabilirsiniz.

**Gönderimler** altındaki **Gönderim kaydı**, her gönderimin durumunu, deneme sayısını, yanıtını ve zamanını gösterir. Kaçırılan bir olayı **Yeniden gönder** ile tekrar iletebilirsiniz. Olaylar ve kayıt 30 gün saklanır.

## İlgili yazılar

- [MCP ve bağlı uygulamalar](/help/mcp-connected-apps): Claude, ChatGPT ve Cursor gibi yapay zekâ araçlarını bağlama.
- [Ayarlar turu](/help/settings-tour): diğer ayar sayfaları.
