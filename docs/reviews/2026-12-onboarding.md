# Onboarding review, December 2026

From the website's "try free" button to a working first day.

**The testers were simulated.** Ten AI agents played invented people, each with
a goal and a browser, without access to code, documentation or each other's
findings. They used a throw-away test stack with a simulated Meta. The scores
show where the flow hurts and whether a change helped; they are not customer
research and say little about real willingness to pay.

## Result

Four fresh testers repeated the hardest roles on the fixed flow. Score and
steps until the first answered customer:

| Tester | Score | Signed in | WhatsApp connected | First message |
|---|---|---|---|---|
| Estate agent | 5 → **7** | 77 → 65 | 113 → 85 | 136 → 101 |
| German shop owner | 5 → **7** | 60 → 63 | 101 → 80 | 141 → 111 |
| Hairdresser | 4 → **5** | 32 → 51 | 83 → 72 | 102 → 95 |
| Keyboard and screen reader | 6 → **6** | 106 → 80 | 214 → 164 | 284 → 248 |

The average of these four rose from **5.0** to **6.3**. From signing in to a
connected number it is now 17–21 steps instead of 36–51 (keyboard: 84 instead
of 108).

- The hairdresser and the German owner lost 10 or more steps at sign-up to the
  rate limit, which other testers on the same machine had used up. Its hidden
  message was a real fault and is fixed.
- Nobody would pay yet. Two of four name the same reason: their number has to
  leave the WhatsApp app.
- What round two found was fixed after it (second table below) and checked by
  tests and by hand, **not by another tester round**.

## Before: ten testers

Steps are screen actions until that point.

| Tester | Device | Account | Signed in | WhatsApp connected | First message | Score | Would pay |
|---|---|---|---|---|---|---|---|
| Hairdresser | phone | 23 | 32 | 83 | 102 | 4 | no |
| Online shop owner in a hurry | desktop, dark | 20 | 30 | 59 | 126 (campaign) | 5 | no |
| Clinic secretary | desktop | 45 | 56 | 98 | 135 | 6 | not yet |
| IT manager comparing products | desktop, dark | 46 | 57 | 95 | 127 | 6 | not yet |
| Estate agent, number in the WhatsApp app | phone | 63 | 77 | 113 | 136 | 5 | not now |
| Invited colleague | phone, dark | 11 | – | – | 19 | 6 | – |
| German shop owner | desktop | 48 | 60 | 101 | 141 | 5 | no |
| English support lead, team of ten | desktop, dark | 40 | 49 | 91 | 126 | 6 | not yet |
| Keyboard and screen reader user | desktop | 78 | 106 | 214 | 284 | 6 | not yet |
| Person who makes mistakes | phone, dark | 60 | 129 | 184 | 209 | 6 | not yet |

Average score: **5.5**.

## Findings and fixes

"Met by" counts the ten testers. Every finding was checked in the browser or in
the code. B = blocks, S = slows, A = annoys.

| Finding | Met by | | Fix |
|---|---|---|---|
| Nobody says beforehand that a number must leave the WhatsApp app | 8 | B | A warning above the connect button, on the website and in the help: WhatsApp also erases the chats and their backup, export them first or use a second number |
| First screen after sign-in is empty; no idea what to do next | 9 | S | The first sign-in opens the setup; the home page shows five first steps that tick themselves |
| WhatsApp step speaks of "WABA ID" and tokens, though neither is needed | 8 | S | One sentence on what will happen; fees, permissions and own PIN folded away |
| Connected, but the page looks unfinished and the PIN is small grey text | 9 | S | A result with the number, the PIN first, the payment method next; the connect form is gone |
| Setup asks for things already known (company, language, date) or unclear (two-factor) | 8 | S | Seven steps became three: number, sector, team. Date format and time zone follow the country |
| Sector step of 1,400–1,600 px with three buttons | 8 | S | Two to three ticked templates and one button |
| Ticked templates were never created | 2 | S | Created as drafts when the step is saved |
| E-mail not filled in after verification; "Welcome back" for new people | 9 | A | Address known, focus on the password, right greeting |
| Contact import refuses 05xx numbers, ignores the consent column, gives no reason per row | 5 | B | National numbers by the company's country, consent column, clear reasons |
| No way to write to a contact from their page | 2 | B | "Write message" with an approved template |
| Failed sign-up loses password, tick or the whole form; rate limit message hidden | 3 | S | Everything stays, the message stands where the person looks |
| Roles are not explained when inviting | 5 | S | One sentence under the role, in the panel and in the e-mail |
| A German company gets English e-mails, notices and suggestions | 1 | S | All customer e-mails and notices in six languages |
| Plan page says "not included" for features the plan includes | 4 | S | The page says what the plan really does |
| Tax shown as "KDV" to a German company | 1 | A | Tax wording by country |
| Trial: no end date in the panel, nothing on what happens then | 2 | S | Date on the home page; one sentence on the plan page and a website answer |
| Setup banner pushes the reply field off a phone screen | 3 | S | Shown only while no number is connected and the setup is unfinished |
| Reset link said one hour, worked for 30 minutes | 1 | A | Says 30 minutes |
| Sign-in form shown to people who are signed in | 1 | A | Goes on to the panel |
| Keyboard: focus lost after each step, no skip link, no navigation landmark | 1 | S | All three added |
| Month-first dates for British companies; "1 messages" | 2 | A | Formats by country; plural forms |

Round two found more, fixed afterwards:

