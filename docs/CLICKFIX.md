# ClickFix ↔ Messora bağlantı sözleşmesi v1 (31.12.2026)

İki taraf da yalnız bu belgeye göre yazar. Bir ad veya alan tek taraflı değiştirilmez: iki taraf önce anlaşır, sonra Furkan'a bildirilir.

- **[VAR]**: Messora'nın `main` dalında bugün bulunan uç, alan veya kod (belgeden ve koddan okundu, denenmedi).
- **[YENİ]**: bu iş için yazılacak. Adlar öneridir.

JSON, UTC RFC 3339 saatler, E.164 telefonlar, UUID kimlikler. Bilinmeyen alanlar yok sayılır.

## 1. Kavramlar ve kurallar

- **Bağlantı**: bir Messora çalışma alanı ile bir ClickFix organizasyonu arasındaki tek ilişki. Kimliği `connection_id`.
- Bir ClickFix organizasyonunun birden fazla bağlantısı olabilir (farklı çalışma alanları).
- Bir çalışma alanının birden fazla bağlantısı olabilir (farklı ClickFix organizasyonları, farklı numaralar).
- Aynı çalışma alanı + aynı organizasyon için tek etkin bağlantı vardır. Yeniden bağlanmak eskisinin yerine geçer; eskisi ancak yenisi etkinleşince iptal olur.
- Bir numara aynı anda en fazla **bir** etkin bağlantıya açıktır. Bu, veritabanında tekil kısıtla korunur.
- Bağlantı yalnız kendisine açılan numaraların konuşmalarını, mesajlarını ve kişilerini görür. Sunucu bunu her uçta ve her olayda uygular.
- Konuşma ortaktır. Konuşma durumunun, atamanın Messora'daki hâlinin ve teslim durumunun tek doğru kaynağı Messora'dır.
- Numara ve mesaj sınırları Messora paketindedir.

## 2. Bağlama (OAuth code + PKCE) [YENİ]

MCP için kullanılan `/oauth/*` uçlarından ayrıdır; onlar değişmez.

| Uç | Adres |
|---|---|
| Onay sayfası | `GET https://app.messora.tech/connect/clickfix` |
| Code değişimi | `POST https://app.messora.tech/api/v1/connect/token` |
| İptal | `POST https://app.messora.tech/api/v1/connect/revoke` |

**İstemci kaydı.** İki sabit, gizli anahtarlı istemci vardır; dönüş adresi tam eşleşir:

| `client_id` | Dönüş adresi |
|---|---|
| `clickfix` | `https://getclickfix.com/api/v1/channels/messora/oauth/callback` |
| `clickfix-dev` | `http://localhost:3000/api/v1/channels/messora/oauth/callback` |

Her istemcinin ayrı gizli anahtarı vardır. Anahtar iki tarafın sunucu ortamında durur; depoya, tarayıcıya, dosyaya veya mesaja yazılmaz. `clickfix-dev` canlı Messora'da yalnız platform yöneticisinin adını verdiği deneme çalışma alanlarında çalışır, başka alanda reddedilir.

**Akış**

1. ClickFix kendi sözleşmesini kabul ettirir, sonra tarayıcıyı yollar:
   `?response_type=code&client_id=clickfix&redirect_uri=…&state=…&code_challenge=…&code_challenge_method=S256&organization_id=…&organization_name=…`
   `state` rastgele, tek kullanımlık ve ClickFix oturumuna bağlıdır.
