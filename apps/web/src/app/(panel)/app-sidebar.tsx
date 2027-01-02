'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { BookOpen, ChevronDown, Lock } from 'lucide-react';
import { FeatureIntroDialog } from '@/components/feature-intro';
import { HelpMenu } from '@/components/support/help-menu';
import { OraLive } from '@/components/ora/ora-icon';
import { useOraState } from '@/components/ora/ora-live';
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
    SidebarRail,
    useSidebar,
} from '@/components/ui/sidebar';
import { useRealtimeChannel } from '@/components/realtime';
import { useStoredFlag } from '@/hooks/use-stored-flag';
import {
    useTitleCount,
    useUnreadConversations,
} from '@/hooks/use-unread-conversations';
import { useT } from '@/i18n/client';
import type { Membership } from '@/lib/auth/contracts';
import { extensionActive, type GatedFeature } from '@/lib/feature-gates';
import {
    forSidebar,
    sidebarActive,
    visibleNav,
    type NavItem,
} from '@/lib/navigation';
import { badge } from '@/lib/notifications';
import type { User } from '@/lib/types';
import { cn } from '@/lib/utils';
import { UserCard } from './user-card';
import { WorkspaceSwitcher } from './workspace-switcher';

const GROUPS: NavItem['group'][] = [
    'workspace',
    'ai',
    'administration',
    'account',
];

export function AppSidebar({
    user,
    permissions,
    organization,
    logoVersion,
    restricted,
    workspaces = [],
    locks = {},
    features = [],
    extensionStates,
    oraOff,
}: {
    user: User;
    permissions: string[];
    organization: string;
    logoVersion?: string | null;
    restricted: boolean;
    /** The person's workspaces; with more than one a switcher shows. */
    workspaces?: Membership[];
    /** Modules the plan does not include (nav id → feature). */
    locks?: Record<string, GatedFeature>;
    /** Features that show their own sections (the provider programme). */
    features?: string[];
    /** The built-in extensions' states (/me tenant.plan.extensions). */
    extensionStates?: Record<string, string>;
    /** Ora is locked, out of credits or a support session. */
    oraOff: boolean;
}) {
    const t = useT();
    const pathname = usePathname();
    const [intro, setIntro] = useState<GatedFeature | null>(null);
    const items = forSidebar(
        visibleNav(permissions, restricted, features, extensionStates),
    );
    const active = sidebarActive(pathname);
    const canInbox =
        permissions.includes('conversations.read') ||
        permissions.includes('conversations.read_all');

    const { unread, department_ids } = useUnreadConversations(
        canInbox && !restricted,
    );
    useTitleCount(unread);

    return (
        <Sidebar
            collapsible="icon"
            variant="floating"
            className={cn(
                // Beside Ora's chat the menu loses its frame; what stands in
                // it keeps its place.
                pathname === '/assistant' &&
                    'border-r border-sidebar-border p-0 *:data-[slot=sidebar-inner]:rounded-none! *:data-[slot=sidebar-inner]:p-2 *:data-[slot=sidebar-inner]:shadow-none! *:data-[slot=sidebar-inner]:ring-0!',
            )}
        >
            <SidebarHeader>
                <WorkspaceSwitcher
                    organization={organization}
                    logoVersion={logoVersion}
                    role={user.role}
                    workspaces={workspaces}
                />
            </SidebarHeader>
            <SidebarContent role="navigation" aria-label={t('nav.main')}>
                {GROUPS.map((key) => (
                    <NavGroup
                        key={key}
                        group={key}
                        items={items.filter((i) => i.group === key)}
                        active={active}
                        locks={locks}
                        onLocked={setIntro}
                        unread={{ inbox: unread }}
                        oraOff={oraOff}
                    />
                ))}
            </SidebarContent>
            <SidebarFooter>
                <SidebarMenu>
                    {!restricted && (
                        <SidebarMenuItem>
                            <HelpMenu />
                        </SidebarMenuItem>
                    )}
                    <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip={t('apiDocs.link')}>
                            <Link
                                href="/docs/api"
                                target="_blank"
                                prefetch={false}
                            >
                                <BookOpen />
                                <span>{t('apiDocs.link')}</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem className="mt-1 border-t border-sidebar-border pt-2">
                        <UserCard
                            user={user}
                            restricted={restricted}
                            withStatus={!restricted}
                            assigns={
                                canInbox &&
                                !!extensionStates &&
                                extensionActive('departments', extensionStates)
                            }
                        />
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarFooter>
            {department_ids.map((id) => (
                <DepartmentChannel key={id} id={id} />
            ))}
            <SidebarRail />
            <FeatureIntroDialog
                feature={intro}
                states={extensionStates}
                open={intro !== null}
                onOpenChange={(o) => !o && setIntro(null)}
            />
        </Sidebar>
    );
}

/** A department's conversations announce their changes on its channel. */
function DepartmentChannel({ id }: { id: string }) {
    useRealtimeChannel(`inbox:department:${id}`);
    return null;
}

