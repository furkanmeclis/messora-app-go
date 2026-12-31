import {
    BarChart3,
    Bell,
    Bot,
    Plug,
    Contact,
    Ellipsis,
    FileText,
    Images,
    Inbox,
    LayoutDashboard,
    LifeBuoy,
    Megaphone,
    MessageCircleQuestion,
    Phone,
    Puzzle,
    ScrollText,
    Search,
    Settings,
    Tag,
    Ticket,
    Users,
    Workflow,
    type LucideIcon,
} from 'lucide-react-native';

import { OraMono } from '@/features/assistant/ora-icon';
import type { GatedFeature } from '@/features/gates/gates';
import type { MessageKey } from '@/i18n/translate';

/**
 * Every module of the app: one route each under src/app/(app). The list
 * follows the panel; billing is deliberately absent (no plans, payments,
 * cards or invoices in the app).
 */
export type ModuleKey =
    | 'overview'
    | 'inbox'
    | 'contacts'
    | 'notifications'
    | 'search'
    | 'campaigns'
    | 'automations'
    | 'templates'
    | 'offers'
    | 'tickets'
    | 'library'
    | 'assistant'
    | 'agents'
    | 'questions'
    | 'analytics'
    | 'channels'
    | 'team'
    | 'ai-apps'
    | 'audit'
    | 'market'
    | 'support'
    | 'settings';

export type ModuleGroup = 'workspace' | 'tools' | 'account';

export type AppModule = {
    key: ModuleKey;
    icon: LucideIcon;
    title: MessageKey;
    group: ModuleGroup;
    /** A bottom tab of everyone; the rest live under More. */
    phoneTab?: boolean;
    /**
     * Shown only to members with one of these permissions (none: everyone).
     * The API checks them too.
     */
    permissions?: readonly string[];
    /**
     * The plan feature the whole module needs. Without it the module stays
     * listed with a lock and opens the locked state (no upsell).
     */
    feature?: GatedFeature;
    /**
     * A Market extension the module comes with: hidden while it is not
     * active (installed and managed in the web panel).
     */
    extension?: string;
};

export const modules: readonly AppModule[] = [
    {
        key: 'overview',
        icon: LayoutDashboard,
        title: 'nav.overview',
        group: 'workspace',
    },
    {
        key: 'inbox',
        icon: Inbox,
        title: 'nav.inbox',
        group: 'workspace',
        phoneTab: true,
    },
    {
        key: 'contacts',
        icon: Contact,
        title: 'nav.contacts',
        group: 'workspace',
        phoneTab: true,
    },
    {
        key: 'notifications',
        icon: Bell,
        title: 'nav.notifications',
        group: 'workspace',
        phoneTab: true,
    },
    {
        key: 'search',
        icon: Search,
        title: 'nav.search',
        group: 'workspace',
        phoneTab: true,
    },
    {
        key: 'campaigns',
        permissions: ['campaigns.read'],
        icon: Megaphone,
        title: 'nav.campaigns',
        group: 'tools',
    },
    {
        key: 'automations',
        permissions: ['automations.read'],
        icon: Workflow,
        title: 'nav.automations',
        group: 'tools',
    },
    {
        key: 'templates',
        permissions: ['templates.read'],
        icon: FileText,
        title: 'nav.templates',
        group: 'tools',
    },
    {
        key: 'offers',
        permissions: ['templates.read'],
        icon: Tag,
        title: 'nav.offers',
        group: 'tools',
    },
    {
        key: 'tickets',
        permissions: ['tickets.read'],
        extension: 'departments-tickets',
        icon: Ticket,
        title: 'nav.tickets',
        group: 'workspace',
    },
    {
        key: 'library',
        permissions: ['library.read'],
        icon: Images,
        title: 'nav.library',
        group: 'tools',
    },
    {
        key: 'assistant',
        feature: 'ai_assistant',
        icon: OraMono,
        title: 'nav.assistant',
        group: 'tools',
    },
    {
        // The extensions market (docs/EXTENSIONS.md): content packs.
        key: 'market',
        permissions: ['extensions.manage'],
        icon: Puzzle,
        title: 'nav.market',
        group: 'tools',
    },
    {
        key: 'agents',
        permissions: ['ai.read'],
        feature: 'ai_agents',
        icon: Bot,
        title: 'nav.agents',
        group: 'tools',
    },
    {
        // What the AI could not answer (docs/KNOWLEDGE.md §11).
        key: 'questions',
        permissions: ['knowledge.answer'],
        extension: 'ai-knowledge',
        icon: MessageCircleQuestion,
        title: 'nav.questions',
        group: 'tools',
    },
    {
        key: 'analytics',
        permissions: ['campaigns.read'],
        icon: BarChart3,
        title: 'nav.analytics',
        group: 'tools',
    },
    {
        key: 'channels',
        permissions: ['channels.read'],
        icon: Phone,
        title: 'nav.channels',
        group: 'account',
    },
    {
        key: 'team',
        icon: Users,
        title: 'nav.team',
        group: 'account',
    },
    {
        key: 'ai-apps',
        icon: Plug,
        title: 'nav.aiApps',
        group: 'account',
    },
    {
        key: 'audit',
        permissions: ['audit.read'],
        icon: ScrollText,
        title: 'nav.audit',
        group: 'account',
    },
    {
        key: 'support',
        icon: LifeBuoy,
        title: 'nav.support',
        group: 'account',
    },
    {
        key: 'settings',
        icon: Settings,
        title: 'nav.settings',
        group: 'account',
    },
];

