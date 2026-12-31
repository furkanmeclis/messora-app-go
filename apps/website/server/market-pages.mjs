// The public Market pages (/market/<slug>), shared by the build and the
// server: which page shows an extension. The parts of a package (MCP's tool
// packs, the Departments add-ons) and the ready automations are shown on one
// page each, under the anchor #<key>. src/scripts/market.test.ts checks this
// list against the extensions registry (extensions/ at the repository root).
import { prefix, panelUrl } from './i18n.mjs';

/** Page slug → the extensions on it, the one that gives the page its name first. */
export const MARKET_PAGES = {
  'ai-agents': ['ai-agents', 'ai-knowledge'],
  mcp: ['mcp', 'ai-assistant', 'mcp-contacts', 'mcp-inbox', 'mcp-messaging', 'mcp-templates', 'mcp-campaigns', 'mcp-automations', 'mcp-departments', 'mcp-tickets', 'mcp-ai-profiles', 'mcp-library', 'mcp-webhooks'],
  departments: ['departments', 'departments-tickets', 'departments-sla', 'departments-notes'],
  woocommerce: ['woocommerce'],
  'ecommerce-starter': ['ecommerce-starter'],
  'ready-automations': ['automation-welcome', 'automation-outside-hours', 'automation-ai-reply', 'automation-handoff', 'automation-follow-up', 'automation-window-reminder', 'automation-campaign-follow-up', 'automation-positive', 'automation-negative', 'automation-collect-info', 'automation-silent', 'automation-unsubscribe'],
  'public-api': ['public-api'],
  webhooks: ['webhooks'],
  iys: ['iys'],
  clickfix: ['clickfix'],
};

const PAGE_OF = new Map(Object.entries(MARKET_PAGES).flatMap(([slug, keys]) => keys.map((k) => [k, slug])));

export const marketHome = (lang) => `${prefix(lang)}/market`;
/** An extension's public page; the panel's Market for one the site does not show yet. */
export function marketUrl(key, lang) {
  const slug = PAGE_OF.get(key);
  if (!slug) return panelUrl(`/market/${key}`, lang);
  return `${marketHome(lang)}/${slug}${slug === key ? '' : `#${key}`}`;
}