2. `client_id` veya `redirect_uri` tanınmıyorsa hata sayfası gösterilir, yönlendirme yapılmaz.
3. Messora oturum açtırır ve çalışma alanını seçtirir. Kişinin o alanda `extensions.manage` izni olmalıdır.
4. ClickFix eklentisi kurulu değilse kurulum sayfası açılır. İstek 30 dakika saklanır, kurulumdan sonra kaldığı yerden sürer.
5. Onay ekranı: organizasyon adı, açılacak numaralar, her numaranın otomatik cevap sahibi, verilen izinler. `organization_name` ClickFix'in bildirdiği addır; ekranda öyle yazılır. En az bir numara seçilir. Onay CSRF korumalı POST'tur, sayfa çerçeve içinde açılmaz.
6. Onay: `redirect_uri?code=…&state=…&iss=https://app.messora.tech`. Ret: `error=access_denied&state=…`.
   Code rastgele, özeti saklanan, 5 dakika geçerli, tek kullanımlıktır; istemciye, dönüş adresine, challenge'a ve organizasyona bağlıdır. İkinci kullanım, ilkinin verdiği anahtarı iptal eder.
7. ClickFix sunucusu: `POST /connect/token`
   `{grant_type:"authorization_code", code, redirect_uri, client_id, client_secret, code_verifier}`

```json
{
  "connection_id": "…",
  "api_key": "msk_…",
  "api_base": "https://…/api/v1",
  "workspace": {"id": "…", "name": "…"},
  "organization_id": "…",
  "scopes": ["…"],
  "settings_version": 1
}
```

8. ClickFix anahtarı şifreli saklar, webhook'unu kaydeder (§5), `GET /connection` ile ayarları okur, `webhook.test` ister. Test imzası doğrulanınca `POST /connection/activate` çağırır; bağlantı bundan sonra `active` olur. 30 dakikada etkinleşmeyen bağlantı silinir.

`organization_id` ClickFix'in `organizations.uuid` değeridir (UUID); iç sayı kimliği gönderilmez.

Anahtar süresizdir ve bağlantıyla birlikte iptal olur. Yenileme jetonu yoktur. Anahtar yenileme: yeniden bağlanma.

**İptal.** ClickFix'ten: `POST /connect/revoke` `{connection_id}`, bağlantının anahtarıyla. Messora'dan: eklenti sayfası veya kaldırma. İkisinde de anahtar hemen ölür. Messora'dan koparıldıysa `connection.revoked` olayı gönderilir; webhook kaydı olay teslim edilince, en geç 24 saat sonra silinir. ClickFix ayrıca `401` alınca kanalı "bağlantı koptu" yapar. ClickFix'te organizasyon silinirse ClickFix her bağlantısı için `/connect/revoke` çağırır; Messora'da ayrı iş gerekmez.

## 3. Kapsamlar

`conversations.read_all`, `conversations.reply`, `conversations.assign`, `contacts.read`, `templates.read`, `messages.send`, `webhooks.manage` **[VAR]**.

`campaigns.start` hiçbir zaman verilmez. `conversations.assign` yalnız kapatma ve açma için gerekir. Kapsam artarsa kullanıcıdan yeniden onay istenir.

## 4. ClickFix → Messora: API (`{api_base}`)

`Authorization: Bearer <api_key>`. Sınır: anahtar başına dakikada 300 istek; aşılırsa `429` + `Retry-After` **[VAR]**. Yük için yeterliliği ölçülmedi.

| Çağrı | Ne yapar | |
|---|---|---|
| `GET /connection` | bağlantı, numaralar, ayarlar (aşağıda) | YENİ |
| `POST /connection/activate` | bağlantıyı etkinleştirir | YENİ |
| `GET /conversations`, `/{id}` | konuşma; `window_open`, `window_expires_at`, `contact.opted_out` içerir | VAR |
| `GET /conversations/{id}/messages` | geçmiş, `cursor` ile sayfalı | VAR |
| `POST /conversations/{id}/messages` | cevap gönderir; `sender` ve `if_last_message_id` eklenir | VAR + YENİ |
| `POST /messages` | konuşması olmayan kişiye onaylı şablon; `sender` eklenir | VAR + YENİ |
| `GET /conversations/{id}/media/{mediaId}` | dosya; inmediyse `409 MEDIA_NOT_STORED` | VAR |
| `POST /media` | gönderilecek dosyayı yükler | VAR |
| `POST /conversations/{id}/close`, `/reopen` | kapatır, açar | VAR |
| `PUT /conversations/{id}/automatic-replies` | `{paused: bool}` | YENİ |
| `GET /templates` | şablonlar; `phone_number_id` süzgeci eklenir. Bağlantı anahtarı yalnız açık numaraların WhatsApp hesaplarındaki şablonları görür | VAR + YENİ |
| `GET /contacts/{id}` | kişi; `opted_out`, `consent` içerir | VAR |
| `/webhook-endpoints…` | §5 | VAR |

