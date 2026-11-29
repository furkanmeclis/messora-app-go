'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
    BadgeCheck,
    BellRing,
    Bug,
    HeartPulse,
    RadioTower,
    Building2,
    CreditCard,
    DollarSign,
    Wallet,
    Webhook,
    FileText,
    Landmark,
    ReceiptText,
    Repeat,
    TrendingUp,
    Gem,
    Inbox,
    KeyRound,
    Mail,
    Coins,
    Cpu,
    Fingerprint,
    LogIn,
    Gauge,
    LifeBuoy,
    LogOut,
    Megaphone,
    Monitor,
    Moon,
    ScrollText,
    Settings,
    Sparkles,
    Sun,
    Users,
    type LucideIcon,
} from 'lucide-react';
import { BrandMark } from '@/components/brand';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';

type Item = { href: string; label: MessageKey; icon: LucideIcon };

const OPERATIONS: Item[] = [
    { href: '/', label: 'platform.nav.overview', icon: Gauge },
    { href: '/tenants', label: 'platform.nav.tenants', icon: Building2 },
    {
        href: '/plan-requests',
        label: 'plans.admin.nav.planRequests',
        icon: Inbox,
    },
    {
        href: '/acquisition',
        label: 'acquisition.nav',
        icon: Megaphone,
    },
    { href: '/users', label: 'platform.nav.users', icon: Users },
    { href: '/support', label: 'platform.nav.support', icon: LifeBuoy },
    { href: '/audit', label: 'platform.nav.audit', icon: ScrollText },
    { href: '/system', label: 'ops.nav.system', icon: HeartPulse },
    { href: '/status-incidents', label: 'ops.nav.status', icon: RadioTower },
    { href: '/errors', label: 'ops.nav.errors', icon: Bug },
    { href: '/settings', label: 'platform.nav.settings', icon: Settings },
    // P2 moves this under "Platform settings" (its Alerts slot).
    { href: '/alerts', label: 'ops.nav.alerts', icon: BellRing },
    { href: '/email', label: 'plans.admin.nav.email', icon: Mail },
    { href: '/sign-in', label: 'signin.admin.nav', icon: LogIn },
    { href: '/account', label: 'signin.admin.accountNav', icon: Fingerprint },
];
const BILLING: Item[] = [
    { href: '/billing', label: 'billing.admin.nav.overview', icon: TrendingUp },
    { href: '/payments', label: 'billing.admin.nav.payments', icon: Landmark },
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
        href: '/billing-settings',
        label: 'billing.admin.nav.settings',
        icon: CreditCard,
    },
    {
        href: '/paytr',
        label: 'cards.admin.nav.paytr',
        icon: BadgeCheck,
    },
];
const CATALOGUE: Item[] = [
    { href: '/plans', label: 'plans.admin.nav.plans', icon: Gem },
    { href: '/ai-keys', label: 'plans.admin.nav.aiKeys', icon: KeyRound },
    { href: '/meta-rates', label: 'platform.nav.metaRates', icon: Coins },
    { href: '/ai-prices', label: 'platform.nav.aiPrices', icon: Cpu },
    {
        href: '/tech-provider',
        label: 'platform.nav.techProvider',
        icon: Sparkles,
    },
];

export function PlatformSidebar({
    admin,
}: {
    admin: Schemas['PlatformAdmin'];
}) {
    const t = useT();
    const pathname = usePathname();
    const { theme, setTheme } = useTheme();
    const active = (href: string) =>
        href === '/'
            ? pathname === '/'
            : pathname === href || pathname.startsWith(href + '/');
    const group = (label: MessageKey, items: Item[]) => (
        <SidebarGroup>
            <SidebarGroupLabel>{t(label)}</SidebarGroupLabel>
            <SidebarMenu>
                {items.map((i) => (
                    <SidebarMenuItem key={i.href}>
                        <SidebarMenuButton
                            asChild
                            isActive={active(i.href)}
                            tooltip={t(i.label)}
                        >
                            <Link href={i.href}>
                                <i.icon />
                                <span>{t(i.label)}</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                ))}
            </SidebarMenu>
        </SidebarGroup>
    );
    const next =
        theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
    const ThemeIcon =
        theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;
    return (
        <Sidebar collapsible="icon">
            <SidebarHeader className="h-14 shrink-0 justify-center border-b border-sidebar-border">
                <div className="flex items-center gap-2.5 px-1 py-0.5">
                    <BrandMark className="size-8 shrink-0" />
                    <div className="grid text-sm leading-tight group-data-[collapsible=icon]:hidden">
                        <span className="truncate font-semibold">Messora</span>
                        <span className="truncate text-xs text-muted-foreground">
                            {t('platform.name')}
                        </span>
                    </div>
                </div>
            </SidebarHeader>
            <SidebarContent>
                {group('platform.nav.operations', OPERATIONS)}
                {group('billing.admin.nav.group', BILLING)}
                {group('platform.nav.catalogue', CATALOGUE)}
            </SidebarContent>
            <SidebarFooter>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            onClick={() => setTheme(next)}
                            tooltip={t('common.theme')}
                        >
                            <ThemeIcon />
                            <span>{t('common.theme')}</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                        <form action="/logout" method="post">
                            <SidebarMenuButton
                                type="submit"
                                tooltip={t('platform.nav.signOut')}
                            >
                                <LogOut />
                                <span className="truncate">
                                    {t('platform.nav.signOut')} · {admin.name}
                                </span>
                            </SidebarMenuButton>
                        </form>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarFooter>
        </Sidebar>
    );
}
