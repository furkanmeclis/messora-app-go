# Meta App Review

What to submit to Meta's App Review for Messora as a **Tech Provider**
(Embedded Signup): the permissions, the use-case text for each (Turkish and
English, paste as is), and which screencast shows it. Background and the
App Dashboard set-up are in [TECH_PROVIDER.md](TECH_PROVIDER.md) §2.

## Screencasts

Two recordings of the same flow, one per language:

| File | Panel language | Captions |
|---|---|---|
| `meta-review-tr.mp4` | Turkish | Turkish |
| `meta-review-en.mp4` | English | English |

1280×720, H.264 MP4. Each part has a caption bar naming the permission it
shows. The flow: sign-up and e-mail verification → setup wizard → Settings
→ WhatsApp connection → **Connect with Meta** (Embedded Signup) → the
connected account and its number → a message template created, submitted
and approved → the template sent from the inbox → status updates (sent,
delivered, read) → the customer's reply and the team's answer → disconnect.

**They are not committed.** Generate them with

```
make meta-review-videos     # scripts/content.sh meta-review.spec.ts
```

It builds a throw-away stack (`docker-compose.e2e.yml`, Compose project
`messora-e2e-p14`, port 8590), runs `frontend/e2e-content/meta-review.spec.ts`
and removes the stack and its images again (`KEEP_STACK=1` keeps them).
Output: `META_REVIEW_OUT` (default `frontend/e2e-content/out/meta-review/`,
ignored by git): the MP4s and `meta-review-<lang>.json` with the
start and end second of every part. ffmpeg must be installed (`FFMPEG=` names
another binary); `META_REVIEW_LANG=tr|en` records one language only.

**About the recording.** Facebook is not reachable from the throw-away stack:
Meta's JavaScript SDK and its Embedded Signup window are replaced by a
stand-in that returns what Meta returns (the `WA_EMBEDDED_SIGNUP` message and
an authorisation code), and the Graph API is Messora's fake Meta
(`messora fake-meta`). Everything on Messora's side runs for real: the code
exchange, `subscribed_apps`, the number registration, the template
submission, `/messages`, and the webhooks, which are signed with the app
secret exactly as Meta signs them. The popup therefore closes on its own in
the video. If the reviewer asks to see Meta's own window, record the same
steps on staging against the real app (§ "Live recording" below).

## Timestamps

Seconds from the start of each video (from `meta-review-<lang>.json` of the
run that produced the submitted files; regenerate the table when you
re-record).

| Part | `meta-review-tr.mp4` | `meta-review-en.mp4` |
|---|---|---|
| Introduction | 0:00–0:04 | 0:00–0:05 |
| Sign-up and setup wizard | 0:04–0:29 | 0:05–0:29 |
| Embedded Signup (business_management) | 0:29–1:10 | 0:29–1:10 |
| Account and number (whatsapp_business_management) | 1:10–1:16 | 1:10–1:16 |
| Templates (whatsapp_business_management) | 1:16–1:34 | 1:16–1:34 |
| Sending a template (whatsapp_business_messaging) | 1:34–1:45 | 1:34–1:45 |
| Status webhooks (whatsapp_business_messaging) | 1:45–1:54 | 1:45–1:54 |
| Incoming message and reply (whatsapp_business_messaging) | 1:54–2:08 | 1:54–2:09 |
| Disconnect (business_management, whatsapp_business_management) | 2:08–2:18 | 2:09–2:19 |
| End | 2:18–2:22 | 2:19–2:23 |

Lengths of that run: `meta-review-tr.mp4` 2:30 (4.5 MB), `meta-review-en.mp4` 2:33 (4.3 MB).

## Permissions and use-case text

### whatsapp_business_management

**Shows:** the *Connect with Meta*, *Account and number*, *Templates* and
*Disconnect* parts.

> **TR —** Messora, işletmelerin WhatsApp Business Platform'u kullandığı bir ekip gelen kutusu, kampanya ve otomasyon panelidir. Teknoloji Sağlayıcısı olarak, işletme Embedded Signup ile kendi WhatsApp Business hesabını (WABA) bağladıktan sonra bu izni yalnızca o işletmenin paylaştığı WABA üzerinde kullanırız: hesabın telefon numaralarını, görünen adını, kalite puanını ve mesajlaşma sınırını okuyup panelde gösteririz; numarayı Cloud API'ye kaydederiz; uygulamamızı WABA'nın webhook'larına abone ederiz (subscribed_apps); işletmenin panelde hazırladığı mesaj şablonlarını Meta'ya onaya gönderir, listeler ve siler, onay durumunu webhook'la güncelleriz. İşletme bağlantıyı panelden kestiğinde aboneliği kaldırır ve erişimi bırakırız. Videoda: hesabın bağlanması, numaranın listelenmesi, şablonun oluşturulup gönderilmesi ve onaylanması, bağlantının kesilmesi.

> **EN —** Messora is a team inbox, campaign and automation panel for businesses on the WhatsApp Business Platform. As a Tech Provider, after a business connects its own WhatsApp Business Account (WABA) with Embedded Signup, we use this permission only on the WABA that business shared: we read the account's phone numbers, display name, quality rating and messaging limit and show them in the panel; we register the number with the Cloud API; we subscribe our app to the WABA's webhooks (subscribed_apps); we submit the message templates the business writes in our panel to Meta for review, list and delete them, and update their review status from the webhook. When the business disconnects in the panel we remove the subscription and stop using the access. In the video: connecting the account, the number listed, a template created, submitted and approved, and disconnecting.

