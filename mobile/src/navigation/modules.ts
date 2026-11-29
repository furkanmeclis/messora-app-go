import {
    BarChart3,
    Bell,
    Bot,
    Code2,
    Contact,
    Ellipsis,
    FileText,
    Images,
    Inbox,
    LayoutDashboard,
    LifeBuoy,
    Megaphone,
    Search,
    Settings,
    Tag,
    Users,
    Workflow,
    type LucideIcon,
} from 'lucide-react-native';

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
    | 'library'
    | 'assistant'
    | 'analytics'
    | 'team'
    | 'developer'
    | 'support'
    | 'settings';

export type ModuleGroup = 'workspace' | 'tools' | 'account';

export type AppModule = {
    key: ModuleKey;
    icon: LucideIcon;
    title: MessageKey;
    group: ModuleGroup;
    /** One of the phone's bottom tabs; the rest live under More. */
    phoneTab?: boolean;
    /** Which issue of the Messora Mobile project fills it in. */
    milestone: 3 | 4;
};

export const modules: readonly AppModule[] = [
    {
        key: 'overview',
        icon: LayoutDashboard,
        title: 'nav.overview',
        group: 'workspace',
        milestone: 4,
    },
    {
        key: 'inbox',
        icon: Inbox,
        title: 'nav.inbox',
        group: 'workspace',
        phoneTab: true,
        milestone: 3,
    },
    {
        key: 'contacts',
        icon: Contact,
        title: 'nav.contacts',
        group: 'workspace',
        phoneTab: true,
        milestone: 3,
    },
    {
        key: 'notifications',
        icon: Bell,
        title: 'nav.notifications',
        group: 'workspace',
        phoneTab: true,
        milestone: 3,
    },
    {
        key: 'search',
        icon: Search,
        title: 'nav.search',
        group: 'workspace',
        phoneTab: true,
        milestone: 3,
    },
    {
        key: 'campaigns',
        icon: Megaphone,
        title: 'nav.campaigns',
        group: 'tools',
        milestone: 4,
    },
    {
        key: 'automations',
        icon: Workflow,
        title: 'nav.automations',
        group: 'tools',
        milestone: 4,
    },
    {
        key: 'templates',
        icon: FileText,
        title: 'nav.templates',
        group: 'tools',
        milestone: 4,
    },
    {
        key: 'offers',
        icon: Tag,
        title: 'nav.offers',
        group: 'tools',
        milestone: 4,
    },
    {
        key: 'library',
        icon: Images,
        title: 'nav.library',
        group: 'tools',
        milestone: 4,
    },
    {
        key: 'assistant',
        icon: Bot,
        title: 'nav.assistant',
        group: 'tools',
        milestone: 4,
    },
    {
        key: 'analytics',
        icon: BarChart3,
        title: 'nav.analytics',
        group: 'tools',
        milestone: 4,
    },
    {
        key: 'team',
        icon: Users,
        title: 'nav.team',
        group: 'account',
        milestone: 4,
    },
    {
        key: 'developer',
        icon: Code2,
        title: 'nav.developer',
        group: 'account',
        milestone: 4,
    },
    {
        key: 'support',
        icon: LifeBuoy,
        title: 'nav.support',
        group: 'account',
        milestone: 4,
    },
    {
        key: 'settings',
        icon: Settings,
        title: 'nav.settings',
        group: 'account',
        milestone: 3,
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

export const phoneTabs = modules.filter((m) => m.phoneTab);
export const moreModules = modules.filter((m) => !m.phoneTab);

export function findModule(key: string): AppModule | undefined {
    return modules.find((m) => m.key === key);
}

/** The phone tab that is highlighted for a route: More for everything else. */
export function phoneTabFor(route: string): string {
    return phoneTabs.some((m) => m.key === route) ? route : moreTab.key;
}
