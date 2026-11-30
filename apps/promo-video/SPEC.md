# SPEC — Messora brand film ("One question, one line")

GOAL: a Turkish SME owner understands, muted or not, that every WhatsApp question their team gets lands in one shared place, gets an owner and an answer, and nothing sinks; they remember "the question that got lost, then didn't" and visit messora.tech.

OUTPUT: HyperFrames, 1920 × 1080, delivered at 60 fps (loops at 30 fps). One composition, language as the root variable `lang` (`tr` | `en`); two delivery renders:
`render --variables '{"lang":"tr"}'` and `render --variables '{"lang":"en"}'`.

TIME: 47.5 s (delivery at 60 fps = 2850 frames; built on a 30 fps grid). Music: 120 BPM, 15 frames per beat, a bar every 2 s. Entered at track 5.0 s so beats fall on whole and half film seconds and bars on odd seconds; the bass drop (track 16.00 s) lands on film 11.00 s, the wordmark. Hook/tension sit on the filtered intro; key actions are on beats: notification 1.00, push 1.50–2.05, carry cut 4.00, rows 5.0/5.5/6.0/6.5/7.0 then eighths 7.25/7.5, whip cut 9.50, wordmark 11.00, subtitle 11.50.

## LOOK

- **Ground:** Night `#0B1220`, solid; local radial lift `#141C2F` (Night raised) at 60% under the hero only. No full-frame linear gradients (banding).
- **Ink:** Fog `#F4F6FB` for titles; panel text in the panel's own dark tokens: foreground `oklch(0.965 0.004 277)`, muted `oklch(0.7 0.012 277)`, card `oklch(0.195 0.012 277)`, border `rgb(255 255 255 / 10%)`, primary `oklch(0.67 0.174 277)`. Chat: thread `#0B141A`, incoming `#202C33`, outgoing `#005C4B`, text `#E9EDEF` (from `inbox-client.tsx`).
- **The one light:** the line. Core stroke 2.5 px `#C9CEFF`; halo stroke 9 px Indigo bright `#5B6BF0` at 55% with 7 px blur; a second wash 28 px `#3B4CCA` at 18% with 18 px blur only where it touches UI. A comet head (dash) 220–420 px long, the trace it leaves behind falls to 22% within 0.4 s. Never more than one line on screen (two heads only while it splits around an object).
- **Accent ration:** Mint `#2DD4A7` only for the dot at the start and end and where the AI acts (suggestion card edge + one line flash). Coral `#FF7A59` never (no warning state in this story). Unread badges keep the panel's primary indigo.
- **Type:** display Plus Jakarta Sans 800, tracking −0.03 em; title lines 84–110 px (7.8–10% of height), quiet lines 40 px; wordmark text 210 px. UI: Inter 400/600, rebuilt pieces at 1.6–2× real size so no read text is under 28 px.
- **Depth:** depth of field by CSS blur on HTML layers: background planes 10–16 px blur and 45–60% brightness; focal plane sharp. Shadows on lifted UI: 0 30 px 80 px rgb(0 0 0 / 55%). No grain, vignette 0.
- **Medium:** real product UI (dark theme) and a real phone, lit by a line of light. UI is rebuilt from the panel's own labels (`apps/web/src/i18n/messages/{tr,en}`) and the seeded demo data (`apps/web/e2e-content/lib.ts`, `help-screenshots.spec.ts`); nothing invented.

## OBJECTS