**`GET /connection`**

```json
{
  "connection_id": "…", "status": "active", "settings_version": 7,
  "numbers": [{
    "id": "…", "display_phone_number": "+90 …", "verified_name": "…",
    "ai_replies": "messora", "automations": "messora"
  }]
}
```

`ai_replies` ve `automations`: `messora` (varsayılan) | `clickfix` | `off`. Yalnız açık numaralar listelenir. `numbers[].id`, olaylardaki ve gönderimdeki `phone_number_id` ile aynı değerdir (Messora UUID'si, Meta'nın numara kimliği değil).

**Medya.** ClickFix gelen dosyayı kendi depolamasına kopyalar; tarayıcıya Messora adresi verilmez.

**Gönderim.** Bugünkü gövdeye iki alan eklenir:

```json
{
  "type": "text",
  "text": {"body": "Kargonuz yarın teslim edilecek."},
  "sender": {"kind": "agent", "id": "clickfix-kullanici-kimligi", "name": "Ali"},
  "if_last_message_id": "…"
}
```

- `sender.kind`: `agent` | `ai` | `automation`. Bağlantı anahtarında zorunludur. `id` en çok 100, `name` en çok 80 karakter. Ad Messora panelinde "ClickFix · Ali" diye görünür, müşteriye gitmez.
- `ai` yalnız `ai_replies: clickfix`, `automation` yalnız `automations: clickfix` olan numarada kabul edilir; değilse `409 AUTOMATIC_REPLIES_NOT_OWNED`.
- `ai` ve `automation`, konuşmada otomatik cevaplar durdurulmuşsa `409 AUTOMATIC_REPLIES_PAUSED` alır.
- `if_last_message_id` (isteğe bağlı): ClickFix'in gördüğü son mesaj. Ondan sonra başka biri müşteriye yazdıysa `409 CONVERSATION_ADVANCED` ve o mesajın kimliği, yazarı, saati döner. "Yine de gönder" isteği bu alan olmadan yollar. Müşterinin yeni mesajı bu hatayı doğurmaz.
- `Idempotency-Key` (8–200 karakter): aynı anahtar 24 saat boyunca ilk başarılı cevabı döner; reddedilen istek hatırlanmaz **[VAR]**. ClickFix her gönderimde kullanır.
- Cevap `202` ve Messora mesaj kimliğini taşır. `wamid` sonradan belli olur.
- Tepki göndermede `reaction.message_id` Messora mesaj kimliğidir; alıntıda `reply_to` WhatsApp kimliğidir (`wamid`) **[VAR]**.

## 5. Messora → ClickFix: webhook

Kayıt, imza, yeniden deneme ve günlük `docs/WEBHOOKS.md`'deki gibidir **[VAR]**. ClickFix bağlantı başına bir uç kaydeder: `https://api.getclickfix.com/v1/webhooks/channels/messora/{uuid}`. `uuid` ClickFix'in kendi bağlantı kaydıdır; Messora'nın `connection_id`'si değildir. Kimlik doğrulama adresle değil imzayla yapılır. Uç, bağlantıya aittir ve onunla silinir.

