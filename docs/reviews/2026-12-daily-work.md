# Everyday screens: review and repairs (December 2026)

**The reviewers were simulated.** Nine AI agents, each with only a role, a few tasks and the start address, used the panel in a real browser on a throw-away installation with invented data. They saw no code, documentation or each other's findings. This finds obstacles well; it does not replace watching real customers.

Scope: home of a company already in use, inbox, contacts, templates, campaigns and offers, automations, library, quick replies, search, notifications.

Reviewers of the first round (nine): support agent (desktop), support agent (phone), marketing, team leader, non-technical owner, data cleaner, keyboard and screen reader user, sceptical designer, and one who tried to break things. In the second round eight fresh ones (all roles but the designer) repeated the tasks on the repaired build. Three more checked what was still weak.

## Findings and what was done

"Met by" counts reviewers. Severity: **B** blocks, **S** slows, **A** annoys. Each finding was checked in the product or the code before it was repaired.

### Inbox and home

| Finding | Met by | | Repair |
|---|---|---|---|
| Agents can neither take, hand over nor close a chat, and nothing says so | 4 | B | Agents take, hand over and close what they see; a colleague's open chats stand next to the name |
| Nobody sees who waits longest; campaign messages bury customers | 5 | B | "Waiting for a reply" filter, longest first, with the time in each row; campaign messages no longer move a chat |
| A half-written reply is lost on switching chats | 4 | B | Kept as a draft, marked in the list |
| A quick reply with an unfilled `{{…}}` reaches the customer | 4 | B | Refused when saving and when sending |
| Saving or sending offline, or after the session ended, destroys the text | 1 | B | The form stays and the save waits for the connection or the new sign-in |
| Inbox crashes after quick clicking | 2 | B | Short waits and retries instead of an error page |
| *Second round:* an answer that failed to arrive still takes the customer off the waiting list | 1 | B | They stay on it until something reaches them |
| *Second round:* typing right after a click on "Note" triggers shortcuts; `/ödeme` inserts another ready answer | 1 | B | The box has the cursor; the exact shortcut comes first |
| *Second round:* on a phone, Back leaves search and notifications open; after a hand-over it leads to "not found" | 1 | S | Back closes them; the list takes the place of the chat given away |
| *Second round:* losing the line right after a send replaces the inbox by the browser's error page | 1 | B | The page waits for the connection; text typed meanwhile stays |
| *Second round:* every outgoing message says "You" | 2 | S | Colleague, automation, campaign and AI are named |
| *Second round:* the search opens a customer or the AI when a page was typed by name | 3 | S | The named page or action comes first |
| *Second round:* a pasted text over 4096 characters is cut silently | 1 | S | Says so |
| *Last check, caused by our own repair:* an empty search or "Mine" breaks the inbox | 1 | B | A normal empty text |
| *Last check:* the list says "You" for automatic answers and colleagues; "Open conversation" in the search opens only a list | 1 | S | Names the sender; opens the chat |
| Home counts "1 thing" while more is waiting, and leads nowhere | 5 | S | One row that opens exactly those chats |
| Template bubbles cut off; newest message out of view | 4 | S | Bubbles fit; one's own message is followed |
| Search misses closed chats, spaces in numbers and the last digits | 5 | S | All three are found; a hit opens at the message |
| Mentioning a colleague is guesswork | 3 | S | List after typing @ |
| On a phone, Back leaves the page instead of closing the panel or menu | 1 | S | Back closes the top layer |
| Screen reader: no sender or time per message, about 150 Tab stops | 1 | S | Named messages, one Tab stop with arrow keys, skip link, shortcuts |
| A page the role may not open jumps to the home without a word | 1 | S | Says so |

### Contacts

