/**
 * The settings area's own navigation: groups and pages,
 * who sees each (permission, plan feature), and the old addresses that
 * now live under /settings. Pure: unit-tested. Texts: settingsNav.*.
 */
import {
    extensionShown,
    MODULE_FEATURE,
    planHas,
    type GatedFeature,
} from './feature-gates.ts';

export type SettingsGroup =
    | 'company'
    | 'plan'
    | 'whatsapp'
    | 'messaging'
    | 'ai'
    | 'integrations'
    | 'records';

export type SettingsItem = {
    /** Also the key of MODULE_FEATURE when the page is plan-gated. */
    id: string;
    group: SettingsGroup;
    href: string;
    permission?: string;
    /**
     * Without the feature the page is hidden from the rail (true) instead
     * of showing a lock (false, the default).
     */
    hideWhenLocked?: boolean;
    /** Only the exact path is this page (not its sub-paths). */
    exact?: boolean;
    /** Shown only while this built-in Market extension is installed. */
    extension?: string;
    /** Not in the command palette (it cannot tell whether the page shows). */
    notInPalette?: boolean;
};

export const SETTINGS_GROUPS: SettingsGroup[] = [
    'company',
    'plan',
    'whatsapp',
    'messaging',
    'ai',
    'integrations',
    'records',
];

export const SETTINGS_ITEMS: SettingsItem[] = [
    {
        id: 'general',
        group: 'company',
        href: '/settings',
        permission: 'settings.read',
        exact: true,
    },
    {
        id: 'team',
        group: 'company',
        href: '/settings/team',
        permission: 'users.manage',
    },
    {
        id: 'notifications',
        group: 'company',
        href: '/settings/notifications',
        permission: 'settings.read',
    },
    {
        id: 'email',
        group: 'company',
        href: '/settings/email',
        permission: 'settings.read',
        hideWhenLocked: true,
    },
    {
        id: 'plan',
        group: 'plan',
        href: '/settings/plan',
        permission: 'settings.read',
    },
    {
        id: 'billing',
        group: 'plan',
        href: '/settings/billing',
        permission: 'settings.read',
    },
    {
        id: 'referrals',
        group: 'plan',
        href: '/settings/referrals',
        permission: 'settings.read',
        extension: 'referrals',
        notInPalette: true,
    },
    {
        id: 'phone-numbers',
        group: 'whatsapp',
        href: '/settings/phone-numbers',
        permission: 'channels.read',
    },
    {
        id: 'meta',
        group: 'whatsapp',
        href: '/settings/meta',
        permission: 'channels.manage',
    },
    {
        id: 'meta-rates',
        group: 'whatsapp',
        href: '/settings/meta-rates',
        permission: 'settings.read',
    },
    {
        id: 'quick-replies',
        group: 'messaging',
        href: '/settings/quick-replies',
        permission: 'quick_replies.read',
    },
    {
        id: 'consent',
        group: 'messaging',
        href: '/settings/consent',
        permission: 'settings.read',
    },
    {
        id: 'quiet-hours',
        group: 'messaging',
        href: '/settings/quiet-hours',
        permission: 'settings.read',
    },
    {
        id: 'auto-replies',
        group: 'messaging',
        href: '/settings/auto-replies',
        permission: 'settings.read',
    },
    {
        id: 'campaign-protection',
        group: 'messaging',
        href: '/settings/campaign-protection',
        permission: 'settings.read',
    },
    {
        id: 'template-defaults',
        group: 'messaging',
        href: '/settings/template-defaults',
        permission: 'settings.read',
    },
    {
        id: 'approvals',
        group: 'messaging',
        href: '/settings/approvals',
        permission: 'approvals.manage',
    },
    {
        id: 'iys',
        group: 'messaging',
        href: '/settings/iys',
        permission: 'iys.read',
        extension: 'iys',
    },
    {
        id: 'ai-settings',
        group: 'ai',
        href: '/settings/ai',
        permission: 'ai.read',
        exact: true,
    },
    {
        id: 'ai-usage',
        group: 'ai',
        href: '/settings/ai/usage',
        permission: 'ai.read',
    },
    {
        id: 'api-keys',
        group: 'integrations',
        href: '/settings/api-keys',
        permission: 'api_keys.manage',
        extension: 'public-api',
    },
    {
        id: 'webhooks',
        group: 'integrations',
        href: '/settings/webhooks',
        permission: 'webhooks.manage',
        extension: 'webhooks',
    },
    // Connected AI clients (MCP): every member sees their own.
    {
        id: 'mcp',
        group: 'integrations',
        href: '/settings/connected-apps',
        extension: 'mcp',
    },
    {
        id: 'audit-log',
        group: 'records',
        href: '/settings/audit-log',
        permission: 'audit.read',
    },
    {
        id: 'failed-jobs',
        group: 'records',
        href: '/settings/failed-jobs',
        permission: 'settings.read',
    },
    {
        id: 'privacy',
        group: 'records',
        href: '/settings/privacy',
        permission: 'privacy.manage',
    },
];

