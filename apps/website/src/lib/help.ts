// Help center helpers: ordered articles, screenshots in the rendered
// Markdown and the client-side search index.
import { getCollection, type CollectionEntry } from 'astro:content';
import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import type { Lang } from '../data/types';
import { helpBase, helpCategories, helpCategory, helpText } from '../data/help';

export type HelpEntry = CollectionEntry<'help'>;

const catIndex = (k: string) => helpCategories.findIndex((c) => c.key === k);

/** Every article of a language, in category then article order. */
export async function helpArticles(lang: Lang): Promise<HelpEntry[]> {
  const all = await getCollection('help', (e) => e.data.lang === lang);
  return all.sort((a, b) => catIndex(a.data.category) - catIndex(b.data.category) || a.data.order - b.data.order || a.data.slug.localeCompare(b.data.slug));
}

export const helpPath = (lang: Lang, slug: string) => `${helpBase[lang]}/${slug}`;

// Screenshots: src/assets/help/<lang>/<name>.webp, taken by
// apps/web/e2e-content/help-screenshots.spec.ts (`make help-screenshots`).
const shots = import.meta.glob<ImageMetadata>('../assets/help/*/*.webp', { eager: true, import: 'default' });

export function shotFor(lang: Lang, name: string): ImageMetadata | undefined {
  return shots[`../assets/help/${lang}/${name}.webp`];
}

const esc = (s: string) => s.replace(/&(?!(?:[a-z]+|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SHOT = /<p>\{\{shot:([a-z0-9-]+)\|([^}]*)\}\}<\/p>/g;
const WIDTHS = [640, 960, 1280, 1600];

/**
 * Replaces each `{{shot:name|caption}}` paragraph of the rendered article
 * with a responsive AVIF/WebP picture. A missing screenshot fails the
 * build: run `make help-screenshots`.
 */
export async function withShots(html: string, lang: Lang, file: string): Promise<string> {
  const found = [...html.matchAll(SHOT)];
  const out = new Map<string, string>();
  for (const [all, name, caption] of found) {
    const src = shotFor(lang, name);
    // Writing before the screenshots exist: HELP_MISSING_SHOTS=1 npm run dev.
    if (!src && process.env.HELP_MISSING_SHOTS === '1') { out.set(all, `<figure class="shot"><figcaption>[${lang}/${name}] ${esc(caption)}</figcaption></figure>`); continue; }
    if (!src) throw new Error(`${file}: screenshot ${lang}/${name}.webp is missing (src/assets/help); run make help-screenshots`);
    const widths = WIDTHS.filter((w) => w < src.width).concat(src.width);
    const avif = await getImage({ src, format: 'avif', widths, quality: 60 });
    const webp = await getImage({ src, format: 'webp', widths, quality: 78 });
    const big = await getImage({ src, format: 'webp', quality: 80 });
    const alt = esc(caption.trim());
    const sizes = '(min-width: 1180px) 820px, (min-width: 900px) 70vw, calc(100vw - 32px)';
    out.set(all, `<figure class="shot"><button type="button" class="shot-zoom" data-zoom="${big.src}" aria-label="${esc(helpText[lang].shotZoom)}: ${alt}"><picture>` +
      `<source type="image/avif" srcset="${avif.srcSet.attribute}" sizes="${sizes}">` +
      `<img src="${webp.src}" srcset="${webp.srcSet.attribute}" sizes="${sizes}" width="${src.width}" height="${src.height}" alt="${alt}" loading="lazy" decoding="async">` +
      `</picture></button><figcaption>${alt}</figcaption></figure>`);
  }
  return html.replace(SHOT, (all) => out.get(all) ?? all);
}

const PLAIN_ENTITIES: Record<string, string> = { '&nbsp;': ' ', '&amp;': '&', '&#39;': '’', '&rsquo;': '’', '&quot;': '"' };

/** Plain text of rendered HTML (search index, word counts). */
export function plain(html: string): string {
  // Entities are decoded in one pass, so an '&' that one produces is never
  // read as the start of another; the ones not listed become a space.
  return html.replace(SHOT, ' ').replace(/<[^>]+>/g, ' ').replace(/&(?:[a-z]+|#\d+);/g, (e) => PLAIN_ENTITIES[e] ?? ' ').replace(/\s+/g, ' ').trim();
}

export interface HelpIndexItem { u: string; t: string; d: string; c: string; h: string; b: string }

/** The search index of one language, served as /help/search-index.json. */
export async function helpIndex(lang: Lang): Promise<HelpIndexItem[]> {
  return (await helpArticles(lang)).map((e) => {
    const html = e.rendered?.html ?? '';
    const heads = [...html.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/g)].map((m) => plain(m[1]));
    const faq = e.data.faq ?? [];
    heads.push(...faq.map((f) => f.q));
    return { u: helpPath(lang, e.data.slug), t: e.data.title, d: e.data.description, c: helpCategory(e.data.category).name[lang], h: heads.join(' · '), b: [...faq.map((f) => f.a.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')), plain(html).slice(0, 4000)].join(' ') };
  });
}
