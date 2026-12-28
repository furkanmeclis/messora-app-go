---
title: "Departmanlar: görüşmeleri doğru ekibe yönlendirin"
seoTitle: "WhatsApp departmanları: yönlendirme ve aktarım | Messora"
description: "Messora'da satış, destek ve muhasebe departmanları kurun: görüşmeleri numaraya, etikete ya da yapay zekâya göre yönlendirin, ekipler arasında aktarın."
category: "inbox"
order: 3
updated: 2026-12-28
howto:
  name: "Messora'da departmanlar nasıl kurulur"
  steps:
    - "Market'te Departmanlar paketini açın, istediğiniz parçaları seçip kurun."
    - "Departmanlar sayfasında Kurulumu aç'a tıklayın."
    - "Departmanlarınızı, üyelerini ve liderlerini ekleyin."
    - "Varsayılan departmanı ve yönlendirme yöntemlerini seçin."
    - "Bitir ve açık görüşmeleri yerleştir'e tıklayın."
faq:
  - q: "Departman üyeleri diğer departmanların görüşmelerini görür mü?"
    a: "Hayır. Üyeler kendi departmanlarının ve kendilerine atanan görüşmeleri görür. Bütün görüşmeleri okuma yetkisi olan roller hepsini görmeye devam eder."
  - q: "Hiçbir kural eşleşmezse görüşme nereye gider?"
    a: "Varsayılan departmana. Bu departmanı kurulumda seçer, sonra Departmanlar sayfasındaki Şirket ayarları bölümünden değiştirirsiniz."
  - q: "Departmanlar eklentisini kaldırırsam verilerim silinir mi?"
    a: "Hayır. Departmanlar, üyeler, kurallar, talepler ve notlar saklanır. Gelen kutusu eskisi gibi çalışır; yeniden kurduğunuzda her şey kaldığı yerden devam eder."
---

Departmanlar, ortak gelen kutusunu ekiplere böler: satış, destek, muhasebe gibi. Her görüşme en fazla bir departmanda olur, o departmanın üyeleri yanıtlar ve başka ekipler görmez. Departmanlar her planda ücretsizdir.

## Paketi kurma

**Market → Departmanlar** sayfasını açın. Paketin dört parçası vardır; **Departmanlar** temel parçadır, diğerlerini ihtiyacınıza göre seçersiniz:

| Parça | Ne ekler |
|---|---|
| **Departmanlar** | Departmanlar, üyeler, yönlendirme, aktarım ve kişi durumu |
| **Talepler** | Takip gerektiren işler için numaralı talepler. Bkz. [Talepler](/help/tickets) |
| **Notlar** | Departmana özel notlar ve `@kod` ile departmandan bahsetme |
| **SLA** | Yanıt ve çözüm hedefleri, süre dolmadan uyarılar |

Kurulum için eklenti yönetme yetkisi gerekir ([Market](/help/market)). Kurmak tek başına hiçbir şeyi değiştirmez: gelen kutusu, aşağıdaki sihirbaz bitene kadar eskisi gibi çalışır.

## Kurulum sihirbazı

**Departmanlar** sayfasında **Kurulumu aç**'a tıklayın:

1. **Yapay zekâ yanıtı**: yapay zekâ departmanlarda yanıt versin mi, yoksa yalnızca kişiler mi yanıtlasın?
2. **Departmanlar**: her departmana bir ad ve kısa bir kod verin. Açıklamayı boş bırakmayın; yapay zekâ ile yönlendirme departman seçerken bunu okur.
3. **Üyeler**: her departmanda kimlerin çalıştığını seçin. Her departmanın en az bir **Lider**'i olmalıdır. Bir kişi birden fazla departmanda olabilir.
4. **Varsayılan**: hiçbir kural eşleşmediğinde görüşmelerin gideceği departman.
5. **Yönlendirme**: yeni görüşmelerin departmanını nasıl bulacağı.
6. **Gözden geçir**: **Bitir ve açık görüşmeleri yerleştir** ile departmanları açın.

Açık görüşmeler numara ve etiket kurallarınıza göre, kalanlar varsayılan departmana yerleştirilir. Kapalı görüşmelere dokunulmaz.

## Yönlendirme nasıl çalışır?

Yeni bir görüşme açık yöntemlerden sırayla geçer. İlk eşleşme onu yerleştirir. Sırayı ve yöntemleri **Departmanlar** sayfasındaki **Yönlendirme** bölümünden değiştirirsiniz.