| Finding | Met by | | Repair |
|---|---|---|---|
| Bulk "subscribe" turns recorded refusals into permission | 1 | B | Refusals are left alone; the question gives the numbers and asks for a reason |
| `0532…` and `532…` refused or read as another country | 1 | B | Read as dialled in the workspace's country |
| No way to merge duplicate people or tags, or to correct a number | 2 | B | Merge contacts, merge tags, edit the number |
| Import: no check before the start, unusable error file, no way back | 2 | B | Check first, error file in the person's own columns, find an import's contacts again |
| Two people edit one record, the later save wipes the earlier one | 1 | B | Only changed fields are saved (also quick replies, campaign drafts, templates); an automation changed meanwhile is not overwritten |
| *Second round:* an import does not say whom it skips or overwrites | 1 | B | Lists the people met, different names first; skipped rows can be downloaded |
| *Second round:* the export's "unsubscribed" column misleads; codes and UTC times | 1 | B | Clear column names, values and dates in the reader's language, own fields and groups included |
| *Second round:* merging two people of the same name does not say which number goes | 1 | B | Shows both numbers and lets one choose |
| *Last check:* merging loses a recorded permission without a word | 1 | B | The window shows both permissions and the loss (rule itself: owner's list, 20) |
| *Last check:* a CSV from Turkish Excel is refused; "already saved" does not say what happens | 1 | S | Read correctly; "will be skipped" or "will be updated" |
| *Second round:* bulk marketing permission also set the service permission | 1 | S | Only what the window says |
| Search and segments tell İ from i and ş from s | 2 | S | Capitals and accents are ignored |
| Very long names push buttons and columns off the screen | 1 | B | They wrap or are shortened |

### Campaigns and offers

| Finding | Met by | | Repair |
|---|---|---|---|
| Two sets of numbers for one campaign | 3 | S | One definition everywhere, the home included |
| Unknown cost shown as "0 USD" | 3 | B | "Unknown" or "at least …" |
| Unclear who is written to without a permission | 2 | S | One wording at every step, with the number of people |
| *Second round, caused by our own first repair:* a new start time alone was not saved, without a word | 1 | B | Saved; a refusal closes the dialog and shows its reason |
| *Second round:* a campaign can be scheduled with a text a colleague changed unseen | 1 | B | Refused with the request to look again |
| *Second round:* "Save changes" on a planned campaign ignores a new time; leaving a new campaign loses it | 1 | B | The time is saved; an unfinished campaign is restored |
| *Second round:* a planned campaign's page shows zeros instead of what goes to whom | 1 | S | Message, number of people and cost |
| *Last check:* the date picker moves while one picks a time; the time is hard to find | 1 | S | It stays; "Change the time" and the time first in the last step |
| *Second round:* no way to pick who read but did not answer | 1 | S | Filter and button "Read, no reply" |
| *Second round:* remaining time ignores people Meta put off until tomorrow; two failure counts | 1 | S | They are told apart |
| Failures only as codes | 2 | S | Reasons with count and advice |
| No way back from "scheduled" but cancelling | 1 | S | "Back to draft" |
| Leaving a filled-in form asks nothing | 3 | S | Asks |

### Automations, templates, library, quick replies

| Finding | Met by | | Repair |
|---|---|---|---|
| Run history speaks in codes | 1 | S | Plain sentences |
| *Second round:* the history says "completed" though WhatsApp did not deliver the answer | 1 | B | Shows the message's real state |
| *Second round:* a rejected template can be sent again unchanged | 1 | S | Refused; variable rules are checked while typing |
| *Second round:* out-of-hours answer hard to build; 39 key presses to save | 2 | S | Ready-made automation; Ctrl+S |
| Leaving the editor loses changes | 2 | S | Asks |
| Raw Meta words and `{{1}}` in templates | 3 | S | Named in the reader's language |
| A side panel crushes the page behind it | 2 | S | It lies over the page |
| Quick replies cannot be deleted visibly | 1 | A | In the row's menu |
| Command palette asks the AI instead of opening the page | 1 | S | Pages first |

**Dropped after checking:** "notifications clear my filter" (intended: a notification must show its chat); "the chat about curtains is not found" (it did not exist); contacts sorted wrongly by date, dead search results and two contact counts (all caused by how the test data was made and restored).

## Before and after

Scores from 1 to 10 by reviewers of the same role; first round → second round. Most second-round findings were repaired afterwards, so the second number does not show those repairs.

| Role | Area: first → second |
|---|---|
| Support agent, desktop | Home 4→8, list 4→7, chat 5→7, ready answers 7→5, files 6→7, hand-over 1→6, closing 1→9, notes and tags 5→6, search 6→7, notifications 6→7 |
| Support agent, phone | Home 5→8, list 6→7, chat 5→7, ready answers 4→9, files 8→7, details 5→8, hand-over and closing 1→7, search 6→5, notifications 6→6, one thumb 4→5 |
| Marketing | Finished results 5→8→7, follow-ups 8→4→9, new campaign 6→8→7, scheduling 6→3→5, running 6→5→7, offers 9→8→7 (three reviewers) |
| Team leader | Overview 5→7, chat 7→5, inbox 2→7, search 2→4, notes 4→6, notifications 5→6, team report 3→3 |
| Shop owner | Home 7→8, building automations 4→7, list 8→9, history 5→5, quick replies 8→8, inbox 7→6, library 6→8, search 7→4, templates 6→8 |
| Data cleaner | Import 4→7, list and search 6→5, contact page 5→6, tags 6→7, groups 7→9, segments 5→7, export 4→3, single permission 8→6, bulk permission 1→7, duplicates 1→4, deleting 7→8 |
| Keyboard, screen reader | Home 7→8, inbox 4→6, contact list 4→8, contact page 7→8, import 6→9, segments 5→8, results 5→7, new campaign 8→7, automations 7→5, search 7→7, notifications 8→8 |
| Breaker | Double click 8→9, two people 2→5, back and reload 4→6, offline 2→6, ended session 3→9, strange texts 5→7, permissions 5→9, wrong addresses 8→8, inbox 5→7, campaigns 6→6 |

Where a score fell, a new reviewer mostly met something the first had not tried. The low ones led to further repairs (export, search, duplicates, automation history, scheduling); the team report waits for a decision (below). Three fresh reviewers then checked those once more (second round → last check):

| Area | Score |
|---|---|
| Inbox | list 7→5 (it broke on an empty search, repaired since), chat 7→8, who wrote what 7, notes and hand-over 6→8, closing 9→9, search 4–7→8 |
| Contacts | import 7→8, export 3→5, duplicates 4→5, permission 6–7→8, segments 7→7, contact page 6→8, list and search 5→6 |
| Campaigns | planning 3–5→7, new campaign 7→7, results 7→8, follow-ups 4–9→9 |
| Automations and templates | building 7→9, history 5→8, templates 8→9 |
| Phone (campaigns) | 8 |

What they found was repaired and tested, but not scored again.

## Speed

Page loads in the test installation (431 contacts, one company; milliseconds until loaded, second visit):

| Home | Inbox | Contacts | Segments | Import | Campaigns | Automations | Templates | Library |
|---|---|---|---|---|---|---|---|---|
| 207 | 299 | 387 | 194 | 180 | 227 | 249 | 176 | 211 |

No screen was slow. The inbox search over 10,000 conversations became slower by ignoring accents (p95 278 ms on a busy machine, limit 200); the search word is now prepared once per query: 110 ms on a quiet one.

## For other areas

- Departments: an empty page without a next step for managers.
- "Offline" is shown beside people who are working.
- A ticket can only be assigned to oneself; the audit log shows raw identifiers.
- The sign-in page ignores the browser's language and is shown even to people who are signed in.
- Market cards cut their text; "Sessiz saatler" is easily read as opening hours.

## İşletme sahibinin kararına kalanlar

1. **Kampanyada "Bana test gönder".** Öneri: yapılsın; ilk sırada.
2. **Kampanyanın satışa etkisi** (tıklama, kupon kullanımı, ciro, kampanya karşılaştırması). Öneri: mağaza bağlantısı tamamlanınca. Ekran şimdilik satışın ölçülmediğini açıkça söylüyor.
3. **Pazarlama kampanyalarında "yalnızca izinli kişiler" varsayılan olsun mu?** Bugün izni bilinmeyen kişilere de gidiyor, sayı gösteriliyor. Öneri: evet.
4. **İçe aktarmada izin sütunu.** Öneri: izin tarihi ve kaynağı zorunlu olacaksa eklensin.
5. **Otomasyonu canlıya almadan deneme** ("Dene" düğmesi). Öneri: yapılsın.
6. **Çalışma saatleri takvimi.** Otomasyonlarda "mesai dışında" koşulu artık çalışıyor, ama saatler her otomasyonda ayrı giriliyor. Öneri: ayarlarda tek takvim; departmanlar ve otomasyonlar onu kullansın.
7. **Bir ekip arkadaşının bütün konuşmalarını toplu devretme** (izin, hastalık). Öneri: yapılsın.
8. **Kişi bazında ekip raporu** ve dışa aktarma. Öneri: önce yanıt süresi ve kapanan konuşma sayısı.
9. **Silinen kişileri geri alma** (30 günlük çöp kutusu). Öneri: KVKK silme talepleri ayrı tutularak yapılsın.
10. **Aynı konuşmaya bakan arkadaşı gösterme** ("Can yazıyor"). Öneri: yapılsın; canlı bağlantı zaten var.
11. **Telefonda alt menü çubuğu.** Öneri: mobil uygulama varken beklesin.
12. **Bilginize:** Temsilciler artık gördükleri konuşmaları üstlenebiliyor, devredebiliyor ve kapatabiliyor. İstemezseniz rolden `conversations.assign` yetkisi kaldırılabilir.
13. **Cevap yazan kişi konuşmayı otomatik üstlensin mi?** Bugün cevap verince konuşma "atanmamış" kalıyor; iki kişi aynı müşteriye yazabilir. Öneri: evet, sahipsiz konuşmalarda.
14. **"Teşekkürler" gibi mesajlar da yanıt bekliyor sayılıyor.** Öneri: konuşmaya "Yanıt gerekmiyor" düğmesi.
15. **Meta fiyat kartı boşken kampanya maliyeti bilinmiyor.** Öneri: yayından önce kart platform tarafında yüklensin.
16. **Otomatik cevap müşteriyi "Yanıt bekleyen" listesinden düşürsün mü?** Bugün düşürüyor; "Mesai dışındayız, döneceğiz" cevabından sonra konuşma sabah görünmüyor. Öneri: otomasyon cevabı düşürmesin, yapay zekâ cevabı düşürsün.
17. **İki kişi aynı alanı aynı anda değiştirirse** son kaydeden kazanıyor (kişi, hazır yanıt, kampanya adı). Kampanya artık başlatılırken uyarıyor. Öneri: diğerlerinde de uyarı, ihtiyaç görülürse.
18. **Kişi listesinde şehir ve diğer özel alanlara göre arama.** Bugün segmentle yapılıyor. Öneri: listeye alan filtresi.
19. **"Bu müşteri X dakikadır bekliyor" ve "kimse üstlenmedi" bildirimi.** Bugün departman hedefleri dışında yok. Öneri: yapılsın; ekip liderinin en çok istediği bildirim.
20. **Birleştirmede bilinmeyen izin, verilmiş izni siliyor.** İki kayıt birleşince daha kısıtlayıcı olan geçerli oluyor; “Bilinmiyor” da “İzin verdi”yi düşürüyor. Bu bilinçli yazılmış bir güvenlik kuralı olduğu için değiştirmedim; pencere artık izin kaybını önceden söylüyor. Öneri: yalnızca ret ağır bassın, kalan kaydın kendi izni korunsun.
21. **Dışa aktarmada sütun seçimi.** Dosyada 20 sütun var; muhasebeciye vermeden önce elle silmek gerekiyor. Öneri: yapılsın, “Değişken 1–5” yalnızca doluysa gelsin.
