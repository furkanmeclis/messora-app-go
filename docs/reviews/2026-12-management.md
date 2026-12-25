# Review of the management areas, December 2026

**The reviewers were simulated.** They were AI agents playing a role, not real customers. Each had only a role, tasks and the start address, and worked in a real browser on a throw-away installation with invented data. They saw neither the code, nor the docs, nor each other's findings. Scores show where to look; they are not customer research.

- **Scope:** settings, billing and plans, Market, AI settings, departments, tickets and targets, support, partner panel, status page, platform admin.
- **Round 1:** 11 reviewers. **Round 2:** fresh reviewers repeated the tasks that went badly, on the repaired version. What they still met was fixed as well.
- Every finding was checked against the product before it was fixed or dropped.

## Main findings and fixes

"Met by" counts reviewers.

| Finding | Met by | Severity | Fix |
|---|---|---|---|
| Confirmation questions never appeared, so the action behind them did nothing (for example archiving a department) | 2 | blocks | The question opens again; covered by a browser test |
| Typed text was lost: lost connection, expired sign-in, leaving the page, a second tab | 3 | blocks | Text is kept and sent again; leaving asks first, also by the back button and the search; an older tab no longer overwrites newer changes |
| A page without permission sent people to the home page without a word | 2 | slows | A page says what is missing and who can help |
| Finishing the department setup took open conversations from their people | 3 | blocks | Everyone keeps theirs; without a rule it goes to a department of that person |
| A number outside its limits was silently saved as another one | 1 | blocks | It is marked and not saved; the old value returns |
| Extending a trial in the console ended it | 1 | blocks | A trial stays a trial and ends later; every billing action explains itself and asks first |
| "Change plan" led to a request form although plans can be bought | 1 | blocks | It opens the plans; the request stays as a second choice |
| No visible way to cancel, no word on what happens then | 2 | slows | Explained on the billing page; found by searching "cancel" |
| AI shown as active while switched off or unreachable | 2 | slows | "Not answering now", with the reason |
| Targets did not say who is told, or what counts | 2 | slows | Said next to the targets |
| Tickets could not be found by customer or phone number | 2 | slows | Name and number, however the number is written |
| Archiving a department claimed it was final | 1 | annoys | Says what moves where and that it can be restored |
| Audit log: whose invitation, how many people exported | 2 | slows | Both recorded; common field names translated |
| E-mails called the proforma an invoice | 3 | annoys | Named correctly in all billing e-mails |
| Keyboard: no way past the menu, trapped in the editor, lost after dialogs | 2 | slows | Skip link, a way out of the editor, focus returns after dialogs |
| Search put "Ask the assistant" before the page that was typed | 1 | slows | Pages and records first |
| Status page: bars without words, unmeasured days shown as fine | 3 | annoys | Words for every bar; only measured days count |
| Many texts unclear, technical or not translated | most | annoys | Rewritten in all six languages |

## Before and after

Scores from 1 to 10. Different people judged each round, so small differences mean little.

| Area | Before | After |
|---|---|---|
| Understanding the plan | 5 | 7 |
| Invoice details | 3 | 8 |
| AI credits | 4 | 8 |
| Market | 5 | 8 |
| Cancelling | 5 | 5 |
| Invoices | 4 | 5 |
| Team and roles | 4 | 7 |
| Own two-step sign-in | 5 | 7 |
| Sessions and password | 6 | 8 |
| Audit log | 3 | 5 |
| Quiet hours | 6 | 9 |
| Customer data | 4 | 4 |
| Targets | 4 | 6 |
| Hand-over | 8 | 5 |
| Removing a team | 1 | 6 |
| Manager's overview | 2 | 3 |
| Admin: tickets | 7 | 9 |
| Admin: plan and trial changes | 4 | 4 |
| Admin: accounts | 4 | 7 |
| Admin: system health | 5 | 6 |
| Keyboard: forms and errors | 5 | 8 |
| Keyboard: support | 3 | 8 |
| Keyboard: dialogs | 8 | 7 |
| Keyboard: Market | 7 | 6 |
| Two tabs | 2 | 5 |
| Lost connection | 2 | 8 |
| Half-filled forms, back button | 4 | 4 |
| Expired sign-in | 4 | 8 |
| Permissions | 6 | 8 |
| Input checks | 5 | 5 |

