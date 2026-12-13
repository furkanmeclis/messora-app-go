import {
    BadgeCheck,
    Bot,
    BotMessageSquare,
    BellRing,
    ChartNoAxesCombined,
    Bug,
    Building2,
    DollarSign,
    Fingerprint,
    HeartPulse,
    LogIn,
    RadioTower,
    Wallet,
    Webhook,
    Coins,
    Cpu,
    DatabaseZap,
    UserRoundX,
    CreditCard,
    FileCode2,
    FileText,
    Flag,
    Gauge,
    Gem,
    Handshake,
    Gift,
    Image as ImageIcon,
    Inbox,
    KeyRound,
    Landmark,
    LifeBuoy,
    Mail,
    Megaphone,
    MessageSquareHeart,
    MessagesSquare,
    Palette,
    Plug,
    Puzzle,
    ReceiptText,
    Repeat,
    SearchCheck,
    Scale,
    ScrollText,
    Settings,
    ShieldAlert,
    ShieldCheck,
    SlidersHorizontal,
    Smartphone,
    Sparkles,
    Tags,
    Target,
    Ticket,
    TrendingUp,
    UserPlus,
    Users,
    Workflow,
    type LucideIcon,
} from 'lucide-react';
import type { MessageKey } from '@/i18n/translate';

/**
 * The platform admin panel's navigation: one list for the sidebar, the
 * breadcrumbs, the "G then a key" shortcuts and the Platform settings
 * sub-navigation. New pages add an item here (and nowhere else).
 */
export type NavItem = {
    href: string;
    label: MessageKey;
    icon: LucideIcon;
    /** G then this key opens the page. */
    goKey?: string;
    /** Shown only when the admin's capabilities say so. */
    when?: 'techProvider';
    /** Tabs below the page with their own breadcrumb (not a detail). */
    pages?: { href: string; label: MessageKey }[];
};

export type NavGroup = { id: string; label: MessageKey; items: NavItem[] };

