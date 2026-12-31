// Every static page with its path in each language. Every public path is
// English (owner decision): Turkish pages live at the root, the other
// languages under /<code> with the English slug (/en/pricing, /de/pricing). Old Turkish paths
// answer 301 (server/redirects.mjs). Keys pair the
// languages for hreflang and the language switcher. Feature, solution,
// legal and blog paths are derived from their data in src/lib/pages.ts.
import type { Lang, CoreLang } from './types';
// @ts-ignore plain ES module shared with the server
import { EXTRA, panelUrl } from '../../server/i18n.mjs';
// @ts-ignore plain ES module shared with the server
import { MARKET_PAGES } from '../../server/market-pages.mjs';

type Paths = Record<Lang, string>;
/** The Turkish and English path plus the /de, /fr, /it, /es paths derived from the English one. */
const all = (tr: string, en: string): Paths =>
  ({ tr, en, ...Object.fromEntries((EXTRA as string[]).map((l) => [l, `/${l}${en.slice(3)}`])) }) as Paths;
/** Only the languages a page exists in (for hreflang). */
export const core = (p: Paths): Partial<Paths> => ({ tr: p.tr, en: p.en });

/** Static pages that exist only in Turkish and English (the other languages link to the English page). */
export const coreOnly = new Set<string>(['help']);

export const staticRoutes = {
  home: all('/', '/en'),
  features: all('/features', '/en/features'),
  solutions: all('/solutions', '/en/solutions'),
  pricing: all('/pricing', '/en/pricing'),
  market: all('/market', '/en/market'),
  security: all('/security', '/en/security'),
  guide: all('/what-is-whatsapp-business-api', '/en/what-is-whatsapp-business-api'),
  resources: all('/resources', '/en/resources'),
  about: all('/about', '/en/about'),
  contact: all('/contact', '/en/contact'),
  demo: all('/demo', '/en/demo'),
  faq: all('/faq', '/en/faq'),
  /** Built only while src/data/voices.ts has entries. */
  reviews: all('/customer-reviews', '/en/customer-reviews'),
  partners: all('/partners', '/en/partners'),
  providers: all('/provider-programme', '/en/provider-programme'),
  legal: all('/legal', '/en/legal'),
  dataRequest: all('/data-request', '/en/data-request'),
  deleteAccount: all('/delete-account', '/en/delete-account'),
  status: all('/status', '/en/status'),
  help: all('/help', '/en/help'),
} satisfies Record<string, Paths>;

export type StaticKey = keyof typeof staticRoutes;

/** Legal documents: key → localized path. Markdown lives in src/content/legal/<lang>/<key>.md */
export const legalRoutes = {
  kvkk: all('/legal/kvkk-notice', '/en/legal/kvkk-notice'),
  privacy: all('/legal/privacy-policy', '/en/legal/privacy-policy'),
  cookies: all('/legal/cookie-policy', '/en/legal/cookie-policy'),
  terms: all('/legal/terms', '/en/legal/terms'),
  'distance-sales': all('/legal/distance-sales-agreement', '/en/legal/distance-sales-agreement'),
  'pre-information': all('/legal/pre-information-form', '/en/legal/pre-information-form'),
  refund: all('/legal/cancellation-refund', '/en/legal/cancellation-refund'),
  delivery: all('/legal/service-delivery', '/en/legal/service-delivery'),
  dpa: all('/legal/dpa', '/en/legal/dpa'),
  subprocessors: all('/legal/subprocessors', '/en/legal/subprocessors'),
} satisfies Record<string, Paths>;

export type LegalKey = keyof typeof legalRoutes;

export const featurePaths = {
  inbox: all('/features/team-inbox', '/en/features/team-inbox'),
  campaigns: all('/features/campaigns', '/en/features/campaigns'),
  ai: all('/features/ai-agents', '/en/features/ai-agents'),
  automations: all('/features/automations', '/en/features/automations'),
  templates: all('/features/template-builder', '/en/features/template-builder'),
  analytics: all('/features/analytics-and-reports', '/en/features/analytics-and-reports'),
  api: all('/features/api-and-webhooks', '/en/features/api-and-webhooks'),
} satisfies Record<string, Paths>;

export const solutionPaths = {
  ecommerce: all('/solutions/ecommerce', '/en/solutions/ecommerce'),
  retail: all('/solutions/retail', '/en/solutions/retail'),
  health: all('/solutions/healthcare-and-clinics', '/en/solutions/healthcare-and-clinics'),
  education: all('/solutions/education', '/en/solutions/education'),
  travel: all('/solutions/travel-and-hotels', '/en/solutions/travel-and-hotels'),
  realestate: all('/solutions/real-estate', '/en/solutions/real-estate'),
  services: all('/solutions/service-businesses', '/en/solutions/service-businesses'),
} satisfies Record<string, Paths>;

/** Public Market pages, one per extension or package (server/market-pages.mjs). */
export const marketPaths: Record<string, Paths> = Object.fromEntries(
  Object.keys(MARKET_PAGES).map((slug) => [slug, all(`/market/${slug}`, `/en/market/${slug}`)]));

/** Blog posts live at /blog/<file-name> (TR) and /en/blog/<file-name> (EN). */
export const blogBase: Record<CoreLang, string> = { tr: '/blog', en: '/en/blog' };

export const landingPaths = [
  '/lp/whatsapp-business-api',
  '/lp/whatsapp-bulk-messaging',
  '/lp/whatsapp-chatbot',
  '/lp/whatsapp-crm',
] as const;

/** Links into the panel; each carries the page's language (?lang=), which the panel opens in. */
export const appUrls = (lang: Lang) => ({
  signup: panelUrl('/signup', lang) as string,
  login: panelUrl('/login', lang) as string,
  /** Opening a support ticket (apps/web/src/app/(panel)/support/new). */
  ticket: panelUrl('/support/new', lang) as string,
});
