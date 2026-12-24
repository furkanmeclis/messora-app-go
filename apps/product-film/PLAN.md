# Product film

A 27 second landscape film (1920x1080, 30 fps) for the place under the hero of
messora.tech. It plays muted and in a loop, so every idea is readable without
sound. The version with music is for use elsewhere.

## Idea

One customer's message is followed through the whole product, without a hard cut.
The Messora mark opens into the first message, the message becomes a row of the
inbox, the camera moves to its conversation, the customer's portrait shrinks to
one dot among 1,200 recipients, and the dots meet in the mint dot of the mark.
The last frame leads back to the first.

The hero already shows a dark inbox beside its headline. The film keeps the
night stage but shows the panel in its light theme, with another conversation.

## Scenes

| Time | Picture | Line (Turkish) |
| --- | --- | --- |
| 0.0–3.9 s | The mark opens into a message, then 17 more arrive | Herkes aynı anda yazıyor. |
| 3.7–8.1 s | Six of them settle into the shared inbox and get an owner one by one | Tek gelen kutusu. Her konuşmanın bir sahibi var. |
| 8.1–15.9 s | The AI answers, is unsure about a discount, hands over; Elif takes over and replies | AI cevaplar. Emin değilse ekibinize devreder. |
| 15.9–22.0 s | Campaign review: 1,200 people, 85 opted out, 1,115 will receive it, Meta's fee, start | Kime gider, ne tutar: göndermeden önce görürsünüz. |
| 22.0–27.0 s | The dots become the mark; name and closing line; back to the first frame | Her konuşma emin ellerde. |

Exact frames are in `src/timeline.ts`. The music has 120 beats a minute (15
frames a beat) and lifts at 16.0 s, where the campaign scene starts.

Automations are left out on purpose: a fifth idea would leave no time to read
the other four.

## Where each claim comes from

| Claim | Source |
| --- | --- |
| Every conversation has an owner | `apps/website/src/views/Home.astro`, inbox row; list texts from `apps/web/src/i18n/messages/*/inbox.ts` |
| The AI answers and hands over when it is unsure | `Home.astro`, AI row; banner and reason from `inbox.ai.banner`, `inbox.ai.reasons.low_confidence` |
| Audience, opt-outs and Meta's fee are shown before sending | `Home.astro`, campaigns row; labels from the panel's `consent.preflight`, `analytics.forecast` and `campaigns.wizard` |
| 1,200 / 85 / 1,115 and the fee of each language | `apps/website/src/data/personas.ts`; sample figures, not Meta's price list |
| Closing line | A tagline, not a factual claim |

The gift wrapping conversation, all names and all companies are made up. Phone
numbers are masked. Colours, sizes and markup follow the panel's inbox
(`apps/web`); the text font in the film is Inter, the website's font.

## Languages

`src/i18n` has one typed dictionary per language (tr, en, de, fr, it, es).
A missing key fails the type check. Headlines choose their own size and line
breaks, and a text that does not fit its place stops the render.

To add a language: add it to `LANGS` in `src/i18n/types.ts` and in
`scripts/remotion.mjs`, then write its dictionary.

## Commands

```
npm install
npm run lint                  # ESLint and the type check
npm run stills -- de 100,470  # single frames into out/stills
npm run render -- tr          # one language
npm run render:all            # every language, one after another
```

Files go to `~/Documents/Messora/video/product-film`; set `FILM_OUT` for another
folder. Rendering uses a headless Chrome already on the disk; set
`REMOTION_CHROME` to choose one. Google Chrome itself sometimes tiles the first
picture of a tab, so check the first frame when using it.
