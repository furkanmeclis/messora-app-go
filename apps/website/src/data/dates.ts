// The day the text of a page last changed: `dateModified` in its structured data
// and `lastmod` in the sitemap. One date per page, for all its languages, taken
// from the history of the content. Move it when what a page says changes; leave it
// for styling, a new title or a typo. Never derive it from the build: a date that
// changes on every deploy makes search engines ignore all of them.
//
// Articles, help and legal texts keep theirs in the front matter (`updated`); the
// pages that list them take the latest one of the list.
import type { StaticKey } from './routes';
import type { Feature, Solution } from './types';

type Listed = 'guide' | 'legal' | 'help'; // front matter
export const pageDates: Record<Exclude<StaticKey, Listed>, string> = {
  home: '2026-12-31',
  features: '2026-12-27',
  solutions: '2026-12-27',
  pricing: '2026-12-24',
  market: '2026-12-31',
  security: '2026-12-27',
  resources: '2026-12-03',
  about: '2026-12-24',
  contact: '2026-12-04',
  demo: '2026-12-04',
  faq: '2026-12-27',
  reviews: '2026-12-31',
  partners: '2026-12-24',
  providers: '2026-12-04',
  dataRequest: '2026-12-04',
  deleteAccount: '2026-12-08',
  status: '2026-12-27',
};

export const featureDates: Record<Feature['key'], string> = {
  inbox: '2026-12-24',
  campaigns: '2026-12-27',
  ai: '2026-12-24',
  automations: '2026-12-04',
  templates: '2026-12-04',
  analytics: '2026-12-04',
  api: '2026-12-24',
};

export const solutionDates: Record<Solution['key'], string> = {
  ecommerce: '2026-12-27',
  retail: '2026-12-24',
  health: '2026-12-04',
  education: '2026-12-24',
  travel: '2026-12-04',
  realestate: '2026-12-04',
  services: '2026-12-24',
};

/** The extension pages of the Market: published together. */
export const marketDate = '2026-12-31';

/** The latest of some dates, as YYYY-MM-DD. */
export const latestDate = (...dates: (string | Date)[]): string =>
  dates.map((d) => (typeof d === 'string' ? d : d.toISOString().slice(0, 10))).sort().at(-1)!;