export const NAV: NavGroup[] = [
    {
        id: 'operations',
        label: 'platform.nav.operations',
        items: [
            {
                href: '/',
                label: 'platform.nav.overview',
                icon: Gauge,
                goKey: 'o',
            },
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
                href: '/plan-requests',
                label: 'plans.admin.nav.planRequests',
                icon: Inbox,
                goKey: 'r',
            },
            {
                href: '/acquisition',
                label: 'acquisition.nav',
                icon: Megaphone,
            },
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
            },
            {
                href: '/data-requests',
                label: 'privacy.admin.nav',
                icon: DatabaseZap,
            },
            {
                href: '/account-deletions',
                label: 'privacy.accounts.nav',
                icon: UserRoundX,
            },
            {
                href: '/providers',
                label: 'partners.admin.nav',
                icon: Handshake,
                pages: [
                    {
                        href: '/providers/report',
                        label: 'provider.admin.report',
                    },
                ],
            },
            {
                href: '/support',
                label: 'platform.nav.support',
                icon: LifeBuoy,
            },
            {
                href: '/onboardings',
                label: 'admin.nav.onboardings',
                icon: Workflow,
                when: 'techProvider',
            },
            {
                href: '/mcp-connections',
                label: 'mcp.admin.title',
                icon: Plug,
            },
            {
                href: '/admin-mcp',
                label: 'mcp.gate.title',
                icon: BotMessageSquare,
            },
            {
                href: '/assistant-usage',
                label: 'assistant.admin.title',
                icon: Bot,
            },
        ],
    },
    {
        id: 'google',
        label: 'google.nav.group',
        items: [
            {
                href: '/google/analytics',
                label: 'google.nav.analytics',
                icon: ChartNoAxesCombined,
            },
            {
                href: '/google/conversions',
                label: 'google.nav.conversions',
                icon: Target,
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
        ],
    },
    {
        id: 'billing',
        label: 'billing.admin.nav.group',
        items: [
            {
                href: '/billing',
                label: 'billing.admin.nav.overview',
                icon: TrendingUp,
                goKey: 'b',
            },
            {
                href: '/payments',
                label: 'billing.admin.nav.payments',
                icon: Landmark,
                goKey: 'y',
            },
            {
                href: '/subscriptions',
                label: 'billing.admin.nav.subscriptions',
                icon: Repeat,
            },
            {
                href: '/proformas',
                label: 'billing.admin.nav.proformas',
                icon: FileText,
            },
            {
                href: '/invoices',
                label: 'billing.admin.nav.invoices',
                icon: ReceiptText,
            },
            {
                href: '/card-payments',
                label: 'cards.admin.nav.cardPayments',
                icon: Wallet,
            },
            {
                href: '/paytr/callbacks',
                label: 'cards.admin.nav.callbacks',
                icon: Webhook,
            },
            {
                href: '/exchange-rate',
                label: 'cards.admin.nav.fx',
                icon: DollarSign,
            },
            {
                href: '/codes',
                label: 'codes.admin.nav',
                icon: Ticket,
            },
            {
                href: '/referrals',
                label: 'referrals.admin.nav',
                icon: Gift,
            },
        ],
    },
    {
        id: 'catalogue',
        label: 'platform.nav.catalogue',
        items: [
            {
                href: '/plans',
                label: 'plans.admin.nav.plans',
                icon: Gem,
                goKey: 'p',
            },
            {
                href: '/meta-rates',
                label: 'platform.nav.metaRates',
                icon: Coins,
            },
            { href: '/ai-prices', label: 'platform.nav.aiPrices', icon: Cpu },
            {
                href: '/extensions',
                label: 'market.admin.nav',
                icon: Puzzle,
            },
        ],
    },
    {
        id: 'mobile',
        label: 'mobileApp.nav.group',
        items: [
            {
                href: '/mobile/versions',
                label: 'mobileApp.nav.versions',
                icon: Smartphone,
            },
            {
                href: '/mobile/errors',
                label: 'mobileApp.nav.errors',
                icon: Bug,
            },
            {
                href: '/mobile/source-maps',
                label: 'mobileApp.nav.sourceMaps',
                icon: FileCode2,
            },
        ],
    },
    {
        id: 'system',
        label: 'admin.nav.system',
        items: [
            {
                href: '/system',
                label: 'ops.nav.system',
                icon: HeartPulse,
                goKey: 'h',
            },
            {
                href: '/status-incidents',
                label: 'ops.nav.status',
                icon: RadioTower,
            },
            {
                href: '/errors',
                label: 'ops.nav.errors',
                icon: Bug,
                goKey: 'e',
            },
            {
                href: '/failed-jobs',
                label: 'admin.nav.failedJobs',
                icon: ShieldAlert,
                goKey: 'j',
            },
            {
                href: '/audit',
                label: 'platform.nav.audit',
                icon: ScrollText,
                goKey: 'a',
            },
            {
                href: '/account',
                label: 'signin.admin.accountNav',
                icon: Fingerprint,
            },
            {
                href: '/settings',
                label: 'platform.nav.settings',
                icon: Settings,
                goKey: 's',
            },
        ],
    },
];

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
                href: '/settings/flags',
                label: 'admin.settings.nav.flags',
                icon: Flag,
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
                href: '/settings/email',
                label: 'plans.admin.nav.email',
                icon: Mail,
            },
            {
                href: '/settings/web-push',
                label: 'notifications.admin.title',
                icon: BellRing,
            },
            {
                href: '/settings/mobile-push',
                label: 'notifications.mobileAdmin.title',
                icon: Smartphone,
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
        ],
    },
    {
        id: 'platform',
        label: 'admin.settings.groups.platform',
        items: [
            {
                href: '/settings/branding',
                label: 'admin.settings.nav.branding',
                icon: Palette,
            },
            {
                href: '/settings/legal',
                label: 'admin.settings.nav.legal',
                icon: Scale,
            },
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
            {
                href: '/settings/google',
                label: 'google.nav.settings',
                icon: ChartNoAxesCombined,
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
                icon: BellRing,
            },
        ],
    },
];

export type NavContext = { techProvider: boolean };

export function visibleItems(items: NavItem[], ctx: NavContext) {
    return items.filter((i) => !i.when || ctx[i.when]);
}

/** Every page with its group, in order (breadcrumbs, shortcuts). */
export function allItems(ctx: NavContext) {
    const out: { item: NavItem; group: MessageKey }[] = [];
    for (const g of NAV)
        for (const item of visibleItems(g.items, ctx))
            out.push({ item, group: g.label });
    for (const g of SETTINGS_NAV)
        for (const item of g.items)
            if (item.href !== '/settings')
                out.push({ item, group: 'platform.nav.settings' });
    return out;
}

/** The longest nav item matching pathname. */
export function activeItem(pathname: string, ctx: NavContext) {
    let best: { item: NavItem; group: MessageKey } | undefined;
    for (const e of allItems(ctx)) {
        const h = e.item.href;
        const hit =
            h === '/'
                ? pathname === '/'
                : pathname === h || pathname.startsWith(h + '/');
        if (hit && (!best || h.length > best.item.href.length)) best = e;
    }
    return best;
}