| Finding | Fix |
|---|---|
| A refused sign-up shows its message off screen on a phone | The message scrolls into view |
| Customers of a German company cannot opt out with "STOPP" or "Abmelden", and get an English answer | Opt-out words and answers in the company's language (de, fr, it, es) |
| The first template stays a draft that the inbox cannot use | The setup sends the ticked templates to Meta's review; refused ones stay as drafts |
| Filling in a template for one customer asks for "contact fields" and speaks of "everyone" | Typing comes first, with a text for one person |
| "No templates yet" stands below a draft; "sync in channel settings" leads nowhere | Drafts stand alone; the hint links to the templates page |
| Five "variable" fields come before the notes on a contact's page | Folded until one is filled |
| The trial's end leaves the home page after the first message | Stays for the whole trial; the waiting customer's name opens the chat |
| Menu does not name the current page to a screen reader; field hints are not tied to their fields | Both added |

Found on the way and fixed too: an empty page when an owner made two-factor
mandatory for their own role; a "done" tick on setup steps that were only
skipped; seven filters above an empty contact list; no way on from an empty
template list; the storage figures on the website.

### Not real, dropped

- "The website's prices differ from the panel's": a screenshot in the middle of
  the count-up animation. The animation is gone all the same.
- "The website's top is dark although the browser is light": the site has one design.
- "The chat bubble on the website is a chat": it is a drawing. Hidden on phones.
- The name "E2E İşletme", the English Meta window: parts of the test stack.

## For other areas (not changed here)

**Inbox**

- High: when the connection drops while sending, the whole page turns into an
  error and the typed text is gone.
- The unread count is missing from the names of the inbox and notification links.
- "Sorumlu yok" and "Atanmamış" mean the same; the assign list shows only "Me";
  an agent cannot take or close a conversation and is not told why.
- An "Abone" badge appears without consent; "Bu kişi için AI" appears with AI off.
- On a phone: template bubble too wide, the "Ctrl+Enter" hint.
- A keyboard user hears neither who wrote a message nor that one arrived or was
  sent: the reason the tester's score stayed at 6.

- Template names look like code (`randevu_hatirlatma`) in the list and the picker.

**Contacts, notifications, Market**

- Seven contact filters at once. An import's "city" column is not kept unless a
  custom field is chosen by hand.
- Most page changes in the panel put no focus on the new page.
- The notification settings are long for an agent; single-letter shortcuts surprise.
- Sharing conversations out automatically hides behind "Departments" in the Market.
- Failure notices of campaigns and automations carry Meta's raw English reason.
- The provider application form sends only Turkish or English, though the API
  now stores six languages.

## İşletme sahibinin kararları

Bunlar ürün, fiyat ya da hukuk kararıdır; değiştirilmedi.

| Konu | Öneri |
|---|---|
| Telefondaki WhatsApp uygulamasıyla birlikte kullanım (coexistence) kapalı. İlk turda on testçinin sekizi, ikinci turda dördün ikisi numarasını kaybetmekten çekindi. | Açılması için Meta tarafındaki hazırlığı öne alın; en büyük engel bu. |
| Sitede Pro seçilse de deneme, Büyüme sınırlarıyla (5 kullanıcı) açılıyor. | Deneme, tıklanan planın sınırlarıyla açılsın. |
| Koşullar ve gizlilik metinlerinde şirket bilgileri yer tutucu olarak duruyor. | İlk müşteriden önce yönetim panelinde Ayarlar → Faturalama'dan doldurun. |
| Koşullar §4.2, deneme bittikten 30 gün sonra verilerin silineceğini söylüyor; otomatik silme yok. | Ya otomatik silmeyi ekleyin ya da metni "talep üzerine" olarak değiştirin. |
| "Veriler AB'de kalır" deniyor, alt işleyenler arasında ABD şirketleri var. | "AB'de barındırılır" ifadesi daha güvenli; hukukçunuza onaylatın. |
| Metin, 30 gün boyunca dışa aktarma sözü veriyor; dışa aktarma ise onay istiyor. | Sahip kendi verisini onaysız aktarabilsin. |
| Kayıtta aydınlatma metni "kabul ediliyor". | Aydınlatma onaya bağlanmaz; "okudum" ifadesini hukukçunuza sorun. |
| Kişi sayfasından ilk mesajı yalnızca sahip ve yönetici yazabiliyor; müdür kampanya gönderebildiği hâlde tek mesaj başlatamıyor. | Müdür rolüne de bu yetkiyi verin. |
| İzni kayıtlı olmayan kişilere pazarlama mesajı varsayılan olarak "uyarıyla gönderiliyor". | AB ülkelerindeki şirketlerde varsayılanı "gönderme" yapın. |
| Almanya'daki şirkete fiyat yalnızca dolar ve havale ile sunuluyor. | Avro fiyat ve kart/SEPA ödemesi ekleyin; ters vergi yükümlülüğünü (reverse charge) bir cümleyle açıklayın. |
| Site, tarayıcısı Almanca ya da İngilizce olan kişiye önce Türkçe açılıyor. | İlk ziyarette tarayıcı diline yönlendirin (SEO etkisini kontrol ederek). |
| Almanya için künye (Impressum) sayfası yok. | Almanca satıştan önce ekleyin. |
| Yardım makalesi kartla ödemeyi anlatıyor; PayTR kapalıysa bu yanlış. | PayTR'nin durumunu netleştirin, gerekirse makaleyi değiştirin. |
| Fatura bilgilerinde posta kodu alanı yok. | Yurt dışı faturalar için ekleyin (API ve veritabanı değişikliği). |
| Vergisi % 0 olan proformada da "KDV" yazıyor. | Yurt dışı müşteride satırı gizleyin. |
| Almanca, Fransızca, İtalyanca ve İspanyolca e-postaları anadili konuşan biri okumadı. | Yayından önce en azından faturalama ve hesap silme e-postalarını okutun. |