The "after" scores were given before the last fixes: the trial extension, the department setup, the plan button, the back button, company settings in two tabs, numbers outside their limits and the keyboard's place after dialogs were repaired afterwards and proven by tests, not by new scores. Where a score stayed low, the reason is a missing feature in the owner's list (cancel button, export of one person, manager's overview). Hand-over fell because of the transfer panel in the inbox, which belongs to another area.

## Dropped findings

- "Biller (E2E)" role, $1 = 1 TL, UTC times, missing AI key and alert recipients: test data and an unconfigured test installation.
- A disabled person sees "wrong e-mail or password": kept, so that accounts cannot be guessed.

## For other areas

- **Inbox:** "Sorumlu yok" opens the AI mode beside "Atanmamış"; the transfer panel squeezes the conversation at 1366 px; history names a wrong reason.
- **Contacts:** 0555… is refused as a phone number, "name@x" is accepted as an e-mail address; a typed search applies only after Enter, so an export can hold everyone; no number of people before exporting.
- **Home:** "12 saat süredir" should be "12 saattir"; the count of waiting work differs from the list.
- **Automations:** columns cut off on the phone.

## Karar listesi (ürün sahibi için)

Koda alınmadı; fiyat, kapsam ya da yeni özellik kararı gerektiriyor.

**Önerim: ilk müşterilerden önce**

1. **"Aboneliği iptal et" düğmesi.** Bitiş tarihini ve ek süreyi göstersin. Şimdi yalnızca açıklama var.
2. **Cihazını kaybeden kişi için iki adımlı doğrulamayı sıfırlama.** Destek ekibi kimliği doğruladıktan sonra, kayıt altına alınarak yapılsın.
3. **İki adımlı doğrulama açıldığında, kapatıldığında ya da kurtarma kodu kullanıldığında e-posta.**
4. **Geciken işler görünümü.** Taleplerde ve gelen kutusunda "gecikti" işareti ve filtresi, kişi başına açık iş.
5. **Tek kişinin verilerini dışa aktarma** (mesajlar, notlar, izin geçmişi). KVKK başvuruları için.
6. **Yönetim konsolunda eksik kurulum uyarısı.** Varsayılan AI anahtarı, uyarı alıcısı ve yedek denetimi eksikken "Her şey çalışıyor" denmesin.
7. **İş ortağına düşük kredi ve başarısız gönderim uyarısı.**

**Önerim: sonra**

8. Yalnızca görüntüleyen ve muhasebeci rolleri; özel roller.
9. Kayıtlı kartla sonraki satın alımı tek adımda ödeme; kart kaydetme kutusunun boş gelmesi.
10. Numara başına tek AI anahtarı (açık, kapalı, ulaşılamıyor); firma için aylık AI harcama sınırı.
11. AI adlarının birleştirilmesi: "AI ajanları", "AI profilleri", "Messora AI", "Yapay zekâ".
12. Denetim kaydında tarih filtresi ve dışa aktarma; saklama süresinin yazılması.
13. API anahtarı için IP kısıtı, başarısız istek kaydı ve webhook gövdelerinin görünmesi.
14. Konuşmaların kelimeye göre yönlendirilmesi; çıkış yapanın işlerinin havuza dönmesi; mesai dışı mesajı.
15. Muhasebeye uygun kullanım dökümü ve toplam harcama; ekip performans raporu.
16. İş ortağı müşterisini arşivleme; iş ortakları için Türkçe rehber.
17. Durum sayfasında "mesaj gönderimi" için ayrı satır; hataların bir kişiye atanması.
18. Türkiye dışındaki firmalarda KDV ifadesi.
