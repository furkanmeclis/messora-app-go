/**
 * The two references this app serves, each with its own document, address,
 * navigation and search: the Messora API at /docs/api and the Partner API
 * (notification providers, docs/PARTNERS.md) at /docs/partner.
 */
export type Section = 'api' | 'partner';

/** The app's base path (next.config.ts); routes below are relative to it. */
export const BASE_PATH = '/docs';

export type SectionInfo = {
    /** The route below the base path: '/api' → /docs/api. */
    route: string;
    /** The API's public document of the section. */
    specPath: string;
    /** The home page's title and description (search engines, previews). */
    title: string;
    description: string;
    /** Titles of the other pages: "<page> · <suffix>". */
    titleSuffix: string;
    /** The tag next to the logo. */
    badge: string;
    /** The sidebar's switch between the references. */
    tab: { title: string; description: string };
};

export const SECTIONS: Record<Section, SectionInfo> = {
    api: {
        route: '/api',
        specPath: '/api/v1/openapi.json',
        title: 'Messora API reference',
        description:
            'Send WhatsApp messages, manage contacts and audiences, run campaigns, work the shared inbox and receive webhooks with the Messora REST API: authentication, rate limits, errors and every operation with code samples.',
        titleSuffix: 'Messora API',
        badge: 'API',
        tab: {
            title: 'API reference',
            description: 'Messages, contacts, campaigns, inbox, webhooks',
        },
    },
    partner: {
        route: '/partner',
        specPath: '/api/v1/partner/openapi.json',
        title: 'Messora Partner API reference',
        description:
            'Send WhatsApp notifications for your own customers from your own number: sub-customers, credits with expiry, credit-checked sending, opt-outs, webhook events and usage reports, with guides and every operation with code samples.',
        titleSuffix: 'Messora Partner API',
        badge: 'Partner API',
        tab: {
            title: 'Partner API',
            description: 'For notification providers',
        },
    },
};

/** The search endpoint of a section (a route below the section). */
export function searchAPI(section: Section): string {
    return `${BASE_PATH}${SECTIONS[section].route}/api/search`;
}

/** The section a path below the base path belongs to. */
export function sectionOf(pathname: string): Section {
    return pathname === '/partner' || pathname.startsWith('/partner/')
        ? 'partner'
        : 'api';
}
