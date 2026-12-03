import type { Lang, FeatureKey, SolutionKey, Feature, Solution } from '../data/types';
import { features as featuresTr } from '../data/features.tr';
import { features as featuresEn } from '../data/features.en';
import { solutions as solutionsTr } from '../data/solutions.tr';
import { solutions as solutionsEn } from '../data/solutions.en';
import { featurePaths, solutionPaths, staticRoutes, coreOnly, type StaticKey } from '../data/routes';
import { deepT, isCore, LANG_INFO } from '../i18n/tx';

export const SITE = 'https://messora.tech';

export const abs = (path: string) => SITE + (path === '/' ? '' : path);

/** OpenGraph image path for a page path. */
export function ogFor(path: string): string {
  const key = path === '/' ? 'home' : path.replace(/^\//, '').replace(/\//g, '--');
  return `/og/${key}.png`;
}

// German, French, Italian and Spanish are translated from the English data.
const memo = new Map<string, unknown>();
function cached<X>(key: string, make: () => X): X {
  if (!memo.has(key)) memo.set(key, make());
  return memo.get(key) as X;
}
export const features = (lang: Lang): Feature[] =>
  lang === 'tr' ? featuresTr : lang === 'en' ? featuresEn : cached(`f:${lang}`, () => deepT(featuresEn, lang));
export const solutions = (lang: Lang): Solution[] =>
  lang === 'tr' ? solutionsTr : lang === 'en' ? solutionsEn : cached(`s:${lang}`, () => deepT(solutionsEn, lang));
export const feature = (lang: Lang, key: FeatureKey) => features(lang).find((f) => f.key === key)!;
export const solution = (lang: Lang, key: SolutionKey) => solutions(lang).find((s) => s.key === key)!;
export const fPath = (lang: Lang, key: FeatureKey) => featurePaths[key][lang];
export const sPath = (lang: Lang, key: SolutionKey) => solutionPaths[key][lang];
/** Path of a static page; pages that exist only in Turkish and English (help) link to English. */
export const r = (lang: Lang, key: StaticKey) => staticRoutes[key][!isCore(lang) && coreOnly.has(key) ? 'en' : lang];

export function readingMinutes(words: number) {
  return Math.max(1, Math.round(words / 200));
}

export function fmtDate(d: Date, lang: Lang) {
  return new Intl.DateTimeFormat(LANG_INFO[lang].intl, { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}
