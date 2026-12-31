import {
    BadgeCheck,
    BellRing,
    Bot,
    Bug,
    Building2,
    ChartNoAxesCombined,
    Coins,
    CreditCard,
    DollarSign,
    FileText,
    Gauge,
    Gem,
    Handshake,
    HeartPulse,
    Image as ImageIcon,
    KeyRound,
    Landmark,
    LifeBuoy,
    LockKeyhole,
    LogIn,
    Megaphone,
    MessageSquareHeart,
    MessageSquareText,
    MessagesSquare,
    Palette,
    Plug,
    Puzzle,
    RadioTower,
    Repeat,
    ScrollText,
    SearchCheck,
    Settings,
    ShieldAlert,
    ShieldCheck,
    SlidersHorizontal,
    Siren,
    Smartphone,
    Sparkles,
    Tags,
    Ticket,
    TrendingUp,
    UserPlus,
    Users,
    Workflow,
    type LucideIcon,
    UserRound,
} from 'lucide-react';
import type { MessageKey } from '@/i18n/translate';

/**
 * The platform admin panel's navigation: one list for the sidebar, the
 * breadcrumbs (section › item › tab), the page tabs, the "G then a key"
 * shortcuts and the Platform settings sub-navigation. New pages add an
 * item or a tab here (and nowhere else).
 */
export type NavTab = {
    href: string;
    label: MessageKey;
    /** G then this key opens the tab. */
    goKey?: string;
};

export type NavItem = {
    href: string;
    label: MessageKey;
    icon: LucideIcon;
    /** G then this key opens the page. */
    goKey?: string;
    /** Shown only when the admin's capabilities say so. */
    when?: 'techProvider';
    /**
     * Tabs under the page title, the item's own address first. A tab may
     * live outside the item's address (Collections → /card-payments).
     */
    pages?: NavTab[];
};

export type NavGroup = { id: string; label: MessageKey; items: NavItem[] };

