// Writes src/data/market.json from the extensions registry (extensions/ at the
// repository root), which the site's Docker build does not see:
//   npm run market
// Run it after an extension's name, summary, description, icon or price model
// changes; src/scripts/market.test.ts fails while the file is out of date.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { LANGS } from '../server/i18n.mjs';
import { MARKET_PAGES } from '../server/market-pages.mjs';

export const REGISTRY = join(import.meta.dirname, '../../../extensions');
const OUT = join(import.meta.dirname, '../src/data/market.json');

// The site does not offer using your own AI key (owner decision); the
// registry's texts still end with it, so that part is left out here.
const OWN_KEY = {
  tr: [' veya kendi AI anahtarınızla', ''], en: [' or your own AI key', ''], de: [' oder Ihrem eigenen KI-Schlüssel', ''],
  fr: [' ou votre propre clé IA', ''], it: [' o con la Sua chiave IA', ''], es: [' o con su propia clave de IA', ''],
};

export async function snapshot(root = REGISTRY) {
  const out = {};
  for (const key of Object.values(MARKET_PAGES).flat()) {
    const y = parse(await readFile(join(root, key, 'extension.yaml'), 'utf8'));
    const icon = (await readFile(join(root, key, y.assets.icon), 'utf8'))
      .replace(/<svg [^>]*?viewBox="([^"]+)"[^>]*>/, '<svg viewBox="$1" aria-hidden="true" focusable="false">').replace(/\s*\n\s*/g, '')
      .replace(/id="([^"]+)"/g, `id="${key}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${key}-$1)`);
    const points = ['automation_triggers', 'automation_actions'].flatMap((k) => (y.contributes?.[k] ?? []).map((p) => p.label));
    const text = {};
    for (const lang of LANGS) {
      const l = JSON.parse(await readFile(join(root, key, 'locales', `${lang}.json`), 'utf8'));
      text[lang] = {
        name: l[y.name], summary: l[y.summary], description: l[y.description].replace(...OWN_KEY[lang]),
        ...(points.length ? { points: points.map((p) => l[p].replace(/^[^:]+:\s*/, '')) } : {}),
      };
    }
    out[key] = { package: y.package ?? null, free: y.pricing.every((p) => p.model === 'free'), icon, text };
  }
  return JSON.stringify(out, null, 1) + '\n';
}

if (process.argv[1] === import.meta.filename) await writeFile(OUT, await snapshot());
