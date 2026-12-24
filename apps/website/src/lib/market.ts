// The public Market pages: an extension or package per page, its texts from
// the registry snapshot (data/market.json) and from data/market.ts.
import registry from '../data/market.json';
import { marketText } from '../data/market';
import { marketPaths } from '../data/routes';
import type { Lang } from '../data/types';
// @ts-ignore plain ES module shared with the server
import { MARKET_PAGES } from '../../server/market-pages.mjs';

type Entry = { package: string | null; free: boolean; icon: string; text: Record<Lang, { name: string; summary: string; description: string; points?: string[] }> };
const entries = registry as unknown as Record<string, Entry>;

export interface MarketItem { key: string; name: string; summary: string; icon: string; free: boolean }
export interface MarketPage extends MarketItem {
  slug: string; path: string; keys: string[];
  title: string; seoDescription: string; description: string; uses: string[]; points: string[];
  /** The parts of a package or the ready automations; empty for a single extension. */
  parts: MarketItem[];
}

export const marketSlugs = Object.keys(MARKET_PAGES as Record<string, string[]>);

const item = (key: string, lang: Lang): MarketItem => {
  const e = entries[key];
  const { name, summary } = e.text[lang];
  return { key, name, summary, icon: e.icon, free: e.free };
};

export function marketPage(slug: string, lang: Lang): MarketPage {
  const keys = (MARKET_PAGES as Record<string, string[]>)[slug];
  const text = marketText(slug, lang);
  // A page of several extensions without a main one (the ready automations) brings its own name.
  const own = !!text.name;
  const main = item(keys[0], lang);
  return {
    ...main, slug, path: marketPaths[slug][lang], keys,
    name: text.name ?? main.name, summary: text.summary ?? main.summary,
    description: text.body ?? entries[keys[0]].text[lang].description,
    title: text.title, seoDescription: text.description, uses: text.uses,
    points: entries[keys[0]].text[lang].points ?? [],
    parts: (own ? keys : keys.slice(1)).map((k) => item(k, lang)),
    free: keys.every((k) => entries[k].free),
  };
}
export const marketPages = (lang: Lang) => marketSlugs.map((s) => marketPage(s, lang));