- **Phone:** 560 × 1150 px body, radius 92 px, bezel `#05070D` with a 2 px rim `#2A3147`, dynamic-island pill 150 × 42; lock screen: night wallpaper (radial `#1A2350` → `#0B1220`), clock 190 px Inter 400 "16:54", date line 36 px ("29 Kasım Pazar" / "Sunday, 29 November").
- **Notification:** an iOS 17/18 lock-screen notification in iOS points (1 pt = 1.3435 px on the 528 px screen): 8 pt inset, 23 pt radius, 14 pt padding, the real WhatsApp Business app icon (App Store artwork) at 38 pt, sender as the semibold 15 pt title, "şimdi"/"now" 13 pt secondary at right, body 15 pt / 20 pt leading; height follows the body (2 lines tr, 1 line en). Inter stands in for SF Pro (Inter 700 for the clock). Lock screen: status icons, Dynamic Island, flashlight and camera buttons, home indicator.
- **Light-line geometry:** every trace is an SVG inside the element it traces, its path built from that element's own box (`PROMO.rr(w, h, r, inset)`), so it inherits every camera transform; phone trace on the centre of the 3 px rim, card trace on the card edge, list trace on the unread bars (x 112.5) and her row's bottom border. Filters use user-space regions so straight lines keep their glow.
- **Inbox list:** the panel's list pane (header "Gelen kutusu"/"Inbox" + count badge; chips "Açık Kapalı Tümü Okunmamış"/"Open Closed All Unread"; "Herkes Bana atananlar Atanmamış"/"Everyone Mine Unassigned"), rows 116 px tall, avatar initials circles, unread badge, unread rows carry the panel's indigo left border = where the line runs.
- **Thread, composer, AI suggestion card, template card, campaign progress, automation canvas** (stage 2) from the screenshots in `apps/website/src/assets/help/{tr,en}/`.
- **Mark:** the brand's own SVG geometry from `apps/web/src/components/messora-logo.tsx` (bubble path, two-arch m stroke, mint circle cx 47 cy 17 r 4); lockup PNG from the brand kit.

## DEMO DATA (per language, from the screenshot seed)

| | tr | en |
| --- | --- | --- |
| Company | Lale Kozmetik | Northwind Studio |
| Customer | Zeynep Kaya — "Merhaba, siparişim ne zaman kargoya verilir?" | Olivia Bennett — "Hi, when will my order be shipped?" |
| Others | Mehmet Arslan, Ayşe Çelik, Can Öztürk, Selin Aydın, Emre Şahin, Deniz Koç, Gizem Yıldız (+ their seeded texts) | Noah Hughes, Ava Mitchell, James Walker, Sophie Wright, Lucas Evans, Mia Roberts, Ethan Green |
| Agent / teammate | Elif Yılmaz / Burak Demir | Emma Clarke / Liam Turner |
| Reply | "Merhaba Zeynep Hanım, siparişiniz bugün kargoya verilecek. Takip numarasını birazdan iletiyoruz." | "Hi Olivia, your order ships today. We will send the tracking number shortly." |
| Note | "Müşteri hızlı teslimat istiyor, kargoya öncelik verildi." | "The customer asked for fast delivery; shipping prioritised." |
| Template | `siparis_kargoda` — "Siparişiniz yolda" | `order_shipped` — "Your order is on its way" |
| Campaign | "Kargo bilgilendirmesi", audience "Tüm kişiler" | "Shipping update", audience "All contacts" |
| Automation | "Yeni müşteri karşılama": Yeni kişi → Yanıtla → Etiket ekle | the EN preset install of the same flow |

Note: the brief named the template `kargo_bildirimi`; the real seed and screenshots use `siparis_kargoda` / `order_shipped`, so the film uses those. Row times in the pile (16:55–16:58) are illustrative; the counter shows conversations on screen, no business numbers.

## MOTION

- **Eases by role:** arrive `expo.out` (UI landing, 0.5–0.7 s); camera `power2.inOut` (0.5–0.7 s); exits / zoom-through `power3.in` (0.3–0.45 s); line travel `power1.inOut` for traces, `none` only for the comet loop around an object; per-letter `power4.out`.
- **Springs:** none on UI (no bounce on UI). Notification lands with `expo.out`, no overshoot.
- **Durations / staggers:** words 0.07 s apart (blur 6 → 0 px, 0.14 s); letters 0.05 s apart; rows insert 0.45 s each with intervals 21 → 6 frames accelerating; exits 40–50% of entrances.
- **Motion blur:** `data-motion-blur` off by default; fast carries use an explicit blur peak (8–14 px) on their own ease.
- **Holds:** a read line holds 0.5 s + 0.3 s/word; last line ≥ 2.0 s; a landed title is dead still.

## SHOTS (frames at 30 fps; same timing for both languages)

