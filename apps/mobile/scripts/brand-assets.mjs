// Renders the app icon, Android adaptive icon and the splash's first frame from the
// Messora mark. The mark is the one in apps/web/src/components/messora-logo.tsx
// and apps/website/src/components/Logo.astro (concept A, "m in a speech bubble");
// colours are the brand palette (docs/design/faz17-kanvas).
//
//   npm run brand:assets
import { mkdir, writeFile } from 'node:fs/promises';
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

// Home-screen widgets (src/widgets, WIDGETS.md §5.4): the app copies these
// into the widgets' shared folder at start. The mark is cropped to the
// bubble, 96 px for a 17-22 pt / 20 dp mark. Light home screens get the
// bubble in brand indigo, dark ones in the brighter indigo; the Lock Screen
// gets the white silhouette, which the system tints.
const INDIGO = '#3B4CCA';
const BUBBLE_BOX = '4 4.5 56 56';

function widgetMark(fill) {
    const body = fill
        ? `<path d="${BUBBLE}" fill="${fill}"/>
           <path d="${ARCHES}" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>
           <circle cx="47" cy="17" r="4" fill="${MINT}"/>`
        : `<mask id="m"><rect width="64" height="64" fill="#fff"/><path d="${ARCHES}" fill="none" stroke="#000" stroke-width="4.5" stroke-linecap="round"/><circle cx="47" cy="17" r="6" fill="#000"/></mask>
           <path d="${BUBBLE}" fill="#fff" mask="url(#m)"/><circle cx="47" cy="17" r="4" fill="#fff"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BUBBLE_BOX}">${body}</svg>`;
}

// Android widgets have no symbol font: Lucide outlines (ISC licence, as
// lucide-react-native in the app) in the muted text colour of each theme.
const ICONS = {
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    'eye-off':
        '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
    warning:
        '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    megaphone:
        '<path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"/><path d="M8 6v8"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
};
// textMuted of palettes.light / palettes.dark (src/design/tokens.ts).
const ICON_TINT = { light: '#5A5C65', dark: '#A2A4AC' };

const icon = (body, color) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

files['widgets/messora-mark-light.png'] = png(widgetMark(INDIGO), 96);
files['widgets/messora-mark-dark.png'] = png(widgetMark(INDIGO_BRIGHT), 96);
files['widgets/messora-mark-mono.png'] = png(widgetMark(null), 96);
for (const [name, body] of Object.entries(ICONS)) {
    for (const [scheme, color] of Object.entries(ICON_TINT)) {
        files[`widgets/${name}-${scheme}.png`] = png(icon(body, color), 72);
    }
}

// Ora in the tab bar: the owner's one-colour drawing (issue #285), 24 points
// at 1x, 2x and 3x. The system paints it, so only its shape counts.
const ORA =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-width="3.2" stroke-linecap="round"><path d="M19.518 9.264A8 8 0 0 1 8.849 19.353" stroke="#fff"/><path d="M4.482 14.736A8 8 0 0 1 15.151 4.647" stroke="#fff"/><circle cx="12" cy="12" r="2.5" fill="#fff"/></svg>';
for (const [suffix, scale] of [
    ['', 1],
    ['@2x', 2],
    ['@3x', 3],
])
    files[`tabs/ora${suffix}.png`] = png(ORA, 24 * scale);

await mkdir(join(out, 'tabs'), { recursive: true });
await mkdir(join(out, 'widgets'), { recursive: true });

for (const [name, data] of Object.entries(files)) {
    await writeFile(join(out, name), data);
    console.log(`assets/images/${name}`);
}