export const NAV: NavGroup[] = [
    {
        id: 'today',
        label: 'platform.nav.sections.today',
        items: [
            {
                href: '/',
                label: 'platform.nav.overview',
                icon: Gauge,
                goKey: 'o',
            },
        ],
    },
    {
        id: 'customers',
        label: 'platform.nav.sections.customers',
        items: [
            {
                href: '/tenants',
                label: 'platform.nav.tenants',
                icon: Building2,
                goKey: 't',
            },
            {
                href: '/users',
                label: 'platform.nav.users',
                icon: Users,
                goKey: 'u',
            },
            {
                href: '/onboardings',
                label: 'admin.nav.onboardings',
                icon: Workflow,
                when: 'techProvider',
            },
            {
                href: '/providers',
                label: 'partners.admin.nav',
                icon: Handshake,
                pages: [
                    {
                        href: '/providers',
                        label: 'provider.admin.active.tab',
                    },
                    {
                        href: '/providers/applications',
                        label: 'provider.admin.applications',
                    },
                    {
                        href: '/providers/report',
                        label: 'provider.admin.report',
                    },
                ],
            },
        ],
    },
    {
        id: 'support',
        label: 'platform.nav.sections.support',
        items: [
            {
                href: '/tickets',
                label: 'support.admin.nav.tickets',
                icon: MessagesSquare,
                goKey: 'k',
            },
            {
                href: '/feedback',
                label: 'support.admin.nav.feedback',
                icon: MessageSquareHeart,
                pages: [
                    { href: '/feedback', label: 'feedback.admin.tabs.quick' },
                    {
                        href: '/feedback/answers',
                        label: 'feedback.admin.tabs.answers',
                    },
                    {
                        href: '/feedback/publications',
                        label: 'feedback.admin.tabs.publications',
                    },
                    {
                        href: '/feedback/settings',
                        label: 'feedback.admin.tabs.settings',
                    },
                ],
            },
            {
                href: '/data-requests',
                label: 'platform.nav.privacy',
                icon: LockKeyhole,
                pages: [
                    { href: '/data-requests', label: 'privacy.admin.nav' },
                    {
                        href: '/account-deletions',
                        label: 'privacy.accounts.nav',
                    },
                    {
                        href: '/workspace-deletions',
                        label: 'privacy.ended.nav',
                    },
                ],
            },
            {
                href: '/support-access',
                label: 'platform.nav.supportAccess',
                icon: LifeBuoy,
            },
        ],
    },
    {
        id: 'revenue',
        label: 'platform.nav.sections.revenue',
        items: [
            {
                href: '/billing',
                label: 'platform.nav.revenueSummary',
                icon: TrendingUp,
                goKey: 'b',
            },
            {
                href: '/subscriptions',
                label: 'billing.admin.nav.subscriptions',
                icon: Repeat,
                pages: [
                    {
                        href: '/subscriptions',
                        label: 'billing.admin.nav.subscriptions',
                    },
                    {
                        href: '/plan-requests',
                        label: 'plans.admin.nav.planRequests',
                        goKey: 'r',
                    },
                ],
            },
            {
                href: '/payments',
                label: 'platform.nav.collections',
                icon: Landmark,
                goKey: 'y',
                pages: [
                    { href: '/payments', label: 'platform.nav.tabs.transfer' },
                    {
                        href: '/card-payments',
                        label: 'platform.nav.tabs.card',
                    },
                    {
                        href: '/paytr/callbacks',
                        label: 'platform.nav.tabs.paytr',
                    },
                ],
            },
            {
                href: '/proformas',
                label: 'platform.nav.documents',
                icon: FileText,
                pages: [
                    {
                        href: '/proformas',
                        label: 'billing.admin.nav.proformas',
                    },
                    {
                        href: '/invoices',
                        label: 'billing.admin.nav.invoices',
                    },
                ],
            },
            {
                href: '/codes',
                label: 'platform.nav.promotions',
                icon: Ticket,
                pages: [
                    { href: '/codes', label: 'codes.admin.nav' },
                    { href: '/referrals', label: 'referrals.admin.nav' },
                ],
            },
        ],
    },
    {
        id: 'growth',
        label: 'platform.nav.sections.growth',
        items: [
            {
                href: '/acquisition',
                label: 'platform.nav.acquisition',
                icon: Megaphone,
                pages: [
                    {
                        href: '/acquisition',
                        label: 'platform.nav.tabs.sources',
                    },
                    {
                        href: '/google/conversions',
                        label: 'google.nav.conversions',
                    },
                ],
            },
            {
                href: '/google/analytics',
                label: 'platform.nav.visitors',
                icon: ChartNoAxesCombined,
            },
            {
                href: '/google/search',
                label: 'google.nav.search',
                icon: SearchCheck,
            },
            {
                href: '/google/tags',
                label: 'google.nav.tags',
                icon: Tags,
            },
            {
                href: '/assistant-usage',
                label: 'assistant.admin.title',
                icon: Bot,
            },
        ],
    },
    {
        id: 'product',
        label: 'platform.nav.sections.product',
        items: [
            {
                href: '/plans',
                label: 'plans.admin.nav.plans',
                icon: Gem,
                goKey: 'p',
            },
            {
                href: '/extensions',
                label: 'market.admin.nav',
                icon: Puzzle,
            },
            {
                href: '/meta-rates',
                label: 'platform.nav.prices',
                icon: Coins,
                pages: [
                    { href: '/meta-rates', label: 'platform.nav.metaRates' },
                    { href: '/ai-prices', label: 'platform.nav.aiPrices' },
                ],
            },
            {
                href: '/mobile/versions',
                label: 'platform.nav.mobileApp',
                icon: Smartphone,
                pages: [
                    {
                        href: '/mobile/versions',
                        label: 'mobileApp.nav.versions',
                    },
                    {
                        href: '/mobile/source-maps',
                        label: 'mobileApp.nav.sourceMaps',
                    },
                ],
            },
        ],
    },
    {
        id: 'health',
        label: 'platform.nav.sections.health',
        items: [
            {
                href: '/system',
                label: 'platform.nav.systemStatus',
                icon: HeartPulse,
                goKey: 'h',
            },
            {
                href: '/errors',
                label: 'ops.nav.errors',
                icon: Bug,
                goKey: 'e',
                pages: [
                    { href: '/errors', label: 'platform.nav.tabs.server' },
                    {
                        href: '/mobile/errors',
                        label: 'platform.nav.tabs.mobile',
                    },
                ],
            },
            {
                href: '/failed-jobs',
                label: 'admin.nav.failedJobs',
                icon: ShieldAlert,
                goKey: 'j',
            },
            {
                href: '/status-incidents',
                label: 'ops.nav.status',
                icon: RadioTower,
            },
            {
                href: '/audit',
                label: 'platform.nav.audit',
                icon: ScrollText,
                goKey: 'a',
            },
            {
                href: '/admin-mcp',
                label: 'platform.nav.mcp',
                icon: Plug,
                pages: [
                    { href: '/admin-mcp', label: 'mcp.gate.title' },
                    { href: '/mcp-connections', label: 'mcp.admin.title' },
                ],
            },
        ],
    },
];

/** Platform settings: the gear at the foot of the sidebar. */
export const SETTINGS_ITEM: NavItem = {
    href: '/settings',
    label: 'platform.nav.settings',
    icon: Settings,
    goKey: 's',
};

/** The admin's own sign-in methods: from the user menu in the header. */
export const ACCOUNT_ITEM: NavItem = {
    href: '/account',
    label: 'signin.admin.accountNav',
    icon: UserRound,
};

/**
 * Platform settings ("Platform ayarları"): its own sub-navigation,
 * PayTR and exchange rates and alerts (the `alerts` slot) included.
 */
export type SettingsGroup = { id: string; label: MessageKey; items: NavItem[] };