export const moreTab = {
    key: 'more',
    icon: Ellipsis,
    title: 'nav.more',
} as const;

export const groups: readonly { key: ModuleGroup; title: MessageKey }[] = [
    { key: 'workspace', title: 'nav.workspace' },
    { key: 'tools', title: 'nav.tools' },
    { key: 'account', title: 'nav.account' },
];

/**
 * The bottom tabs. Ora takes the place of the notifications, which then
 * open with the inbox's bell and from More.
 */
export function phoneTabs(ora: boolean): readonly AppModule[] {
    return modules
        .filter((m) => m.phoneTab)
        .map((m) =>
            ora && m.key === 'notifications' ? findModule('assistant')! : m,
        );
}

/** A module as this member sees it: hidden without permission, or locked. */
export type ModuleAccess = { visible: boolean; locked: GatedFeature | null };

/**
 * Whether a member sees a module and whether the plan locks it. Before /me
 * loads (`me` undefined) everything is visible and nothing locked, so the
 * shell never flickers empty; the API checks every call anyway.
 */
export function moduleAccess(
    m: AppModule,
    me:
        | {
              permissions: readonly string[];
              tenant?: {
                  plan?: {
                      features: readonly string[];
                      extensions?: Readonly<Record<string, string>>;
                  } | null;
              };
          }
        | undefined,
): ModuleAccess {
    if (!me) return { visible: true, locked: null };
    const plan = me.tenant?.plan;
    const visible =
        (!m.permissions ||
            m.permissions.some((p) => me.permissions.includes(p))) &&
        (!m.extension ||
            !plan?.extensions ||
            plan.extensions[m.extension] === 'active');
    const locked =
        m.feature && plan && !plan.features.includes(m.feature)
            ? m.feature
            : null;
    return { visible, locked };
}

/**
 * Whether Ora has a tab: the member may use it and the plan has it (its
 * extension is active). Not before /me is known.
 */
export function hasOraTab(me: Parameters<typeof moduleAccess>[1]): boolean {
    if (!me) return false;
    const a = moduleAccess(findModule('assistant')!, me);
    return a.visible && !a.locked;
}

/** Where a module opens. Without its tab Ora has a page that says why. */
export function moduleHref(key: ModuleKey, locked: boolean): string {
    return key === 'assistant' && locked ? '/ora' : `/${key}`;
}

export function findModule(key: string): AppModule | undefined {
    return modules.find((m) => m.key === key);
}

/** The phone tab that is highlighted for a route: More for everything else. */
export function phoneTabFor(route: string, ora: boolean): string {
    return phoneTabs(ora).some((m) => m.key === route) ? route : moreTab.key;
}
