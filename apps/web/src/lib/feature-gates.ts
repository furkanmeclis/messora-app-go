/**
 * Plan-gated modules: the single mapping from a module of
 * the panel (a sidebar item, a settings page) to the plan feature it needs,
 * and what the feature intro shows. Data-driven: a new pack (MCP, the AI
 * assistant) adds a row here and a nav item naming it. Pure: unit-tested.
 */

/** Plan features (docs/ENTITLEMENTS.md) plus packs not sold yet. */
export type GatedFeature =
    | 'public_api'
    | 'webhooks'
    | 'ai_agents'
    | 'custom_smtp'
    | 'custom_domain'
    | 'mcp_server'
    | 'ai_assistant';

export type FeatureIntro = {
    feature: GatedFeature;
    /** lucide icon name, resolved by the component. */
    icon: 'code' | 'webhook' | 'bot' | 'mail' | 'globe' | 'plug' | 'sparkles';
    /** "Learn more" on the website, per language (English paths). */
    learnMore: { tr: string; en: string };
};

/** What each gated feature's intro shows (texts: gates.<feature>.*). */
export const FEATURE_INTROS: Record<GatedFeature, FeatureIntro> = {
    public_api: {
        feature: 'public_api',
        icon: 'code',
        learnMore: {
            tr: 'https://messora.tech/features/api-and-webhooks',
            en: 'https://messora.tech/en/features/api-and-webhooks',
        },
    },
    webhooks: {
        feature: 'webhooks',
        icon: 'webhook',
        learnMore: {
            tr: 'https://messora.tech/features/api-and-webhooks',
            en: 'https://messora.tech/en/features/api-and-webhooks',
        },
    },
    ai_agents: {
        feature: 'ai_agents',
        icon: 'bot',
        learnMore: {
            tr: 'https://messora.tech/features/ai-agents',
            en: 'https://messora.tech/en/features/ai-agents',
        },
    },
    custom_smtp: {
        feature: 'custom_smtp',
        icon: 'mail',
        learnMore: {
            tr: 'https://messora.tech/pricing',
            en: 'https://messora.tech/en/pricing',
        },
    },
    custom_domain: {
        feature: 'custom_domain',
        icon: 'globe',
        learnMore: {
            tr: 'https://messora.tech/pricing',
            en: 'https://messora.tech/en/pricing',
        },
    },
    mcp_server: {
        feature: 'mcp_server',
        icon: 'plug',
        learnMore: {
            tr: 'https://messora.tech/features',
            en: 'https://messora.tech/en/features',
        },
    },
    ai_assistant: {
        feature: 'ai_assistant',
        icon: 'sparkles',
        learnMore: {
            tr: 'https://messora.tech/features',
            en: 'https://messora.tech/en/features',
        },
    },
};

/**
 * Module → the feature it needs. Keys are nav item ids (lib/navigation.ts)
 * and settings page ids (lib/settings-nav.ts); one table for both, so the
 * sidebar lock, the settings rail and the locked page agree.
 */
export const MODULE_FEATURE: Record<string, GatedFeature> = {
    'api-keys': 'public_api',
    webhooks: 'webhooks',
    'ai-profiles': 'ai_agents',
    email: 'custom_smtp',
    mcp: 'mcp_server',
    'ai-assistant': 'ai_assistant',
};

/**
 * Features that became built-in Market extensions (modules as extensions),
 * mirroring entitlements.ExtensionOf on the backend: on a catalogue plan
 * the feature is on exactly when its extension is installed and active.
 * The MCP packs insights, market and support come with mcp.
 */
export const EXTENSION_OF: Readonly<Record<string, string>> = {
    public_api: 'public-api',
    webhooks: 'webhooks',
    ai_agents: 'ai-agents',
    mcp_server: 'mcp',
    mcp_insights: 'mcp',
    mcp_market: 'mcp',
    mcp_support: 'mcp',
    ai_assistant: 'ai-assistant',
    mcp_contacts: 'mcp-contacts',
    mcp_inbox: 'mcp-inbox',
    mcp_messaging: 'mcp-messaging',
    mcp_templates: 'mcp-templates',
    mcp_campaigns: 'mcp-campaigns',
    mcp_automations: 'mcp-automations',
    mcp_webhooks: 'mcp-webhooks',
    mcp_library: 'mcp-library',
    mcp_ai_profiles: 'mcp-ai-profiles',
};

/** The Market extension a feature became, or null. */
export function extensionOf(feature: string | undefined): string | null {
    if (!feature) return null;
    return Object.hasOwn(EXTENSION_OF, feature)
        ? (EXTENSION_OF[feature] ?? null)
        : null;
}

/** Extension states of an extension that is not installed in the
 * workspace. not_entitled is installed but not given by the plan or a
 * right: its pages show, locked, with the way out (the Market). */
const NOT_INSTALLED: ReadonlySet<string> = new Set(['not_installed']);

/**
 * Whether a page of extension key shows in the menus: while the extension
 * is installed (active, paused, waiting for a requirement, or not given
 * by the plan: then the page shows locked). Without a
 * key or without states (no extension system) it shows.
 */
