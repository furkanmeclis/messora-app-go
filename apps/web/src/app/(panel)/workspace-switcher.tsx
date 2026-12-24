'use client';

import { Check, ChevronsUpDown } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    useSidebar,
} from '@/components/ui/sidebar';
import { useT } from '@/i18n/client';
import { roleLabel } from '@/i18n/roles';
import type { Membership } from '@/lib/auth/contracts';
import type { User } from '@/lib/types';
import { switchWorkspaceAction } from '../(auth)/actions';
import { OrgMark } from './org-mark';

/**
 * The workspace at the top of the sidebar: its logo, its name and the
 * person's role there. With more than one workspace it opens the list.
 */
export function WorkspaceSwitcher({
    organization,
    logoVersion,
    role,
    workspaces,
}: {
    organization: string;
    logoVersion?: string | null;
    role: User['role'];
    workspaces: Membership[];
}) {
    const t = useT();
    const { isMobile } = useSidebar();
    const logo = logoVersion
        ? `/bff/logo?v=${encodeURIComponent(logoVersion)}`
        : null;
    const face = (
        <>
            {/* Important: the menu button sizes every icon in it to 16px,
                which left the mark small and at the edge when collapsed. */}
            <OrgMark
                src={logo}
                name={organization}
                className="size-8! shrink-0"
            />
            <span className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">{organization}</span>
                <span className="truncate text-xs text-muted-foreground">
                    {roleLabel(t, role)}
                </span>
            </span>
        </>
    );
    return (
        <SidebarMenu>
            <SidebarMenuItem>
                {workspaces.length > 1 ? (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <SidebarMenuButton
                                size="lg"
                                tooltip={organization}
                                className="data-open:bg-sidebar-accent"
                                data-testid="workspace-switcher"
                            >
                                {face}
                                <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                            </SidebarMenuButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            side={isMobile ? 'bottom' : 'right'}
                            align="start"
                            sideOffset={8}
                            className="w-(--radix-dropdown-menu-trigger-width) min-w-64 rounded-xl"
                        >
                            <DropdownMenuLabel className="text-xs text-muted-foreground">
                                {t('topbar.workspaces')}
                            </DropdownMenuLabel>
                            {workspaces.map((w) => (
                                <DropdownMenuItem
                                    key={w.tenant.id}
                                    asChild
                                    disabled={w.current}
                                    className="data-disabled:opacity-100"
                                >
                                    <form action={switchWorkspaceAction}>
                                        <input
                                            type="hidden"
                                            name="tenant_id"
                                            value={w.tenant.id}
                                        />
                                        <button
                                            type="submit"
                                            disabled={w.current}
                                            className="flex w-full min-w-0 items-center gap-2.5 text-left"
                                        >
                                            <OrgMark
                                                src={
                                                    w.current
                                                        ? logo
                                                        : w.tenant.logo_url
                                                }
                                                name={w.tenant.name}
                                                fallback="initials"
                                                className="size-8 shrink-0"
                                            />
                                            <span className="grid min-w-0 flex-1 leading-tight">
                                                <span className="truncate font-medium">
                                                    {w.tenant.name}
                                                </span>
                                                <span className="truncate text-xs text-muted-foreground">
                                                    {roleLabel(t, w.role)}
                                                </span>
                                            </span>
                                            {w.current && (
                                                <Check className="size-4 text-primary" />
                                            )}
                                        </button>
                                    </form>
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                ) : (
                    <div className="flex h-12 items-center gap-2 overflow-hidden px-2 group-data-[collapsible=icon]:px-0">
                        {face}
                    </div>
                )}
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
