// Registry of every page with an OpenGraph image (path, title, eyebrow) — used
// for the generated OpenGraph images.
import { getCollection } from 'astro:content';
import type { Lang } from '../data/types';
import { marketPage } from './market';
import { marketPaths, staticRoutes, legalRoutes, blogBase, coreOnly, type StaticKey, type LegalKey } from '../data/routes';
import { meta } from '../data/meta';
import { features, solutions, fPath, sPath } from './site';
import { landings } from '../data/landings';
import { helpArticles, helpPath } from './help';
import { helpCategory } from '../data/help';
import { hasReviews } from '../data/voices';
import { LANGS, isCore, translator } from '../i18n/tx';

export interface PageInfo { path: string; title: string; eyebrow: string; lang: Lang }

export async function allPages(): Promise<PageInfo[]> {
  const out: PageInfo[] = [];
  for (const lang of LANGS) {
    const T = translator(lang);
    for (const k of Object.keys(staticRoutes) as StaticKey[]) {
      if (!isCore(lang) && coreOnly.has(k)) continue;
      if (k === 'reviews' && !hasReviews()) continue;
      const m = meta[k][lang];
      out.push({ path: staticRoutes[k][lang], title: m.og ?? m.title, eyebrow: m.eyebrow ?? 'Messora', lang });
    }
    for (const f of features(lang)) out.push({ path: fPath(lang, f.key), title: f.h1, eyebrow: f.eyebrow, lang });
    for (const s of solutions(lang)) out.push({ path: sPath(lang, s.key), title: s.h1, eyebrow: s.eyebrow, lang });
    for (const slug of Object.keys(marketPaths)) out.push({ path: marketPaths[slug][lang], title: marketPage(slug, lang).title, eyebrow: T('Market', 'Market'), lang });
    const legal = await getCollection('legal', (e) => e.data.lang === lang && e.data.slug !== 'index');
    for (const d of legal) {
      const p = legalRoutes[d.data.slug as LegalKey]?.[lang];
      if (p) out.push({ path: p, title: d.data.title, eyebrow: T('Yasal', 'Legal'), lang });
    }
    if (!isCore(lang)) continue;
    const blog = await getCollection('blog', (e) => e.data.lang === lang);
    for (const a of await helpArticles(lang)) out.push({ path: helpPath(lang, a.data.slug), title: a.data.title, eyebrow: helpCategory(a.data.category).name[lang], lang });
    for (const b of blog) out.push({ path: `${blogBase[lang]}/${b.data.slug}`, title: b.data.title, eyebrow: b.data.tags[0] ?? T('Rehber', 'Guide'), lang });
  }
  for (const d of Object.values(landings)) out.push({ path: d.path, title: d.h1, eyebrow: d.eyebrow, lang: 'tr' });
  return out;
}
