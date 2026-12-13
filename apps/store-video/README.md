# store-video

App Store product page header and search results videos, made with Remotion.

| Composition | Size | Placement |
|---|---|---|
| `Header-TR`, `Header-EN` | 3840×1646 (21:9) | Product page header |
| `Search-TR`, `Search-EN` | 3840×2560 (3:2) | Search results |

Each clip is 15 s at 30 fps and loops seamlessly: every motion completes whole cycles over the clip. The logo and the tagline stay inside Apple's art safe area (values in `src/StoreHeader.tsx`, from Apple's Creative Assets template). Apple plays these videos muted, so there is no audio.

## Run

```bash
npm install
npm run dev          # Remotion Studio
npm run render:all   # all four videos into out/
```

Videos are encoded at about 4.5 Mbit/s so each file stays under the 10 MB limit of App Store Connect's browser upload.

Rendering uses the installed Google Chrome. Set `REMOTION_CHROME` to use another browser binary. Concurrency is 2 to keep a laptop usable; pass `--concurrency` to change it.

## Content

- Screens: `public/screens/{tr,en}-*.jpg`, taken in the iOS simulator from the seeded "Messora Demo" workspace (no real customer data).
- Logo: the Messora mark from `apps/mobile/src/ui/logo.tsx`.
- Colours: `apps/mobile/src/design/tokens.ts`.
- Tagline: `TAGLINE` in `src/StoreHeader.tsx`. Keep it free of prices, URLs and other platforms' names (App Store rules).
