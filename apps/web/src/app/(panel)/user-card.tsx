'use client';

import Link from 'next/link';
import { ChevronsUpDown, LogOut, Smartphone, UserRound } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenuButton, useSidebar } from '@/components/ui/sidebar';
import { useT } from '@/i18n/client';
import { roleLabel } from '@/i18n/roles';
import { APP_STORE_URL } from '@/lib/mobile-app';
import type { User } from '@/lib/types';
import {
    StatusDot,
    StatusPicker,
    useMyStatus,
    useStatusText,
} from './my-status';
import { firstInitials } from '@/lib/people';

/**
 * The person at the bottom of the sidebar: who they are and whether their
 * colleagues can reach them now. The menu changes the status,
 * opens the profile and signs out.
 */
export function UserCard({
    user,
    restricted,
    withStatus,
    assigns,
}: {
    user: User;
    restricted: boolean;
    withStatus: boolean;
    /** Departments mode: conversations go to whoever is available. */
    assigns: boolean;
}) {
    const t = useT();
    const { isMobile } = useSidebar();
    const { status, busy, set } = useMyStatus(withStatus);
    const text = useStatusText();
    const face = (
        <>
            <span className="relative shrink-0">
                <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-primary/10 text-primary">
                        {firstInitials(user.name)}
                    </AvatarFallback>
                </Avatar>
                {status && (
                    <StatusDot
                        status={status.status}
                        className="absolute -right-0.5 -bottom-0.5 size-3 border-2 border-sidebar"
                    />
                )}
            </span>
            <span className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span
                    className="truncate text-xs text-muted-foreground"
                    data-testid={status ? 'my-status-text' : undefined}
                >
                    {status ? text(status) : roleLabel(t, user.role)}
                </span>
            </span>
        </>
    );
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                    size="lg"
                    tooltip={user.name}
                    className="data-open:bg-sidebar-accent"
                    aria-label={t('nav.userMenu', { name: user.name })}
                    data-testid="user-menu"
                >
                    {face}
                    <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                side={isMobile ? 'top' : 'right'}
                align="end"
                sideOffset={8}
                className="w-72 rounded-xl p-1.5"
            >
                <div className="flex items-center gap-2.5 px-2 py-1.5">
                    <Avatar className="size-9 rounded-lg">
                        <AvatarFallback className="rounded-lg bg-primary/10 text-primary">
                            {firstInitials(user.name)}
                        </AvatarFallback>
                    </Avatar>
                    <span className="grid min-w-0 flex-1 text-sm leading-tight">
                        <span className="truncate font-medium">
                            {user.name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                            {user.email}
                        </span>
                    </span>
                </div>
                {status && (
                    <div className="px-1 pt-1.5 pb-1">
                        <StatusPicker
                            status={status}
                            busy={busy}
                            set={set}
                            assigns={assigns}
                        />
                    </div>
                )}
                <DropdownMenuSeparator />
                {!restricted && (
                    <>
                        <DropdownMenuItem asChild>
                            <Link href="/account/profile" prefetch={false}>
                                <UserRound className="size-4" />
                                {t('nav.profile')}
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                            <a
                                href={APP_STORE_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid="mobile-app-link"
                            >
                                <Smartphone className="size-4" />
                                {t('mobileApp.menu')}
                            </a>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                    </>
                )}
                <DropdownMenuItem asChild>
                    <form action="/logout" method="post">
                        <button
                            type="submit"
                            className="flex w-full items-center gap-2"
                        >
                            <LogOut className="size-4" />
                            {t('common.signOut')}
                        </button>
                    </form>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
