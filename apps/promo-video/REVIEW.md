# Review — Messora brand film (TR / EN, 47.5 s, v3)

## Creative calls

- Storyline: the picked mix (A + B + C, `STORYLINES.md`). One customer question carries the film; one indigo line of light leads every cut; the line is born from the mint dot and returns to it to complete the mark.
- The panel is rebuilt in its own dark theme (labels from `apps/web/src/i18n`, data from the help-screenshot seed). The EN film uses the seed's EN workspace (Northwind Studio, Olivia Bennett, Emma Clarke).
- The proof shows the AI suggestion path (`Öneri` mode: "AI önerisi" → "Kabul et"). The reply text is the seed's real reply.
- The reply arrives on the customer's phone as a WhatsApp (consumer app) notification from the business; the business's phone in the hook shows the WhatsApp Business icon (App Store artwork).
- Payoff counters count only the 12 chats on screen; no business numbers anywhere.
- Music: HeyGen catalog track `23bd1a98` (120 BPM, bass drop on the wordmark at 11.00 s). Effects: Remotion `@remotion/sfx` (CC0) and single marimba notes (CC BY 4.0).

## Measured vs looked at

- `hyperframes check`: 0 errors. Kept warnings, on purpose:
  - `line_unread` on counting digits (inbox badge, campaign counters) and on the typed note: they are counting/typing, not lines to read.
  - `line_unread` on the reply sentence in the AI card (1.5 s), the phone (1.1 s) and the bubble: the same sentence is on screen for over 5 s across the three.
  - `text_below_floor` on product UI details (times, small labels, the 12-chat wall): real UI texture at 1.6–2× scale; the story is carried by the large captions and the hero UI pieces, which are ≥ 28 px.
  - `composition_file_too_large` (proof, ~300 lines): one scene, kept together so the loop variant stays in one file.
- Trace geometry: every light trace is an SVG inside the element it traces, built from that element's own box; checked with zoomed snapshots (phone rim, notification card, inbox row, select, AI card, template card, nodes).
- Loop variant (`loop` = true, 13.5–24.5): first vs last frame SSIM 0.995.
- Sound: loudness, peaks and hit positions measured with ffmpeg / `hyperframes audio`; nobody listened to the mix.

## Findings fixed in this pass

- t=20.4 · captions "AI taslak yazar" and "Gönder" overlapped during the swap → "Gönder" starts 0.15 s later.
- t=31–33 · payoff held still for ~2 s after the cascade → punch-in on the customer's own chat, the light circles it.
- t=41–43 · the mark performed small in an empty frame → it performs at 2.6× and shrinks into the lockup.
- t=42.0 · reverse-drawn "m" left a stray cap dot → the m draws forward and its last stroke runs into the dot.
- t=40.7 · the claim's returning light was off screen → path starts at the frame edge.
- t=43.4 · the wordmark wiped in under the moving mark ("ıessora") → mark move shortened, wipe starts after it.
- Proof/payoff/hook · initial hidden states set with `tl.set(…, 0)` could flash on the first frame → hidden in CSS or at build time.
- Hook · seam where the two phone-rim traces met → one closed outline takes over when the heads meet.
- Tension/claim · loose right single quote in Plus Jakarta Sans → the quote glyph is pulled in by 0.12 em.

## Weakest shot and what I would change with more time

- The reveal → proof seam (13.4–13.6) is a short dip through the empty ground; a match cut from the wordmark's underline into the composer's input border would carry the line better.
- The automation scene is short (3.6 s); with more time the canvas would build node by node as the run passes.
- The wordmark wipe shows a clipped "m" for ~3 frames by design of the wipe.

## v3 polish pass

- Proof: the conversation now sits in a viewport to the right of the caption column (left edge fades into the ground) and a camera frames what the cursor touches: header 1.7×, composer 1.5× with a pan to "Not ekle", AI card 1.12×, bubble 1.35×. Product text is 31–51 px on screen in the pushed shots.
- Reveal → proof: the horizon under the wordmark slides up and becomes the pane's top edge; the conversation opens down from it (no dip through an empty frame).
- Payoff: 6 chats (3 × 2) at 1.4× the panel size instead of 12 small ones; chat text 26–30 px; counters count the 6.
- Flow: 5.5 s instead of 3.6 s, canvas at 1.25×; the cursor switches the automation on ("Etkin" / "Active"), each node lights as the run passes; cut on the bar at 39.0.
- End card: the wordmark rises letter by letter beside the mark (the clipped "m" of the wipe is gone). Claim 39.0–42.5, end card 42.5–47.5.
- Delivered at 60 fps; loops (13.5–24.5, `loop` = true) at 30 fps.

Remaining after v3:
- `text_below_floor` stays on the wide/establishing frames of the panel (times, sublabels) and on the lock-screen notification before the push; the read text in each beat is ≥ 28 px.
- Reply sentence on screen in three places (AI card, phone, bubble) — each read under its floor, together over 5 s.
- The film's music ends with the track's natural outro around 46 s; the last ~1 s of the end card sits on the decay.

## Credits that must travel with the film

"marimba do re mi fa so.WAV" by pogmothoin, licensed under CC BY 4.0 (see `CREDITS.md`).