| # | Frames (s) | Hero move | Reads (tr / en) and its window | Sound | Hand-off |
| --- | --- | --- | --- | --- | --- |
| 1 Hook | 0–120 (0.00–4.00) | mint dot (on screen at frame 0) stretches into the line, which draws the phone outline both ways; lock screen wakes; notification lands at 1.25 s; camera pushes 1 → 1.5 onto it at 1.9–2.5 s; the line circles the card once | notification name + message, 1.25–4.0 s (2.75 s for 9 words) | two-note marimba at 1.03 s; soft whoosh on the push | card lifts off the phone, flies up-right with blur, cut at its fastest frame (4.45 s) |
| 2 Tension | 120–285 (4.00–9.50) | card arrives blurred from the left, lands as the top row of the inbox list (morph card → row); seven rows insert above, accelerating; her row sinks; badge counts 1 → 8 | "Herkes aynı anda yazıyor" / "Everyone writes at once" 5.6–7.6 s; "Zeynep'in sorusu aşağıda kaldı" / "Olivia's question sinks" 7.8–9.7 s | whoosh on the carry; a marimba note per arriving row (5 pitches, quieter as they speed up) | the line leaves her row and whips right across the frame (9.6–9.9) |
| 3 Reveal | 285–405 (9.50–13.50) — at 13.1–13.5 the horizon under the wordmark slides up and becomes the conversation pane's top edge (stage x 710–1910, y 90); the pane opens down from it | the line settles as a horizontal hairline; `messora` rises letter by letter from behind it; music lifts as the last letter lands (11.06); subtitle words blur in | "messora" 10.3–13.4; "Her konuşmanın bir sahibi olsun." / "Every conversation has an owner." 11.5–13.4 (5 words, 1.9 s) | bass drop at 11.00; whoosh on the whip | the line drops from the underline into the thread header's assignee field (zoom through) |
| 4 Proof | 405–735 (13.5–24.5) | inside a viewport to the right of the caption column (x 600–1920, left edge fading over 150 px) a camera frames the thread: wide (1.0×) → header 1.7× (assign) → composer 1.5× and a pan to "Not ekle" → AI card 1.12× → bubble 1.35×; the cursor keeps its size; the thread (panel dark theme) at rest, the light parked on the composer input; cursor: assignee "Atanmamış" → "Ben" (click 15.0, 16.0); "Not" tab, the seeded note typed, "Not ekle" (17.0, 18.5); "AI önerisi" card writes the reply, the line circles it in mint (19.0); "Kabul et" (20.5) → bubble sent, delivered tick; the customer's phone rises: WhatsApp notification from "Lale Kozmetik" with the reply (21.9); back to the thread, ticks turn blue (23.25); the bubble lifts out | captions "Ata", "Not bırak", "AI taslak yazar", "Gönder", "Okundu" / "Assign", "Leave a note", "AI drafts", "Send", "Read" in the left column | clicks on each click, soft marimba as the AI writes, sent/delivered/read ticks, one whoosh as the phone rises, marimba notification on the phone, whoosh on the hand-off | the reply bubble flies to the centre and becomes the template card |
| 5 Payoff | 735–1005 (24.5–33.5) | (v3: 6 chats in 3 × 2 at 1.4× the panel size, text 26–30 px) the template (`siparis_kargoda` · "Siparişiniz yolda", quick reply "Teşekkürler") centred, the line circles it; it flies into the first of 12 chats; campaign "Kargo bilgilendirmesi" · "Tüm kişiler", progress fill led by the light; sent → delivered → read ticks cascade; counters count the 12 chats on screen; punch-in on Zeynep's copy, read | "Aynı şablon, tüm müşterilere" / "One template, every customer" 25.05–32.4 | whoosh on the fly, four soft ticks across the cascade | the wall falls back and blurs |
| 6 Flow | 1005–1170 (33.5–39.0) | the cursor switches "Etkin" / "Active" on (34.5, tick); the canvas at 1.25×; the automation canvas "Yeni müşteri karşılama" / "Welcome new customers": Yeni kişi → Yanıtla → Etiket ekle; the light enters from the top, runs both edges of each node and down the connectors, exits at the bottom | "Tekrarlayan işi tuvale çizin" / "Draw the repetitive work on a canvas" (site copy) | music only | the canvas lifts and blurs out |
| 7 Claim | 1170–1275 (39.0–42.5) | per-word shadow → ink; the light returns from the right at the mark's dot height | "Bir konuşmanın bütün yolculuğu, aynı ekranda." / "A conversation’s whole journey, on one screen." 37.3–40.4 | music only | the line carries straight into the end card |
| 8 End card | 1275–1425 (42.5–47.5) | the line brakes into the mint dot; the "m" strokes draw and run into the dot (42.0); the bubble fills on the bar (42.1–42.5) at 2.6× scale; the mark shrinks left into the lockup and the wordmark rises letter by letter (no sideways clipping); messora.tech and "14 gün ücretsiz deneyin · Kart gerekmez" / "Try free for 14 days · No card needed" | URL + CTA 45.3–47.5 | marimba note as the dot is born; the music's outro | end |