type MeLike = {
    permissions: readonly string[];
    tenant?: {
        plan?: {
            features: readonly string[];
            /** The built-in extensions' states (absent: no extension
             * system, every page shows). */
            extensions?: Readonly<Record<string, string>>;
        } | null;
    } | null;
};

/** What the /me states map leaves out: the panel passes whether they are
 * on (settingsNavFor's installed). referrals is the invite programme. */
const LISTED_BY_INSTALL: ReadonlySet<string> = new Set(['iys', 'referrals']);

function itemShown(
    i: SettingsItem,
    states: Readonly<Record<string, string>> | null | undefined,
    installed: readonly string[],
): boolean {
    if (i.extension && LISTED_BY_INSTALL.has(i.extension))
        return installed.includes(i.extension);
    return extensionShown(i.extension, states);
}

export type VisibleSettingsItem = SettingsItem & { locked?: GatedFeature };

/**
 * The rail for this person: permitted pages, locks, hidden packs. Pages of
 * an extension show only while it is installed (installed: extension
 * keys; unknown = hidden).
 */
export function settingsNavFor(
    me: MeLike,
    installed: readonly string[] = [],
): {
    group: SettingsGroup;
    items: VisibleSettingsItem[];
}[] {
    const items: VisibleSettingsItem[] = [];
    for (const i of SETTINGS_ITEMS) {
        if (i.permission && !me.permissions.includes(i.permission)) continue;
        if (!itemShown(i, me.tenant?.plan?.extensions, installed)) continue;
        const f = MODULE_FEATURE[i.id];
        const locked = f && !planHas(me, f) ? f : undefined;
        if (locked && i.hideWhenLocked) continue;
        items.push(locked ? { ...i, locked } : i);
    }
    return SETTINGS_GROUPS.map((group) => ({
        group,
        items: items.filter((i) => i.group === group),
    })).filter((g) => g.items.length > 0);
}

/** The rail item a path belongs to (most specific wins). */
export function activeSettingsItem(
    pathname: string,
    items: readonly SettingsItem[] = SETTINGS_ITEMS,
): SettingsItem | undefined {
    return items
        .filter((i) =>
            i.exact
                ? pathname === i.href
                : pathname === i.href || pathname.startsWith(`${i.href}/`),
        )
        .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Old addresses → where the page lives now (a hash names a section). */
export const LEGACY_SETTINGS_PATHS: [from: string, to: string][] = [
    ['/users', '/settings/team'],
    ['/api-keys', '/settings/api-keys'],
    ['/audit', '/settings/audit-log'],
    ['/channels', '/settings/phone-numbers'],
    ['/system/failed-jobs', '/settings/failed-jobs'],
    ['/settings/regional', '/settings#regional'],
    ['/settings/security', '/settings#security'],
    ['/settings/library', '/library'],
    ['/settings/ai/providers', '/settings/ai'],
    ['/settings/ai/models', '/settings/ai'],
];

/** Where an old address now lives (sub-paths kept), or null. */
export function legacySettingsRedirect(pathname: string): string | null {
    for (const [from, to] of LEGACY_SETTINGS_PATHS) {
        if (pathname === from || pathname === `${from}/`) return to;
        if (pathname.startsWith(`${from}/`))
            return to + pathname.slice(from.length);
    }
    return null;
}

/** Settings pages the command palette lists for these permissions. A page
 * without a permission (Connected apps) is open to every member; a page
 * of an extension only while it is installed. */
export function paletteSettings(
    permissions: readonly string[],
    extensions?: Readonly<Record<string, string>> | null,
): SettingsItem[] {
    return SETTINGS_ITEMS.filter(
        (i) =>
            !i.notInPalette &&
            (!i.permission || permissions.includes(i.permission)) &&
            (LISTED_BY_INSTALL.has(i.extension ?? '') ||
                extensionShown(i.extension, extensions)),
    );
}