/** How much is unread in a section: a number, a dot when only icons show. */
function UnreadBadge({ count }: { count: number }) {
    const t = useT();
    return (
        <span
            data-testid="nav-unread"
            className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:top-1 group-data-[collapsible=icon]:right-1 group-data-[collapsible=icon]:size-2 group-data-[collapsible=icon]:min-w-0 group-data-[collapsible=icon]:p-0"
        >
            <span aria-hidden className="group-data-[collapsible=icon]:hidden">
                {badge(count)}
            </span>
            <span className="sr-only">
                {t('nav.unread', { count: badge(count) })}
            </span>
        </span>
    );
}

/** Ora in the menu: the icon of the top bar and a word for its state. */
function OraEntry({ label, off }: { label: string; off: boolean }) {
    const t = useT();
    const state = useOraState(off);
    return (
        <>
            <OraLive state={state} />
            <span>{label}</span>
            {state !== 'idle' && (
                <span
                    data-testid="nav-ora-state"
                    className={cn(
                        'ml-auto shrink-0 text-[11px] font-normal text-muted-foreground group-data-[collapsible=icon]:hidden',
                        (state === 'question' || state === 'approval') &&
                            'text-sidebar-foreground',
                        state === 'problem' && 'text-destructive',
                    )}
                >
                    {t(`assistant.menu.${state}`)}
                </span>
            )}
        </>
    );
}

/** One group of the menu; its label folds it (kept in this browser). */
function NavGroup({
    group,
    items,
    active,
    locks,
    onLocked,
    unread,
    oraOff,
}: {
    group: NavItem['group'];
    items: NavItem[];
    active?: string;
    locks: Record<string, GatedFeature>;
    onLocked: (feature: GatedFeature | null) => void;
    /** What is unread behind an entry (nav id → count). */
    unread: Record<string, number>;
    oraOff: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const { state, isMobile, setOpenMobile } = useSidebar();
    const [open, setOpen] = useStoredFlag(`messora:nav-${group}`, true);
    if (items.length === 0) return null;
    // Icons only: there is no label to fold.
    const shown = open || (state === 'collapsed' && !isMobile);
    return (
        <SidebarGroup className="py-1">
            <SidebarGroupLabel asChild>
                <button
                    type="button"
                    aria-expanded={shown}
                    onClick={() => setOpen(!open)}
                    className="group/label w-full"
                >
                    {t(`nav.${group}`)}
                    <ChevronDown
                        className={cn(
                            'ml-auto size-3.5 opacity-0 transition group-hover/label:opacity-70 group-focus-visible/label:opacity-70',
                            !open && '-rotate-90 opacity-70',
                        )}
                    />
                </button>
            </SidebarGroupLabel>
            {shown && (
                <SidebarMenu>
                    {items.map((item) => (
                        <SidebarMenuItem key={item.id}>
                            {locks[item.id] ? (
                                <SidebarMenuButton
                                    tooltip={t(item.label)}
                                    onClick={() =>
                                        onLocked(locks[item.id] ?? null)
                                    }
                                    data-locked={locks[item.id]}
                                    aria-haspopup="dialog"
                                    className="text-muted-foreground"
                                >
                                    <item.icon />
                                    <span>{t(item.label)}</span>
                                    <Lock
                                        className="ml-auto size-3.5! opacity-70"
                                        aria-label={t('gates.locked')}
                                    />
                                </SidebarMenuButton>
                            ) : (
                                <SidebarMenuButton
                                    asChild
                                    isActive={item.id === active}
                                    tooltip={t(item.label)}
                                >
                                    <Link
                                        href={item.href}
                                        // Prefetch on intent, not on sight: the
                                        // sidebar shows ~20 links, and every
                                        // viewport prefetch of a dynamic route
                                        // renders its layouts on the server
                                        // (each calling /me against the
                                        // session's API budget). Hover, focus
                                        // or touch prefetches the one link the
                                        // user is about to open.
                                        prefetch={false}
                                        onClick={() => setOpenMobile(false)}
                                        onMouseEnter={() =>
                                            router.prefetch(item.href)
                                        }
                                        onFocus={() =>
                                            router.prefetch(item.href)
                                        }
                                        onTouchStart={() =>
                                            router.prefetch(item.href)
                                        }
                                    >
                                        {item.id === 'ai-assistant' ? (
                                            <OraEntry
                                                label={t(item.label)}
                                                off={oraOff}
                                            />
                                        ) : (
                                            <>
                                                <item.icon />
                                                <span>{t(item.label)}</span>
                                            </>
                                        )}
                                        {(unread[item.id] ?? 0) > 0 && (
                                            <UnreadBadge
                                                count={unread[item.id] ?? 0}
                                            />
                                        )}
                                    </Link>
                                </SidebarMenuButton>
                            )}
                        </SidebarMenuItem>
                    ))}
                </SidebarMenu>
            )}
        </SidebarGroup>
    );
}
