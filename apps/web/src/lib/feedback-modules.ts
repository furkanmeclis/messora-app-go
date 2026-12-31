import type { MessageKey, Translate } from '@/i18n/translate';

/**
 * The modules people answer about (internal/modules/feedback/modules.go), by
 * the names of the menu: a renamed section is renamed here too.
 */
const NAMES: Record<string, MessageKey | { brand: string }> = {
    inbox: 'nav.inbox',
    contacts: 'nav.contacts',
    campaigns: 'nav.campaigns',
    templates: 'nav.templates',
    automations: 'nav.automations',
    library: 'nav.library',
    'ai-assistant': 'nav.assistant',
    'ai-agents': 'nav.aiProfiles',
    'ai-knowledge': 'nav.knowledge',
    departments: 'nav.departments',
    tickets: 'nav.tickets',
    'public-api': 'nav.apiKeys',
    webhooks: 'nav.webhooks',
    mcp: { brand: 'MCP' },
    iys: { brand: 'İYS' },
    woocommerce: { brand: 'WooCommerce' },
    clickfix: { brand: 'ClickFix' },
    twenty: { brand: 'Twenty CRM' },
    'easytrade-crm': { brand: 'EasyTrade CRM' },
};

export const MODULE_KEYS = Object.keys(NAMES);

/** A module's name in the reader's language; null is Messora as a whole. */
export function moduleName(t: Translate, key: string | null): string {
    if (key === null) return t('feedback.admin.answers.whole');
    const n = NAMES[key];
    if (!n) return key;
    return typeof n === 'string' ? t(n) : n.brand;
}

/** A question with the module's name in it. */
export function questionText(
    t: Translate,
    text: string,
    module: string | null,
): string {
    return module === null
        ? text
        : text.replaceAll('{module}', moduleName(t, module));
}