export const SETTINGS_NAV: SettingsGroup[] = [
    {
        id: 'access',
        label: 'admin.settings.groups.access',
        items: [
            {
                href: '/settings',
                label: 'admin.settings.nav.general',
                icon: UserPlus,
            },
            {
                href: '/settings/sign-in',
                label: 'signin.admin.nav',
                icon: LogIn,
            },
            {
                href: '/settings/admins',
                label: 'admin.admins.nav',
                icon: ShieldCheck,
            },
        ],
    },
    {
        id: 'messaging',
        label: 'admin.settings.groups.messaging',
        items: [
            {
                href: '/settings/notifications',
                label: 'notifications.platformPage.nav',
                icon: BellRing,
            },
            {
                href: '/settings/answer-reviews',
                label: 'answerReviews.admin.nav',
                icon: MessageSquareText,
            },
            {
                href: '/settings/iys',
                label: 'platform.iys.nav',
                icon: ShieldCheck,
            },
            {
                href: '/settings/tech-provider',
                label: 'platform.nav.techProvider',
                icon: Sparkles,
            },
            {
                href: '/settings/ai',
                label: 'plans.admin.nav.aiKeys',
                icon: KeyRound,
            },
        ],
    },
    {
        id: 'billing',
        label: 'admin.settings.groups.billing',
        items: [
            {
                href: '/settings/billing',
                label: 'billing.admin.nav.settings',
                icon: CreditCard,
            },
            {
                href: '/settings/paytr',
                label: 'cards.admin.nav.paytr',
                icon: BadgeCheck,
            },
            {
                href: '/settings/exchange-rate',
                label: 'platform.nav.fxRate',
                icon: DollarSign,
            },
        ],
    },
    {
        id: 'website',
        label: 'admin.settings.groups.website',
        items: [
            {
                href: '/settings/branding',
                label: 'admin.settings.branding.pageTitle',
                icon: Palette,
            },
            {
                href: '/settings/google',
                label: 'google.nav.settings',
                icon: ChartNoAxesCombined,
            },
        ],
    },
    {
        id: 'platform',
        label: 'admin.settings.groups.platform',
        items: [
            {
                href: '/settings/support',
                label: 'support.admin.nav.settings',
                icon: LifeBuoy,
            },
            {
                href: '/settings/limits',
                label: 'admin.settings.nav.limits',
                icon: SlidersHorizontal,
            },
            {
                href: '/settings/media',
                label: 'admin.settings.nav.media',
                icon: ImageIcon,
            },
        ],
    },
    {
        id: 'alerts',
        label: 'admin.settings.groups.alerts',
        items: [
            {
                href: '/settings/alerts',
                label: 'ops.nav.alerts',
                icon: Siren,
            },
        ],
    },
];

export type NavContext = { techProvider: boolean };

export function visibleItems(items: NavItem[], ctx: NavContext) {
    return items.filter((i) => !i.when || ctx[i.when]);
}

type Hit = { item: NavItem; group: MessageKey; tab?: NavTab };

/** Every page with its section, in order (breadcrumbs, shortcuts). */
export function allItems(ctx: NavContext) {
    const out: Hit[] = [];
    for (const g of NAV)
        for (const item of visibleItems(g.items, ctx))
            out.push({ item, group: g.label });
    out.push({ item: SETTINGS_ITEM, group: 'platform.nav.sections.settings' });
    for (const g of SETTINGS_NAV)
        for (const item of g.items)
            if (item.href !== SETTINGS_ITEM.href)
                out.push({ item, group: 'platform.nav.sections.settings' });
    out.push({ item: ACCOUNT_ITEM, group: 'platform.nav.account' });
    return out;
}

/** The G-key targets: items and tabs that carry a key, in nav order. */
export function goTargets(ctx: NavContext) {
    const out: { href: string; label: MessageKey; goKey: string }[] = [];
    for (const { item } of allItems(ctx)) {
        if (item.goKey)
            out.push({ href: item.href, label: item.label, goKey: item.goKey });
        for (const p of item.pages ?? [])
            if (p.goKey && p.href !== item.href)
                out.push({ href: p.href, label: p.label, goKey: p.goKey });
    }
    return out;
}

const under = (pathname: string, href: string) =>
    href === '/'
        ? pathname === '/'
        : pathname === href || pathname.startsWith(href + '/');

/**
 * The nav item (and its tab) matching pathname: the longest address wins,
 * whether an item's own or one of its tabs.
 */
export function activeItem(pathname: string, ctx: NavContext) {
    let best: Hit | undefined;
    let length = -1;
    for (const e of allItems(ctx)) {
        const hrefs = e.item.pages
            ? e.item.pages.map((p) => ({ href: p.href, tab: p }))
            : [{ href: e.item.href, tab: undefined }];
        for (const { href, tab } of hrefs)
            if (under(pathname, href) && href.length > length) {
                best = { ...e, tab };
                length = href.length;
            }
    }
    return best;
}
