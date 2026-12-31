'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    BookOpen,
    CircleHelp,
    LifeBuoy,
    MessageSquareHeart,
    Plus,
    Star,
} from 'lucide-react';
import { useHelpLink } from '@/components/help-link';
import { useRealtimeEvents } from '@/components/realtime';
import { Badge } from '@/components/ui/badge';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenuButton, useSidebar } from '@/components/ui/sidebar';
import { useT } from '@/i18n/client';
import { supportSummaryAction } from '@/app/(panel)/support/actions';
import { ticketChanged } from '@/lib/realtime-sync';
import {
    openFeedbackPanel,
    useFeedbackForms,
} from '@/components/feedback/engine';
import { openFeedback } from './feedback';
import { useOnTicketSeen } from './live';

/**
 * "Help & support" in the sidebar footer: the help center (when the
 * platform has one), the tickets, a new ticket about the current page and
 * quick feedback, with a badge for unread replies
 * (read again when a ticket of the workspace changes or was opened).
 */
export function HelpMenu() {
    const t = useT();
    const pathname = usePathname();
    const [unread, setUnread] = useState(0);
    const { setOpenMobile } = useSidebar();
    const helpCenter = useHelpLink();
    const forms = useFeedbackForms();

    const load = useCallback(() => {
        void supportSummaryAction().then((s) => s && setUnread(s.unread));
    }, []);
    useEffect(() => {
        load();
    }, [load, pathname]);
    // The notification centre shows the notice itself; the badge
    // follows the tickets.
    useRealtimeEvents((channel, e) => {
        if (ticketChanged(channel, e)) load();
    });
    useOnTicketSeen(load);

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                    tooltip={t('support.help.menu')}
                    data-testid="help-menu"
                >
                    <CircleHelp />
                    <span>{t('support.help.menu')}</span>
                    {unread > 0 && (
                        <Badge className="ml-auto" data-testid="help-unread">
                            {t('support.help.unread', { count: unread })}
                        </Badge>
                    )}
                </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-60">
                {helpCenter && (
                    <DropdownMenuItem asChild>
                        <a
                            href={helpCenter}
                            target="_blank"
                            rel="noopener"
                            data-testid="help-center"
                        >
                            <BookOpen className="size-4" />
                            {t('support.help.center')}
                        </a>
                    </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild>
                    <Link href="/support" prefetch={false}>
                        <LifeBuoy className="size-4" />
                        {t('support.help.tickets')}
                        {unread > 0 && (
                            <Badge className="ml-auto">{unread}</Badge>
                        )}
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link
                        href={`/support/new?from=${encodeURIComponent(pathname)}`}
                        prefetch={false}
                    >
                        <Plus className="size-4" />
                        {t('support.help.newTicket')}
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                    onSelect={() => {
                        setOpenMobile(false);
                        openFeedback();
                    }}
                    data-testid="feedback-open"
                >
                    <MessageSquareHeart className="size-4" />
                    {t('support.feedback.menu')}
                </DropdownMenuItem>
                {forms && (
                    <DropdownMenuItem
                        onSelect={() => {
                            setOpenMobile(false);
                            openFeedbackPanel();
                        }}
                        data-testid="feedback-forms-open"
                    >
                        <Star className="size-4" />
                        {t('feedback.menu')}
                    </DropdownMenuItem>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