export function extensionShown(
    key: string | undefined,
    states?: Readonly<Record<string, string>> | null,
): boolean {
    if (!key || !states) return true;
    const s = states[key];
    return s !== undefined && !NOT_INSTALLED.has(s);
}

/** Whether extension key is active (usable) in the workspace. Without
 * states (no extension system) it is. */
export function extensionActive(
    key: string,
    states?: Readonly<Record<string, string>> | null,
): boolean {
    if (!states) return true;
    return states[key] === 'active';
}

/** The Market page of extension key. */
export function marketHref(key: string): string {
    return `/market/${key}`;
}

/** The Market page that installs feature's extension, or null. */
export function marketHrefFor(feature: string | undefined): string | null {
    const key = extensionOf(feature);
    return key ? marketHref(key) : null;
}

/** What a locked module offers: the Market for a moved feature, else the
 * plan page (the same path as lib/plan's PLAN_PAGE). */
export type Lock = {
    market: boolean;
    href: string;
    /** The button's message key. */
    label: string;
    /** The explanation's message key (the banner over existing data). */
    text: string;
};

const LOCK_BY_STATE: Readonly<Record<string, string>> = {
    not_installed: 'install',
    not_entitled: 'get',
    paused: 'resume',
    requires_inactive: 'open',
};

/**
 * The way out of a locked module. A feature that became a Market
 * extension points to its Market page with a text for the extension's
 * state in the workspace (states: /me tenant.plan.extensions; unknown
 * means not installed, a locked but "active" one is not given by the
 * plan; inPlan: whether the workspace's catalogue plan includes it). The
 * other features keep "Upgrade plan".
 */
export function lockFor(
    feature: string,
    states?: Readonly<Record<string, string>> | null,
    inPlan = true,
): Lock {
    const key = extensionOf(feature);
    if (!key)
        return {
            market: false,
            href: '/settings/plan',
            label: 'gates.upgrade',
            text: 'gates.existing',
        };
    const known = states?.[key] ?? 'not_installed';
    // Not installed and not in the plan: "install it" would mislead.
    const raw = known === 'not_installed' && !inPlan ? 'not_entitled' : known;
    const state = Object.hasOwn(LOCK_BY_STATE, raw) ? raw : 'not_entitled';
    return {
        market: true,
        href: marketHref(key),
        label: `gates.market.${LOCK_BY_STATE[state]}`,
        text: `gates.market.${state}`,
    };
}

type MeLike = {
    tenant?: { plan?: { features: readonly string[] } | null } | null;
};

/**
 * Whether the plan includes feature. Without plan information (older
 * API, platform host) nothing is locked: the API decides anyway.
 */
export function planHas(me: MeLike, feature: GatedFeature): boolean {
    const plan = me.tenant?.plan;
    if (!plan) return true;
    return plan.features.includes(feature);
}

/** The feature a module needs and the plan lacks, or null. */
export function lockOf(me: MeLike, moduleId: string): GatedFeature | null {
    const f = MODULE_FEATURE[moduleId];
    if (!f) return null;
    return planHas(me, f) ? null : f;
}

/** Locks of many modules at once (id → feature), for the client. */
export function locksFor(
    me: MeLike,
    moduleIds: readonly string[],
): Record<string, GatedFeature> {
    const out: Record<string, GatedFeature> = {};
    for (const id of moduleIds) {
        const f = lockOf(me, id);
        if (f) out[id] = f;
    }
    return out;
}

/**
 * How a feature stands on the plan page: 'on'; 'available' when the plan
 * includes it but its Market extension is not active in the workspace
 * (GET /plan reports only what is active); 'off' when the plan lacks it.
 * included: the current plan's switches in the catalogue.
 */
export function featureStanding(
    feature: string,
    on: boolean | undefined,
    included?: Readonly<Partial<Record<string, boolean>>> | null,
    states?: Readonly<Record<string, string>> | null,
): 'on' | 'available' | 'off' {
    if (on) return 'on';
    const key = extensionOf(feature);
    if (!key || !included?.[feature] || states?.[key] === 'not_entitled')
        return 'off';
    return 'available';
}

type CatalogPlanLike = {
    key: string;
    name_tr: string;
    name_en: string;
    /** The catalogue's feature switches (missing = not included). */
    features: Partial<Record<string, boolean>>;
    sort_order?: number;
    /** The workspace's own plan. */
    current?: boolean;
};

/** The plans of the catalogue that include feature, in order; never the
 * workspace's own plan (a locked module it "includes" needs the Market). */
export function plansWith(
    plans: readonly CatalogPlanLike[],
    feature: GatedFeature,
    locale: string,
): { key: string; name: string }[] {
    return [...plans]
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .filter((p) => p.features[feature] === true && !p.current)
        .map((p) => ({
            key: p.key,
            name: locale.startsWith('tr') ? p.name_tr : p.name_en,
        }));
}

/** The website link of a feature in the panel language. */
export function learnMoreUrl(feature: GatedFeature, locale: string): string {
    const l = FEATURE_INTROS[feature].learnMore;
    return locale.startsWith('tr') ? l.tr : l.en;
}