### whatsapp_business_messaging

**Shows:** the *Sending*, *Status webhooks* and *Incoming message and reply*
parts.

> **TR —** Bu izinle işletmenin kendi numarasından, işletmenin ekibinin panelde başlattığı mesajları göndeririz: 24 saatlik pencere dışında onaylı şablonlar (bildirim ve izinli pazarlama), müşteri yazdıktan sonra serbest metin ve medya yanıtları. Müşterilerden gelen mesajları ve gönderilen mesajların gönderildi / teslim edildi / okundu durumlarını webhook'la alır, ekibin ortak gelen kutusunda gösteririz. Mesajlar yalnızca işletmenin kendi müşterileriyle olan yazışmasında kullanılır; başka bir amaçla işlenmez veya paylaşılmaz. Videoda: gelen kutusundan onaylı şablon gönderimi, durum güncellemeleri, müşterinin yanıtı ve ekibin cevabı.

> **EN —** With this permission we send messages from the business's own number that the business's team starts in our panel: approved templates outside the 24-hour window (notifications and opted-in marketing), and free-form text and media replies after the customer writes. We receive the customers' messages and the sent / delivered / read statuses of outgoing messages by webhook and show them in the team's shared inbox. Messages are used only for the business's conversations with its own customers; they are not processed for any other purpose or shared. In the video: an approved template sent from the inbox, the status updates, the customer's reply and the team's answer.

### business_management

**Shows:** the *Embedded Signup* and *Disconnect* parts.

> **TR —** Embedded Signup sırasında işletme Meta'nın penceresinde işletme portföyünü ve WhatsApp Business hesabını seçer. Bu izni yalnızca işletmenin bu pencerede bizimle paylaştığı varlıkları okumak için kullanırız: seçilen işletme portföyünü ve ona bağlı WABA'yı tanımak, onboarding'i doğru işletmeye bağlamak. Başka işletme varlıklarına erişmeyiz, reklam veya sayfa verisi okumayız. Videoda: "Meta ile bağlan" düğmesi, Embedded Signup'ın tamamlanması ve bağlantının kesilmesi.

> **EN —** During Embedded Signup the business picks its business portfolio and WhatsApp Business Account in Meta's window. We use this permission only to read the assets the business shared with us in that window: to identify the selected business portfolio and the WABA that belongs to it, and to tie the onboarding to the right business. We do not access other business assets and do not read ad or Page data. In the video: the "Connect with Meta" button, Embedded Signup completing, and disconnecting.

### Embedded Signup / Tech Provider

Not a permission of its own, but the review asks how onboarding works.

> **TR —** İşletmeler Messora panelinde Ayarlar → WhatsApp bağlantısı → "Meta ile bağlan" düğmesine basar; Meta'nın Embedded Signup penceresi (v4) açılır, işletme Facebook ile giriş yapar, işletme portföyünü ve WhatsApp Business hesabını seçer ya da oluşturur, numarasını doğrular. Pencere kapanınca Messora dönen kodu sunucuda işletme token'ına çevirir, WABA'yı uygulamamızın webhook'larına abone eder ve numarayı Cloud API'ye kaydeder. İşletmenin App ID, token veya Meta uygulaması oluşturması gerekmez. Bağlantı her an panelden ya da Meta İşletme Ayarları → Entegrasyonlar'dan kaldırılabilir.

> **EN —** Businesses press Settings → WhatsApp connection → "Connect with Meta" in the Messora panel; Meta's Embedded Signup window (v4) opens, the business logs in with Facebook, picks or creates its business portfolio and WhatsApp Business Account and verifies its number. When the window closes, Messora exchanges the returned code for a business token on the server, subscribes the WABA to our app's webhooks and registers the number with the Cloud API. The business never needs an App ID, a token or a Meta app of its own. The connection can be removed at any time in the panel or in Meta Business Settings → Integrations.

## Notes for the reviewer (paste into "Notes")

> Test account: `<e-mail>` / `<password>` on `https://app.messora.tech` (or the staging address). After signing in, open Settings → WhatsApp connection and press "Connect with Meta". The recordings show the whole flow; captions name the permission used in each part.

Fill in a test account on the environment the reviewer uses (staging with
Tech Provider on, TECH_PROVIDER.md §2): a workspace on a plan with the
inbox, templates and campaigns, with Two-factor authentication **off** for
that user so the reviewer can sign in.

## What the owner does

1. Run `make meta-review-videos` (or use the files from the last run).
2. In the App Dashboard → **App Review → Permissions and Features**, request
   advanced access for `whatsapp_business_management`,
   `whatsapp_business_messaging` and `business_management`.
3. For each, paste the use-case text above (English; the Turkish one where
   the form allows a second language or for the Turkish reviewer notes),
   upload `meta-review-en.mp4` (and `meta-review-tr.mp4` if a second file is
   allowed), and give the timestamps of that permission's parts.
4. Fill in the reviewer notes with a working test account.

## Live recording

If Meta asks for its real Embedded Signup window: on staging with Tech
Provider on and the real app, record the same steps by hand (or point
`E2E_BASE_URL` at staging and drop the fake SDK routes in
`meta-review.spec.ts`), with a test WhatsApp number of Messora's business.