Shares: hook 9.7%, tension 11.8%, reveal 8%, proof 24%, payoff 19.6%, flow 7.8%, claim 8.3%, end card 10.9%.

## BANNED

- dark void with small things floating: every shot's hero fills ≥ 40% of frame height/width;
- glow beyond the one line (no bloom on UI, no particles, no orbs, no lens flares); neon colours; purple/blue gradients; mesh gradients; glass cards (the phone notification's frost is the object's real material, nothing else is frosted);
- cream/serif/mono-label look; numbered "01/02" labels; pill chips as decoration (only the panel's own chips);
- everything fading + sliding up; every scene entering the same way; titles that drift after landing; breathing/pulsing loops on UI or titles; click rings; bounce on UI;
- three cards in a row, KPI grids, a title over a dimmed screenshot, invented dashboards or numbers;
- the logo docked in a corner or shown before the end card (the reveal uses the wordmark only; the mark lands once);
- tilted 3D product UI; a small window in the middle of an empty canvas;
- hype words (unlock, seamless, supercharge, effortless, in seconds…); "Introducing/Meet" as the first line;
- any brand icon redrawn by hand (the WhatsApp Business icon is the App Store artwork file);
- cinematic booms, risers and identical repeated effects; effects louder than the music's peaks.

## QA

- f0: phone silhouette + mint dot readable as a thumbnail (not black).
- 1.6 s: notification fully legible, name + message.
- 4.40 / 4.50: carry seam — card position, direction and blur match.
- 8.5 s: list full (8 rows), her row at the bottom, badge 8, tension line readable.
- 11.1 s: wordmark complete on the music lift.
- 12.9 s: subtitle fully in, nothing moving.
- 13.6 s seam into the thread; then stage-2 frames per shot.
- TR and EN at 1.6, 8.5, 12.9: no overflow, no clipped Turkish diacritics (İ, ş, ğ).
- Muted pass: the beat frames alone tell the story (type carries it; no beat depends on the music).

## WEB DELIVERABLES (for messora.tech, at delivery time)

- The film must read muted (site hero autoplays muted): on-screen type and the UI carry every beat.
- **Loop cut:** scene 4 (`proof`, 13.5–24.5) with the root variable `loop` = true: its last 0.7 s returns the thread to its first frame (thread at rest, line parked on the composer). Render: `render --fps 30 --variables '{"loop":true,"lang":"tr"}' --start 13.5 --end 24.5` (range unchanged in v3). Measured: first vs last frame SSIM 0.995.
- Files per language: H.264 MP4 (yuv420p, +faststart) and WebM (AV1, VP9 fallback if needed), at 1920 and 1280 wide; poster frame WebP (from 12.9 s for the full film, from the loop's first frame for the loop).
- Size targets: full film 1920 MP4 ≤ 8 MB, 1280 ≤ 4 MB; AV1 ≤ 60% of those; loop ≤ 2.5 MB (1920) / ≤ 1.2 MB (1280), no audio track in the loop files. Self-hosted in `apps/website` (no external media).