- İmza: `Messora-Signature: t=<unix>,v1=<hex>` = HMAC-SHA256(sır, `"<t>.<ham gövde>"`). 5 dakikadan eski istek reddedilir. Sır değişiminde iki `v1` olabilir, biri tutarsa kabul edilir.
- 10 saniye içinde `2xx`. İş sonra yapılır. `410` ucu kapatır.
- En az bir kez, **sırasız** gelir. Yaklaşık 24 saatte 10 deneme.
- Zarf: `{id, type, version, created_at, data}`. Olay `id` ile tekilleştirilir, mesaj `message_id` ile.
- Bağlantının ucu yalnız açık numaraların olaylarını alır **[YENİ]**.

| Olay | İçerik | |
|---|---|---|
| `message.received` | bugünkü alanlar + `media`, `window_expires_at`, `campaign` | VAR + YENİ |
| `message.sent` | aşağıda | YENİ |
| `message.status` | `sent`, `delivered`, `read`, `failed`, `unknown` | VAR |
| `message.media_stored` | `message_id`, `conversation_id`, `media` | YENİ |
| `conversation.closed`, `.reopened`, `.assigned` | `actor`; bağlantının kendi işlemi `actor.connection_id` taşır | VAR + YENİ |
| `conversation.automatic_replies_changed` | `conversation_id`, `paused`, `actor` | YENİ |
| `contact.opted_out`, `contact.opted_in`, `contact.updated` | yalnız açık numarada konuşması olan kişiler | VAR + YENİ |
| `contact.deleted` | `contact_id`; kişi kalıcı silinince (çöp kutusundayken değil) | YENİ |
| `connection.updated` | `GET /connection` gövdesi | YENİ |
| `connection.revoked` | `connection_id`, `reason`: `disconnected`, `uninstalled`, `replaced`, `plan` | YENİ |

**`message.sent`**: müşteriye giden her mesaj kuyruğa alınınca bir kez; ClickFix'in kendi gönderimi dahil, kampanyalar hariç (§7).

```json
{
  "message_id": "…", "conversation_id": "…", "phone_number_id": "…",
  "contact": {"id": "…", "phone": "+90…", "wa_user_id": "", "wa_username": "", "name": "…"},
  "message_type": "text", "text": "…",
  "media": {"id": "…", "mime_type": "…", "filename": "…", "size_bytes": 1, "status": "stored"},
  "template": null, "reply_to_wamid": null, "wamid": null,
  "author": {"system": "messora", "kind": "agent", "id": "…", "name": "Ayşe"},
  "occurred_at": "…"
}
```

`author.system`: `messora` | `clickfix` | `phone` (WhatsApp Business uygulaması). `author.kind`: `agent` | `ai` | `automation`. ClickFix bunu "Messora · Ayşe" diye gösterir. `template` şablon adını ve dilini taşır.

`message.sent` ile gönderim cevabı herhangi bir sırada gelebilir. ClickFix ikisini `message_id` ile birleştirir. `message.status` de `message.sent`'ten önce gelebilir; durum geri alınmaz.

**`media`**: `{id, mime_type, filename, size_bytes, status}`; `status`: `pending`, `stored`, `failed`. Dosya veya adres taşımaz.

**`connection.updated`**: `settings_version` artar. ClickFix yalnız elindekinden büyük sürümü uygular ve ayrıca bağlanınca, saatte bir ve `AUTOMATIC_REPLIES_NOT_OWNED` alınca `GET /connection` okur.

## 6. Otomatik cevap kuralları

