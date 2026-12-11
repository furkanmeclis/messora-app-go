// Renders the app icon, Android adaptive icon and the splash's first frame from the
// Messora mark. The mark is the one in apps/web/src/components/messora-logo.tsx
// and apps/website/src/components/Logo.astro (concept A, "m in a speech bubble");
// colours are the brand palette (docs/design/faz17-kanvas).
//
//   npm run brand:assets
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const out = join(dirname(fileURLToPath(import.meta.url)), '../assets/images');

const NIGHT = '#0B1220';
const INDIGO_BRIGHT = '#5B6BF0';
const MINT = '#2DD4A7';
const BUBBLE =
    'M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H26l-12 9v-9a10 10 0 0 1-10-10V16A10 10 0 0 1 14 6z';
const ARCHES =
    'M19 39V24a5 5 0 0 1 10 0v15M29 24a5 5 0 0 1 10 0v15M39 24a5 5 0 0 1 6-4.9';

/** The mark scaled into a 64-unit square with `pad` units on every side. */
function mark({ pad, background, mono = false }) {
    const s = (64 - 2 * pad) / 64;
    const g = `<g transform="translate(${pad} ${pad}) scale(${s})">`;
    const body = mono
        ? `<mask id="m"><rect width="64" height="64" fill="#fff"/><path d="${ARCHES}" fill="none" stroke="#000" stroke-width="4.5" stroke-linecap="round"/><circle cx="47" cy="17" r="6" fill="#000"/></mask>
           <path d="${BUBBLE}" fill="#fff" mask="url(#m)"/><circle cx="47" cy="17" r="4" fill="#fff"/>`
        : `<path d="${BUBBLE}" fill="${INDIGO_BRIGHT}"/>
           <path d="${ARCHES}" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>
           <circle cx="47" cy="17" r="4" fill="${MINT}"/>`;
    const bg = background
        ? `<rect width="64" height="64" fill="${background}"/>`
        : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${bg}${g}${body}</g></svg>`;
}

const png = (svg, size) =>
    new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();

const files = {
    // iOS and Play Store icon: full bleed, the OS rounds the corners.
    'icon.png': png(mark({ pad: 11, background: NIGHT }), 1024),
    // Android adaptive icon: the launcher shows the central 66%, so the
    // foreground keeps the mark inside that safe zone on a Night background.
    'adaptive-icon.png': png(mark({ pad: 15 }), 1024),
    'adaptive-icon-monochrome.png': png(mark({ pad: 15, mono: true }), 1024),
    // Splash: the launch animation's first frame, the mint dot alone in the
    // mark's 64-unit box (src/ui/animated-splash.tsx), on Fog or Night.
    'splash-dot.png': png(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="47" cy="17" r="4" fill="${MINT}"/></svg>`,
        512,
    ),
};

for (const [name, data] of Object.entries(files)) {
    await writeFile(join(out, name), data);
    console.log(`assets/images/${name}`);
}
