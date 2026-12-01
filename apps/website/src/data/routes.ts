// Every static page with its Turkish and English path. Every public path is
// English (owner decision): Turkish pages live at the
// root and English ones under /en with the same slug. Old Turkish paths
// answer 301 (server/redirects.mjs). Keys pair the
// languages for hreflang and the language switcher. Feature, solution,
// legal and blog paths are derived from their data in src/lib/pages.ts.
import type { Lang } from './types';

export const staticRoutes = {
  home: { tr: '/', en: '/en' },
  features: { tr: '/features', en: '/en/features' },
  solutions: { tr: '/solutions', en: '/en/solutions' },
  pricing: { tr: '/pricing', en: '/en/pricing' },
  security: { tr: '/security', en: '/en/security' },
  guide: { tr: '/what-is-whatsapp-business-api', en: '/en/what-is-whatsapp-business-api' },
  resources: { tr: '/resources', en: '/en/resources' },
  about: { tr: '/about', en: '/en/about' },
  contact: { tr: '/contact', en: '/en/contact' },
  demo: { tr: '/demo', en: '/en/demo' },
  faq: { tr: '/faq', en: '/en/faq' },
  partners: { tr: '/partners', en: '/en/partners' },
  providers: { tr: '/provider-programme', en: '/en/provider-programme' },
  legal: { tr: '/legal', en: '/en/legal' },
  dataRequest: { tr: '/data-request', en: '/en/data-request' },
  status: { tr: '/status', en: '/en/status' },
  help: { tr: '/help', en: '/en/help' },
} as const satisfies Record<string, Record<Lang, string>>;

export type StaticKey = keyof typeof staticRoutes;

/** Legal documents: key → localized path. Markdown lives in src/content/legal/<lang>/<key>.md */
export const legalRoutes = {
  kvkk: { tr: '/legal/kvkk-notice', en: '/en/legal/kvkk-notice' },
  privacy: { tr: '/legal/privacy-policy', en: '/en/legal/privacy-policy' },
  cookies: { tr: '/legal/cookie-policy', en: '/en/legal/cookie-policy' },
  terms: { tr: '/legal/terms', en: '/en/legal/terms' },
  'distance-sales': { tr: '/legal/distance-sales-agreement', en: '/en/legal/distance-sales-agreement' },
  'pre-information': { tr: '/legal/pre-information-form', en: '/en/legal/pre-information-form' },
  refund: { tr: '/legal/cancellation-refund', en: '/en/legal/cancellation-refund' },
  delivery: { tr: '/legal/service-delivery', en: '/en/legal/service-delivery' },
  dpa: { tr: '/legal/dpa', en: '/en/legal/dpa' },
  subprocessors: { tr: '/legal/subprocessors', en: '/en/legal/subprocessors' },
} as const satisfies Record<string, Record<Lang, string>>;

export type LegalKey = keyof typeof legalRoutes;

export const featurePaths = {
  inbox: { tr: '/features/team-inbox', en: '/en/features/team-inbox' },
  campaigns: { tr: '/features/campaigns', en: '/en/features/campaigns' },
  ai: { tr: '/features/ai-agents', en: '/en/features/ai-agents' },
  automations: { tr: '/features/automations', en: '/en/features/automations' },
  templates: { tr: '/features/template-builder', en: '/en/features/template-builder' },
  analytics: { tr: '/features/analytics-and-reports', en: '/en/features/analytics-and-reports' },
  api: { tr: '/features/api-and-webhooks', en: '/en/features/api-and-webhooks' },
} as const;

export const solutionPaths = {
  ecommerce: { tr: '/solutions/ecommerce', en: '/en/solutions/ecommerce' },
  retail: { tr: '/solutions/retail', en: '/en/solutions/retail' },
  health: { tr: '/solutions/healthcare-and-clinics', en: '/en/solutions/healthcare-and-clinics' },
  education: { tr: '/solutions/education', en: '/en/solutions/education' },
  travel: { tr: '/solutions/travel-and-hotels', en: '/en/solutions/travel-and-hotels' },
  realestate: { tr: '/solutions/real-estate', en: '/en/solutions/real-estate' },
  services: { tr: '/solutions/service-businesses', en: '/en/solutions/service-businesses' },
} as const;

/** Blog posts live at /blog/<file-name> (TR) and /en/blog/<file-name> (EN). */
export const blogBase = { tr: '/blog', en: '/en/blog' } as const;

export const landingPaths = [
  '/lp/whatsapp-business-api',
  '/lp/whatsapp-bulk-messaging',
  '/lp/whatsapp-chatbot',
  '/lp/whatsapp-crm',
] as const;

export const appUrls = {
  signup: 'https://app.messora.tech/signup',
  login: 'https://app.messora.tech/login',
};
