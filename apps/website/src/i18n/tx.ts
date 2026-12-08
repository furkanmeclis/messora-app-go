// Translation helpers of the build. Turkish and English sit side by side in
// the source; German, French, Italian and Spanish come from the phrase books
// in server/i18n/<lang>.mjs, looked up by the English string (server/i18n.mjs).
//
// A string with no translation renders in English and is written to
// .i18n-missing.jsonl; scripts/postbuild.mjs fails the build when that file
// lists anything (the file is cleared when a build starts, astro.config.mjs).
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
// @ts-ignore plain ES module shared with the server
import * as core from '../../server/i18n.mjs';
import type { Lang, CoreLang } from '../data/types';

export const LANGS = core.LANGS as Lang[];
export const CORE = core.CORE as CoreLang[];
export const EXTRA = core.EXTRA as Lang[];
export const LANG_INFO = core.LANG_INFO as Record<Lang, { name: string; label: string; intl: string; og: string; ld: string }>;
export const isCore = (l: Lang): l is CoreLang => l === 'tr' || l === 'en';
export const prefix = (l: Lang): string => core.prefix(l);
export const MISSING_FILE = join(process.cwd(), '.i18n-missing.jsonl');

const reported = new Set<string>();
export function onMiss(lang: string, en: string) {
  const k = `${lang}\u0000${en}`;
  if (reported.has(k)) return;
  reported.add(k);
  try { appendFileSync(MISSING_FILE, JSON.stringify({ lang, en }) + '\n'); } catch { /* read-only checkout */ }
}

// Server modules (forms, plan tables) report their misses here during the build.
(globalThis as any).__msrI18nMiss = onMiss;

/** Keys whose values are identifiers, URLs or icon names, never prose. */
const SKIP = new Set(['key', 'slug', 'icon', 'i', 'k', 'mock', 'related', 'features', 'category', 'name_id', 'path', 'href', 'value']);

/** snake_case identifiers (template names such as order_confirmation). */
const IDENT = /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/;

/** Translates every string of a value (objects and arrays deep), keeping identifier fields
 * (nav.features is a label, not a list of feature slugs, and is translated). */
export function deepT<X>(v: X, lang: Lang): X {
  if (lang === 'tr' || lang === 'en') return v;
  const walk = (x: any, key?: string): any => {
    if (typeof x === 'string') return (key && SKIP.has(key) && !(key === 'features' && /^[A-Z]/.test(x))) || IDENT.test(x) || !x.trim() ? x : core.phrase(lang, x, x, onMiss);
    if (Array.isArray(x)) return x.map((y) => walk(y, key));
    if (x && typeof x === 'object' && !(x instanceof Date)) return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y, k)]));
    return x;
  };
  return walk(v);
}

export interface Translator {
  /** T(tr, en, ...args): the Turkish or English string, or the translation of the English one. Args fill {0}, {1} … */
  (tr: string, en: string, ...args: (string | number)[]): string;
  /** T(trValue, enValue) for arrays and objects: their strings are translated deep. */
  <X>(tr: X, en: X): X;
  /** An English-only string, translated for the languages other than English. */
  e(en: string, ...args: (string | number)[]): string;
}

export function translator(lang: Lang): Translator {
  const pick = core.picker(lang, onMiss);
  const T = ((tr: any, en: any, ...args: any[]) => {
    if (typeof en === 'string') return pick(tr, en, ...args);
    return lang === 'tr' ? tr : deepT(en, lang);
  }) as Translator;
  T.e = (en: string, ...args) => pick(en, en, ...args);
  return T;
}

/** A colon after a label: French sets a non-breaking space before it. */
export const colon = (lang: Lang) => (lang === 'fr' ? '\u00a0:' : ':');
