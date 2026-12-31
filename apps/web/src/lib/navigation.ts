import {
    Activity,
    Bell,
    BellRing,
    BookUser,
    BookOpenText,
    Bot,
    FileText,
    Handshake,
    Images,
    Inbox,
    KeyRound,
    Lightbulb,
    LifeBuoy,
    Megaphone,
    MessageSquareText,
    Network,
    Ticket,
    Phone,
    Puzzle,
    ScrollText,
    ServerCrash,
    Settings,
    ShieldCheck,
    Store,
    UserRound,
    Users,
    Webhook,
    WandSparkles,
    Workflow,
    type LucideIcon,
} from 'lucide-react';
import type { MessageKey } from '@/i18n/translate';
import { extensionShown } from './feature-gates.ts';
import { OraMono } from './ora-mono.ts';

export type NavItem = {
    id: string;
    href: string;
    label: MessageKey;
    icon: LucideIcon;
    permission?: string;
    group: 'workspace' | 'ai' | 'administration' | 'account';
    /** Second key of the "G then …" shortcut. */
    goKey?: string;
    /** Shown only to workspaces with this plan feature (/me leaves some
     * features out, so the layout tells: see visibleNav). */
    feature?: 'partner' | 'answer-reviews';
    /** Reachable from the command palette and the G shortcuts only: the
     * sidebar and the section heading leave it out. */
    paletteOnly?: boolean;
    /** Lives in Settings: the palette and the G shortcuts open it and the
     * page keeps its own icon, the sidebar shows only "Settings". */
    inSettings?: boolean;
    /** Shown only while this built-in Market extension is installed
     * (/me tenant.plan.extensions; see extensionShown). */
    extension?: string;
};

/**
 * Every section of the panel. The sidebar and the command palette render
 * this list, filtered by the user's permissions.
 */
export const NAV: NavItem[] = [
    {
        id: 'overview',
        goKey: 'h',
        href: '/',
        label: 'nav.overview',
        icon: Activity,
        group: 'workspace',
    },
    {
        id: 'inbox',
        goKey: 'i',
        href: '/inbox',
        label: 'nav.inbox',
        icon: Inbox,
        permission: 'conversations.read',
        group: 'workspace',
    },
    {
        // The Departmanlar package (docs/DEPARTMENTS.md).
        id: 'departments',
        href: '/departments',
        label: 'nav.departments',
        icon: Network,
        permission: 'departments.read',
        group: 'workspace',
        extension: 'departments',
    },
    {
        id: 'tickets',
        href: '/tickets',
        label: 'nav.tickets',
        icon: Ticket,
        permission: 'tickets.read',
        group: 'workspace',
        extension: 'departments-tickets',
    },
    {
        id: 'contacts',
        goKey: 'c',
        href: '/contacts',
        label: 'nav.contacts',
        icon: BookUser,
        permission: 'contacts.read',
        group: 'workspace',
    },
    {
        id: 'campaigns',
        goKey: 'p',
        href: '/campaigns',
        label: 'nav.campaigns',
        icon: Megaphone,
        permission: 'campaigns.read',
        group: 'workspace',
    },
    {
        id: 'templates',
        goKey: 't',
        href: '/templates',
        label: 'nav.templates',
        icon: FileText,
        permission: 'templates.read',
        group: 'workspace',
    },
    {
        id: 'library',
        goKey: 'b',
        href: '/library',
        label: 'nav.library',
        icon: Images,
        permission: 'library.read',
        group: 'workspace',
    },
    {
        id: 'automations',
        goKey: 'a',
        href: '/automations',
        label: 'nav.automations',
        icon: Workflow,
        permission: 'automations.read',
        group: 'workspace',
    },
    {
        // The connected online stores; an extension's connection and the
        // orders in the inbox link to them.
        id: 'stores',
        href: '/stores',
        label: 'nav.stores',
        icon: Store,
        permission: 'commerce.read',
        group: 'workspace',
        paletteOnly: true,
    },
    {
        // The extensions market (docs/EXTENSIONS.md): content packs today.
        id: 'market',
        href: '/market',
        label: 'nav.market',
        icon: Puzzle,
        permission: 'extensions.manage',
        group: 'workspace',
        goKey: 'e',
    },
    {
        // Ora, the in-panel AI assistant; locked without
        // ai_assistant (lib/feature-gates.ts).
        id: 'ai-assistant',
        goKey: 'j',
        href: '/assistant',
        label: 'nav.assistant',
        icon: OraMono,
        group: 'ai',
        extension: 'ai-assistant',
    },
    {
        id: 'ai-profiles',
        href: '/ai-profiles',
        label: 'nav.aiProfiles',
        icon: Bot,
        permission: 'ai.read',
        group: 'ai',
        extension: 'ai-agents',
    },
    {
        // The AI knowledge base (docs/KNOWLEDGE.md).
        id: 'ai-knowledge',
        href: '/ai-knowledge',
        label: 'nav.knowledge',
        icon: BookOpenText,
        // Everybody who reads the knowledge base may also answer.
        permission: 'knowledge.answer',
        group: 'ai',
        extension: 'ai-knowledge',
    },
    {
        // Reviews of the team's answers (docs/ANSWER_REVIEWS.md), shown only
        // where they are on or can be switched on (lib/answer-reviews.ts).
        id: 'answer-reviews',
        href: '/answer-reviews',
        label: 'answerReviews.title',
        icon: MessageSquareText,
        group: 'ai',
        feature: 'answer-reviews',
    },
    {
        // The provider programme's sub-customers (docs/PARTNERS.md "Panel").
        id: 'partner',
        href: '/partner/customers',
        label: 'nav.partner',
        icon: Handshake,
        permission: 'partner.read',
        group: 'workspace',
        feature: 'partner',
    },
    {
        // The ready automations: the Market's shelf (content packs).
        id: 'automation-presets',
        href: '/market?category=automation-recipes',
        label: 'nav.automationPresets',
        icon: WandSparkles,
        permission: 'extensions.manage',
        group: 'workspace',
        paletteOnly: true,
    },
    {
        id: 'recommendations',
        href: '/recommendations',
        label: 'nav.recommendations',
        icon: Lightbulb,
        group: 'workspace',
        paletteOnly: true,
    },
    {
        // The feed; "notifications" below is the preferences page.
        id: 'notification-feed',
        href: '/notifications',
        label: 'nav.notificationFeed',
        icon: BellRing,
        group: 'account',
        paletteOnly: true,
    },
    {
        id: 'channels',
        goKey: 'n',
        href: '/settings/phone-numbers',
        label: 'nav.channels',
        icon: Phone,
        permission: 'channels.read',
        group: 'administration',
        inSettings: true,
    },
    {
        id: 'users',
        goKey: 'u',
        href: '/settings/team',
        label: 'nav.users',
        icon: Users,
        permission: 'users.manage',
        group: 'administration',
        inSettings: true,
    },
    {
        id: 'api-keys',
        goKey: 'k',
        href: '/settings/api-keys',
        label: 'nav.apiKeys',
        icon: KeyRound,
        permission: 'api_keys.manage',
        group: 'administration',
        inSettings: true,
        extension: 'public-api',
    },
    {
        id: 'webhooks',
        goKey: 'w',
        href: '/settings/webhooks',
        label: 'nav.webhooks',
        icon: Webhook,
        permission: 'webhooks.manage',
        group: 'administration',
        inSettings: true,
        extension: 'webhooks',
    },
    {
        id: 'audit',
        goKey: 'l',
        href: '/settings/audit-log',
        label: 'nav.audit',
        icon: ScrollText,
        permission: 'audit.read',
        group: 'administration',
        inSettings: true,
    },
    {
        id: 'failed-jobs',
        goKey: 'f',
        href: '/settings/failed-jobs',
        label: 'nav.failedJobs',
        icon: ServerCrash,
        permission: 'settings.read',
        group: 'administration',
        inSettings: true,
    },
    {
        id: 'settings',
        goKey: 's',
        href: '/settings',
        label: 'nav.settings',
        icon: Settings,
        permission: 'settings.read',
        group: 'administration',
    },
    {
        id: 'profile',
        goKey: 'm',
        href: '/account/profile',
        label: 'nav.profile',
        icon: UserRound,
        group: 'account',
    },
    {
        id: 'security',
        goKey: 'g',
        href: '/account/security',
        label: 'nav.security',
        icon: ShieldCheck,
        group: 'account',
    },
    {
        id: 'support',
        goKey: 'd',
        href: '/support',
        label: 'support.nav',
        icon: LifeBuoy,
        group: 'account',
    },
    {
        id: 'notifications',
        goKey: 'o',
        href: '/account/notifications',
        label: 'nav.notifications',
        icon: Bell,
        group: 'account',
    },
];

