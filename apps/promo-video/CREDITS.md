# Credits and licences

## Brand

Messora mark, lockups and fonts come from the Messora brand kit. The mark is drawn from the panel's own SVG
(`apps/web/src/components/messora-logo.tsx`). Fonts: Inter (SIL OFL 1.1) and Plus Jakarta Sans (SIL OFL 1.1).

## Music (not committed)

| | |
| --- | --- |
| Track | HeyGen music catalog, "Astral Generated Music: 23bd1a98" |
| Id | `23bd1a9886fa493a945968b74aac6d25` |
| Catalog description | minimalist electronic beat, 120 BPM, tech atmosphere, bass drops at 15 s |
| Measured | 120 BPM (beats on whole/half seconds), filtered intro, bass drop at track 16.00 s, outro 47–50.6 s, 57 s file |
| Use | entered at 5.0 s (`data-media-start="5"`), gain 0.85: the drop lands on film 11.00 s (the wordmark), film bars fall on odd seconds |
| Licence | HeyGen catalog music, licensed for use inside videos made with HeyGen / HyperFrames under the account's HeyGen terms. The API returns no separate licence or redistribution grant for the raw file, so the file is **git-ignored** and must be fetched locally. |
| File | `assets/music/bed.wav` (WAV, 44.1 kHz stereo) |

Fetch it (signed in with `npx hyperframes auth login`): search
`GET https://api.heygen.com/v3/audio/sounds?query=sleek%20modern%20electronic%20beat%20120%20bpm%20with%20filtered%20intro%20and%20drop%20at%2012%20seconds&type=music&limit=10`,
pick the result with the id above and save its `audio_url` as `assets/music/bed.wav`.

## Sound effects (`assets/sfx/`)

| File | Source | Licence |
| --- | --- | --- |
| `click.mp3` | Remotion `@remotion/sfx` mouseClick — https://remotion.media/mouse-click.wav | CC0 1.0 |
| `tick.mp3`, `tick-2.mp3`, `tick-3.mp3` | Remotion `@remotion/sfx` uiSwitch — https://remotion.media/switch.wav (takes 2 and 3 re-pitched +12% / −10%) | CC0 1.0 |
| `whoosh-1/2/3.mp3` | Remotion `@remotion/sfx` whoosh — https://remotion.media/whoosh.wav (takes 2 and 3 re-pitched −18% / +15%) | CC0 1.0 |
| `msg-1…5.mp3` | single notes cut from "marimba do re mi fa so.WAV" by pogmothoin — https://freesound.org/people/pogmothoin/sounds/401722 (short room echo added) | CC BY 4.0 (credit required) |
| `notify.mp3`, `notify-2.mp3` | notes 3 + 5 and 1 + 4 of the same marimba recording, 130 ms apart | CC BY 4.0 (credit required) |

Remotion's own `ding` was not used: its page says it is not released under a free licence.

Credit line for wherever the film is published (CC BY):
"marimba do re mi fa so.WAV" by pogmothoin, licensed under CC BY 4.0.

## Third-party marks (`assets/thirdparty/`)

| File | Source | Note |
| --- | --- | --- |
| `whatsapp-business-icon.png` | Apple App Store listing artwork of "WhatsApp Business" (WhatsApp Inc., id 1386412985), 256 px, fetched 2026-11-30 from `is1-ssl.mzstatic.com` via the iTunes lookup API | Trademark of WhatsApp LLC / Meta, shown nominatively as the real app icon on the lock-screen notification. The current iOS icon is the bubble with a "+"; the film uses it. |
| `whatsapp-icon.png` | Apple App Store listing artwork of "WhatsApp Messenger" (WhatsApp Inc., id 310633997), 256 px, fetched 2026-11-30 | Trademark of WhatsApp LLC / Meta; the icon on the customer's phone when the reply arrives. |
| `whatsapp-business-icon-b.png` | Wikimedia Commons, "File:WhatsApp Business icon.png" (public domain per Commons, trademarked) — https://commons.wikimedia.org/wiki/File:WhatsApp_Business_icon.png | The older green "B" icon (Android shape), not used in the film. |
