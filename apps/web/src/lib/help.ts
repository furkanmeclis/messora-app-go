import type { Locale } from '@/i18n/config';
import { localizedSiteLink, SITE_URL } from './auth/contracts.ts';

/** Messora's help center (apps/website/src/pages/help). */
export const HELP_CENTER_URL = `${SITE_URL}/help`;

/**
 * Articles of messora.tech/help the panel links to; the same English slug
 * in both languages (apps/website/src/content/help/<lang>/<slug>.md).
 * scripts/check-links.mjs checks every one against the built site.
 */
export const HELP_ARTICLES = [
    'getting-started',
    'connect-whatsapp',
    'phone-numbers-and-display-name',
    'team-inbox',
    'automatic-replies',
    'contacts-and-import',
    'message-templates',
    'campaigns',
    'automations',
    'offers',
    'media-library',
    'ai-agents',
    'ai-assistant',
    'ai-knowledge-base',
    'settings-tour',
    'roles-and-permissions',
    'notifications',
    'search-command-palette',
    'support-and-feedback',
    'api-keys-and-webhooks',
    'mcp-connected-apps',
    'account-security',
    'billing-and-plans',
    'data-deletion-kvkk',
    'company-data-requests',
    'referral-programme',
] as const;

export type HelpArticle = (typeof HELP_ARTICLES)[number];

/**
 * The help center (the platform's help address, `branding.help_url`) or
 * one of its articles, in the screen's language. Articles exist only in
 * Messora's own help center: another address (a white-label brand's) is
 * linked as it is, without the article. Empty without a help center.
 */
export function helpLink(
    base: string,
    locale: Locale,
    article?: HelpArticle,
): string {
    if (!base) return '';
    const root = base.replace(/\/+$/, '');
    const own = root === HELP_CENTER_URL || root === `${SITE_URL}/en/help`;
    const url = own && article ? `${HELP_CENTER_URL}/${article}` : root;
    return localizedSiteLink(own && !article ? HELP_CENTER_URL : url, locale);
}
