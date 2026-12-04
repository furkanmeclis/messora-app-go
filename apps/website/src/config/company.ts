// ─────────────────────────────────────────────────────────────────────────
// COMPANY DETAILS
//
// The legal entity's details are entered in the platform admin (Settings →
// Billing) and read from the public API: src/lib/company.ts at build time,
// server/live-pages.mjs while the site runs, rendered by
// server/company-core.mjs. A field that is not set shows as a visible
// placeholder (e.g. "[Şirket unvanı]") in the legal texts and on the data
// request page; the footer and the company card leave it out.
//
// This file adds the site's own tokens, which do not change with the entity.
// ─────────────────────────────────────────────────────────────────────────
import type { Lang } from '../data/types';
// @ts-ignore plain ES module shared with the server
import { prefix } from '../../server/i18n.mjs';
// @ts-ignore plain ES module shared with the server
import { FIELDS, emptyCompany, field } from '../../server/company-core.mjs';

// The address for data protection requests (the support inbox records them).
export const PRIVACY_EMAIL = 'kvkk@messora.tech';

const link = (path: string) => `<a href="${path || '/'}">messora.tech${path}</a>`;
const fixed: Record<string, (lang: Lang) => string> = {
  marka: () => 'Messora',
  web: () => link(''),
  // No public e-mail address: people write through the contact form. The
  // {{eposta}} token of the legal texts therefore renders the form's address.
  eposta: (lang) => link(`${prefix(lang)}/contact`),
  basvuruUrl: (lang) => link(`${prefix(lang)}/data-request`),
  kvkkEposta: () => `<a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a>`,
};

/**
 * HTML for a {{token}} of a Markdown text, or null for an unknown one. The
 * entity's fields get a placeholder here; fillCompany puts the values in after
 * Markdown is rendered, so that a value is never read as Markdown.
 */
export function tokenHtml(key: string, lang: Lang): string | null {
  if (Object.hasOwn(fixed, key)) return fixed[key](lang);
  if (Object.hasOwn(FIELDS, key)) return field(emptyCompany(), key, lang);
  return null;
}
