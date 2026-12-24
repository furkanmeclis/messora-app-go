'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { MessoraMark } from '@/components/messora-logo';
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
import { Kbd } from '@/components/ui/kbd';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    activeItem,
    NAV,
    SETTINGS_ITEM,
    visibleItems,
    type NavContext,
    type NavItem,
} from './nav';

/** One sidebar link, with its G-key hint on hover. */
function NavLink({
    item,
    active,
    label,
}: {
    item: NavItem;
    active: boolean;
    label: string;
}) {
    return (
        <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={active} tooltip={label}>
                <Link href={item.href} prefetch={false}>
                    <item.icon />
                    <span className="flex-1 truncate">{label}</span>
                    {item.goKey && (
                        <span
                            aria-hidden
                            className="hidden gap-0.5 opacity-0 transition-opacity group-hover/menu-item:opacity-60 group-data-[collapsible=icon]:hidden md:flex"
                        >
                            <Kbd>G</Kbd>
                            <Kbd>{item.goKey.toUpperCase()}</Kbd>
                        </span>
                    )}
                </Link>
            </SidebarMenuButton>
        </SidebarMenuItem>
    );
}

/**
 * The admin panel's sidebar: the Messora logo, the seven sections and, at
 * the foot, Platform settings and signing out.
 */
export function PlatformSidebar({
    admin,
    nav,
}: {
    admin: Schemas['PlatformAdmin'];
    nav: NavContext;
}) {
    const t = useT();
    const pathname = usePathname();
    const current = activeItem(pathname, nav)?.item.href;
    return (
        <Sidebar collapsible="icon">
            <SidebarHeader className="h-14 shrink-0 justify-center border-b border-sidebar-border">
                <Link
                    href="/"
                    className="flex items-center gap-2.5 rounded-lg px-1 py-0.5 group-data-[collapsible=icon]:px-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    aria-label={t('admin.shell.home')}
                    data-testid="admin-logo"
                >
                    <MessoraMark className="size-8" title="Messora" />
                    <span className="grid leading-tight group-data-[collapsible=icon]:hidden">
                        <span className="font-display text-[19px] leading-none font-extrabold tracking-[-0.03em] text-foreground">
                            messora
                        </span>
                        <span className="mt-0.5 truncate text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            {t('platform.name')}
                        </span>
                    </span>
                </Link>
            </SidebarHeader>
            <SidebarContent>
                {NAV.map((g) => {
                    const items = visibleItems(g.items, nav);
                    if (items.length === 0) return null;
                    return (
                        <SidebarGroup key={g.id}>
                            <SidebarGroupLabel data-testid="admin-nav-section">
                                {t(g.label)}
                            </SidebarGroupLabel>
                            <SidebarMenu>
                                {items.map((i) => (
                                    <NavLink
                                        key={i.href}
                                        item={i}
                                        active={current === i.href}
                                        label={t(i.label)}
                                    />
                                ))}
                            </SidebarMenu>
                        </SidebarGroup>
                    );
                })}
            </SidebarContent>
            <SidebarFooter>
                <SidebarMenu>
                    <NavLink
                        item={SETTINGS_ITEM}
                        active={
                            pathname === SETTINGS_ITEM.href ||
                            pathname.startsWith(SETTINGS_ITEM.href + '/')
                        }
                        label={t(SETTINGS_ITEM.label)}
                    />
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