1. Sahiplik numara başınadır ve yalnız Messora'da değiştirilir. Messora'nın ekranı önce tek soru sorar: "Otomatik cevapları kim versin?" Yapay zekâ ve otomasyonu ayırmak "Gelişmiş" altındadır.
2. Karşılama ve mesai dışı mesajları Messora'da otomasyondur; `automations` ayarına uyar.
3. Bir temsilci hangi taraftan yazarsa yazsın, o konuşmada iki tarafın yapay zekâsı ve otomasyonu durur (`paused: true`). Kampanyalar durmaz.
4. Yeniden açmak elle yapılır, iki taraftan da yapılabilir. Konuşma kapanıp müşteri yeniden yazınca kendiliğinden açılır.
5. Sahip değişince veya konuşma durdurulunca eski sahibin henüz gönderilmemiş otomatik cevabı iptal edilir.
6. Sahiplik ne olursa olsun Messora'da kalır: "DUR" gibi ret kelimeleri ve izin kaydı, kampanyalar, şablon düğmelerine atanmış otomasyonlar.
7. ClickFix, `opted_out: true` olan kişiye otomatik mesaj göndermez. Değer `contact.opted_out` / `contact.opted_in` olaylarıyla güncellenir.
8. Sahiplik `off` veya `clickfix` iken de iki taraftaki temsilciler yazabilir.
9. ClickFix bağlantısına açık numaralarda yapay zekâ bilmediğini ekibe sormaz ("Ekibe sor", docs/AI.md); konuşma her zamanki gibi devredilir.

## 7. Kampanyalar

Karar: ClickFix kampanya mesajını görür, konuşma müşteri cevap verince açılır.

Kampanya mesajları için `message.sent` ve `message.status` **gönderilmez**. Müşteri cevap verince `message.received` şunu taşır:
`"campaign": {"id": "…", "name": "…", "message_id": "…", "sent_at": "…", "text": "…"}`

Sebep: varsayılan teslim bütçesi çalışma alanı başına dakikada 1200'dür **[VAR]**. 17.000 kişilik kampanyada mesaj başına yaklaşık dört olay bu bütçeyi bir saat kadar doldurur ve müşteri mesajlarını geciktirir.

## 8. Hata kodları

Biçim: `{"error": {"code", "message", …}, "meta"}` **[VAR]**. ClickFix koda göre davranır, metne göre değil.

| Durum | Kod | ClickFix'te |
|---|---|---|
| 401 | – | "Bağlantı koptu, yeniden bağlayın"; tekrar denenmez |
| 403 | `FEATURE_NOT_IN_PLAN` (VAR) | "Messora paketiniz API'yi içermiyor" |
| 404 | – | konuşma yok veya numara artık açık değil; ayarlar yeniden okunur |
| 409 | `AUTOMATIC_REPLIES_NOT_OWNED` (YENİ) | otomatik cevap düşürülür, ayarlar okunur |
| 409 | `AUTOMATIC_REPLIES_PAUSED` (YENİ) | otomatik cevap düşürülür |
| 409 | `CONVERSATION_ADVANCED` (YENİ) | "Ayşe az önce yanıtladı. Yine de gönderilsin mi?" |
| 409 | `channel_disconnected` (VAR) | "WhatsApp hesabı Messora'da bağlı değil" |
| 409 | `MEDIA_NOT_STORED` (VAR) | `message.media_stored` beklenir |
| 422 | `OUTSIDE_SERVICE_WINDOW` (VAR) | serbest metin kapanır, onaylı şablon önerilir |
| 422 | `CONTACT_OPTED_OUT` (VAR) | "Kişi mesaj almak istemiyor" |
| 422 | `SENDER_REQUIRED` (YENİ) | ClickFix hatasıdır, kayda geçer |
| 429 | `RATE_LIMITED` (VAR) | `Retry-After` kadar beklenir |
| 5xx, ağ | – | aynı `Idempotency-Key` ile artan aralıkla tekrar |

Bağlama hataları: `access_denied`, `invalid_grant` (code geçersiz veya süresi dolmuş), `invalid_client`, `number_in_use` (numara başka bağlantıda; onay ekranında gösterilir, hangi organizasyonda olduğu yazılmaz).

## 9. Güvenlik ve veri