- **Yazılan numaraya göre**: her numaranız bir departmana gidebilir.
- **Kişinin etiketlerine göre**: listede eşleşen ilk etiket kazanır.
- **Yapay zekâ ile**: mesaj ve departman açıklamaları okunur. Güven, seçtiğiniz eşiğin altındaysa sıradaki yöntem karar verir.
- **Kendi sisteminizle**: servisiniz bir departman koduyla yanıt verir. Kurulumu [aşağıda](#kendi-sisteminizi-bağlama) anlatılıyor.

Bir kampanyaya gelen yanıtı da doğrudan bir departmana gönderebilirsiniz. Yönlendirme sürerken görüşmede **Yönlendiriliyor…** yazar.

## Kendi sisteminizi bağlama

Departmanı kendi servisiniz seçebilir. Örnek: Müşteri 10482 numaralı siparişi için yazar, servisiniz siparişi ERP'nizde bulup iade edildiğini görür ve görüşme İade departmanına gider.

**Departmanlar → Kendi sisteminiz** sayfası kurulumu sırayla anlatır: servisi yazın, adresini girin, anahtarı oluşturun, deneyin ve **Yönlendirme** bölümünde açın. O sayfadaki örnekler sizin departman kodlarınızla hazırlanır; Node.js, PHP, Python ve Go için hazır servisler vardır.

### İki yanıt yolu

- **Hemen**: Messora adresinize sorar ve yanıtı en fazla 5 saniye bekler. En kolay yol budur.
- **Sonra, API üzerinden**: Messora webhook'unuza `conversation.routing_requested` olayını gönderir, servisiniz yanıtı 10 ile 300 saniye içinde API'ye iletir. Webhooks ve Public API eklentileri gerekir.

### Messora ne gönderir?

Adresinize giden POST isteği:

```json
{
  "messages": [
    {
      "id": "01a20000-0000-7000-8000-000000000002",
      "text": "10482 numaralı siparişimi iade etmek istiyorum",
      "type": "text",
      "media_type": null
    }
  ],
  "conversation": {
    "id": "01a20000-0000-7000-8000-000000000001",
    "receiving_number": "+90 850 000 00 00",
    "reopened": false,
    "last_closed_at": null
  },
  "contact": {
    "id": "01a20000-0000-7000-8000-000000000003",
    "name": "Ayşe Örnek",
    "phone": "+905550000000",
    "tags": [
      "vip"
    ],
    "custom_fields": {
      "customer_no": "C-1042"
    },
    "language": "tr"
  },
  "previous_departments": [
    {
      "department": {
        "id": "01a20000-0000-7000-8000-000000000101",
        "code": "destek",
        "name": "Destek"
      },
      "from": "2026-11-02T10:00:00Z",
      "to": "2026-11-03T08:00:00Z"
    }
  ],
  "departments": [
    {
      "id": "01a20000-0000-7000-8000-000000000101",
      "code": "destek",
      "name": "Destek"
    },
    {
      "id": "01a20000-0000-7000-8000-000000000102",
      "code": "iade",
      "name": "İade"
    }
  ]
}
```

Telefon numarasını ve hangi kişi alanlarının gideceğini siz seçersiniz. Her istekte `Messora-Signature: t=<zaman>,v1=<imza>` başlığı bulunur. İmza; zaman, nokta ve ham gövdenin, anahtarınızla üretilen HMAC-SHA256 değeridir. Anahtarı yeniledikten sonra 24 saat boyunca başlıkta iki `v1` olur; biri tutuyorsa istek geçerlidir.

### Siz ne yanıt verirsiniz?

200 durum koduyla, en fazla 64 KB:

```json
{
  "department": "iade",
  "assignee": "ayse@example.com",
  "note": "Order 10482 was returned"
}
```

`department` etkin bir departmanın kodu ya da kimliğidir. `assignee` ve `note` isteğe bağlıdır. `assignee` o departmanın bir üyesi değilse dikkate alınmaz.

### Örnek servis (Node.js)

`route.mjs` olarak kaydedin, `MESSORA_SECRET` değişkenine anahtarınızı yazın ve `node route.mjs` ile başlatın. Sipariş aramasını kendi sorgunuzla değiştirin.

```js
// route.mjs (Node.js 18 or newer, no packages)
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const SECRET = process.env.MESSORA_SECRET;
if (!SECRET) throw new Error('Set MESSORA_SECRET');

// Example data. Look the order up in your own ERP or database instead.
const orders = { 10482: 'returned', 10517: 'shipped' };

function chooseDepartment(request) {
  const text = request.messages.map((message) => message.text).join(' ');
  const [number] = text.match(/[0-9]{5,}/) ?? [];
  return orders[number] === 'returned' ? 'iade' : 'destek';
}

// Messora-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
// After a secret is renewed there are two v1 values for a while: one must match.
function verify(secret, header, body) {
  const parts = (header ?? '').split(',').map((part) => part.trim().split('='));
  const t = parts.find(([key]) => key === 't')?.[1];
  const age = Math.abs(Date.now() / 1000 - Number(t));
  if (!(age <= 300)) return false; // older than 5 minutes: a replay
  const want = createHmac('sha256', secret).update(t + '.').update(body).digest();
  return parts.some(([key, value]) => {
    const got = Buffer.from(key === 'v1' ? (value ?? '') : '', 'hex');
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks); // verify the raw bytes, then parse them
  if (!verify(SECRET, req.headers['messora-signature'], body)) {
    res.writeHead(401).end();
    return;
  }
  const department = chooseDepartment(JSON.parse(body));
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ department }));
}).listen(process.env.PORT ?? 8080);
```

Yanıtı sonra gönderiyorsanız olaydaki görüşme kimliğini ve `conversations.route` yetkili API anahtarınızı kullanın:

```bash
curl -X POST 'https://acme.messora.tech/api/v1/conversations/01a20000-0000-7000-8000-000000000001/route' \
  -H 'Authorization: Bearer msk_live_…' \
  -H 'Content-Type: application/json' \
  --data-binary '{"department":"iade","assignee":"ayse@example.com","note":"Order 10482 was returned"}'
```

### Bir sorun çıkarsa

- Yanıt zamanında gelmezse, hata kodu dönerse, JSON geçersizse ya da departman bilinmiyorsa görüşme sıradaki yöntemle devam eder. Hiçbiri eşleşmezse varsayılan departmana gider.
- **Hemen** yolunda art arda 5 hatadan sonra yönlendirme servisinizi 5 dakika atlar ve departmanları yönetenlere bildirim gönderir. Bilinmeyen departman hata sayılmaz.
- **Sonra, API üzerinden** yolunda bilinmeyen departmana API 422 döner ve görüşme beklemeye devam eder; geç gelen yanıta 409 döner.
- Sayfadaki deneme ve **Son çağrılar** listesi neyin yanlış gittiğini gösterir.

## Görüşmeyi kim yanıtlar?

Departmanın **Atama** ayarı bunu belirler:

- **Ortak havuz**: üyeler görüşmeyi **Üstlen** ile kendileri alır.
- **Sırayla**: sıradaki müsait üyeye verilir.
- **En az meşgul olana**: açık görüşmesi en az olan müsait üyeye verilir.

**Üye başına açık görüşme** ile bir sınır koyabilirsiniz. Üst çubuktaki **Durumum** da önemlidir: **Meşgul** ya da **Molada** olan üyelere otomatik atama yapılmaz. Kimse müsait değilse görüşme havuzda bekler ve biri müsait olunca atanır.

## Başka departmana aktarma

Görüşmede **Aktar**'ı seçin, departmanı ve isterseniz kişiyi belirleyin, yeni ekibin okuyacağı kısa bir not yazın. Aktarımdan sonra eski tarafın ne göreceğini **Şirket ayarları → Aktarımdan sonra** belirler: hiçbir şey, aktaran kişiye salt okunur erişim ya da eski departmana salt okunur erişim.

## Şablonlar ve departmanlar

Departmanlar açıkken bir şablonu hangi departmanların kullanabileceğini siz seçersiniz. Yeni şablon oluştururken **Departmanlar** alanını doldurun ya da var olan bir şablonu açıp departmanlarını değiştirin. Departman seçilmemiş bir şablonu yalnızca sahip ve yöneticiler görür. Sahip ya da yönetici olmayan, şablon oluşturma yetkili üyelerin şablonları ve düzenlemeleri önce şirket içi onaya gider; onaylanmadan Meta'ya gönderilmez. Bkz. [Mesaj şablonları](/help/message-templates).

## Departmanı arşivleme

Kapanan bir ekibi silmek yerine **Departmanı arşivle**'yi kullanın: açık görüşmeleri ve talepleri seçtiğiniz departmana taşınır, geçmiş ve raporlar korunur. Yalnızca hiç görüşme ya da talep barındırmamış bir departman silinebilir. Varsayılan departmanı arşivlerken varsayılanlık, seçtiğiniz departmana geçer.

## İlgili yazılar

- [Ekip gelen kutusu](/help/team-inbox)
- [Talepler](/help/tickets)
- [Roller ve yetkiler](/help/roles-and-permissions)