/** The sidebar's share of the items. Someone who may open pages of
 * Settings but not its first page gets "Settings" at the first of theirs. */
export function forSidebar(items: NavItem[]): NavItem[] {
    const own = items.filter((i) => !i.paletteOnly && !i.inSettings);
    const first = items.find((i) => i.inSettings);
    const settings = NAV.find((i) => i.id === 'settings')!;
    if (first && !own.some((i) => i.id === 'settings')) {
        own.push({ ...settings, href: first.href });
    }
    return own;
}

/** The sidebar item to highlight on a path. */
export function sidebarActive(pathname: string): string | undefined {
    const item = activeNav(pathname);
    return item?.inSettings ? 'settings' : item?.id;
}

/** Items the user may open. While two-factor enrolment is pending only
 * the security page is available; an item of a feature shows only with
 * that feature, an item of an extension only while it is installed
 * (extensions: /me tenant.plan.extensions; absent shows every item). */
export function visibleNav(
    permissions: string[],
    restricted: boolean,
    features: readonly string[] = [],
    extensions?: Readonly<Record<string, string>> | null,
) {
    return NAV.filter(
        (i) =>
            (!i.permission || permissions.includes(i.permission)) &&
            (!i.feature || features.includes(i.feature)) &&
            extensionShown(i.extension, extensions) &&
            (!restricted || i.id === 'security'),
    );
}

/** The most specific item matching a path (/settings/webhooks is not also
 * /settings). */
export function activeNav(pathname: string): NavItem | undefined {
    if (pathname === '/partner' || pathname.startsWith('/partner/'))
        return NAV.find((i) => i.id === 'partner');
    return NAV.filter((i) => !i.paletteOnly)
        .filter((i) =>
            i.href === '/'
                ? pathname === '/'
                : pathname === i.href || pathname.startsWith(`${i.href}/`),
        )
        .sort((a, b) => b.href.length - a.href.length)[0];
}