- Anahtar, webhook sırrı ve istemci sırrı iki tarafta da şifreli saklanır, günlüğe yazılmaz.
- Webhook gövdesi müşteri verisidir. Hata günlüklerine metin ve telefon yazılmaz.
- Bağlantı kopunca ClickFix'teki mesajlar ClickFix'in standart saklama süresine göre tutulur (Furkan'ın kararı). İki tarafın sözleşme ve aydınlatma metinleri bunu söylemelidir.
- Messora'da kişi kalıcı silinince `contact.deleted` gönderilir. ClickFix kişinin adını, telefonunu, `wa_user_id` ve `wa_username` bilgisini siler; o kişinin mesaj metinlerini ve dosyalarını da siler. Anonim konuşma kaydı standart süre boyunca kalabilir.

## 10. İlk sürümde yok

Paneller arası "yazıyor", müşteriye "yazıyor" ve okundu, temsilci eşleştirme, geçmişin toplu aktarımı, ClickFix'ten kampanya başlatma, konuşmayı bir kişiye kilitleme.

## 11. Ortak kabul denemeleri

1. Eklenti kurulu değilken bağlama; kurulumdan sonra kaldığı yerden sürmesi.
2. İki numaradan yalnız biri açıkken diğerinin konuşma, mesaj, medya, kişi ve olaylarının görünmemesi.
3. Aynı numaranın ikinci organizasyona açılamaması; eşzamanlı iki denemede de.
4. Olayın iki kez, ters sırada ve API cevabından önce gelmesi; tek mesaj görünmesi.
5. İki taraftan temsilci yazınca iki yapay zekânın da susması; sahip değişirken çift cevap olmaması.
6. Kopunca anahtarın `401` alması, olay ulaşmasa da kanalın "koptu" görünmesi.
7. Kapatma ve açmanın döngüye girmemesi.
8. Aynı organizasyon iki çalışma alanına bağlıyken olay, konuşma ve gönderimlerin doğru bağlantıya düşmesi; aynı telefon iki alanda da varken.
9. `clickfix-dev` istemcisinin deneme alanı dışında reddedilmesi.

## 12. Deneme düzeni

ClickFix'in ve Messora'nın ayrı bir staging ortamı yoktur. Webhook adresi herkese açık `https` olmalıdır; canlı Messora `localhost`'a olay göndermez **[VAR]**. Bu yüzden:

1. Geliştirme: iki taraf da karşı tarafın sahtesiyle test yazar. ClickFix'in yerel arka ucu, yerelde `APP_ENV=development` ile çalışan Messora'ya bağlanabilir; orada `http` kabul edilir **[VAR]**.
2. Uçtan uca: canlı Messora'da ayrı bir deneme çalışma alanı ve Furkan'ın vereceği ayrı bir numara. `clickfix-dev` için ClickFix'in yerel webhook'una herkese açık bir `https` adresi gerekir.

## 13. Açık kalanlar

- Deneme çalışma alanı ve numarası, Furkan. MCF-M3 ve MCF-M4 bitince gerekir; o zamana kadar sahteyle test edilir.
- ClickFix yatay logosu, ClickFix MCF-5.


## Ek: ikonlar ve ad

- Kaynak: ClickFix'in marka dosyaları (`clickfix-tile-green.svg` açık zemin, `clickfix-circle-ink.svg` koyu zemin, `clickfix-mark-ink.svg` tek renk). Geometri ve renk değiştirilmez.
- Yatay logosu henüz yoktur: işaretin yanına "ClickFix" adı kendi yazı tipimizle yazılır.
- Dosyalar: `apps/web/public/partners/` (panel), `apps/website/src/assets/partners/` (site), `extensions/clickfix/assets/icon.svg` (Market). 16 pikselde açık ve koyu zeminde denendi.
- Messora'nın işareti: `apps/web/src/components/messora-logo.tsx`.
- Bağlantının ücretsiz olduğu yazılan her yerde Messora paketinin ücretli olduğu da yazılır.
