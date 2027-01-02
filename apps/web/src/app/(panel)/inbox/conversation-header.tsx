'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
    AlertCircle,
    ArrowLeft,
    Check,
    ChevronDown,
    Clock,
    Hand,
    PanelRight,
    RotateCcw,
    Ticket as TicketIcon,
} from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { OraLive, OraLogo } from '@/components/ora/ora-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { useT } from '@/i18n/client';
import { contactAddress, contactLabel } from '@/lib/contact-label';
import type { Conversation, ConversationAIMode, Schemas } from '@/lib/types';
import {
    assignAction,
    handOffAction,
    setAIModeAction,
    setStatusAction,
    takeOverAction,
} from './actions';
import { AutomaticReplies } from './automatic-replies';
import { ContactAvatar } from './contact-avatar';
import { useInboxDepartments } from './departments-context';
import { aiDetail } from './inbox-ai';
import { plainClick, useInbox } from './inbox-live';
import { NoReplyButton } from './no-reply-button';
import type { Assignee } from './page';
import { SLABadge } from './sla-badge';
import { TransferButton } from './transfer-sheet';

const NOBODY = 'none';

/** Who the customer is and how long can be written to them; below, who
 * answers, whose it is and where it goes next. */
export function ConversationHeader({
    c,
    sla,
    openTickets,
    handedOver,
    me,
    users,
    readAll,
    canReply,
    canAssign,
    backHref,
    panelOpen,
    onPanel,
    onTickets,
}: {
    c: Conversation;
    sla: Schemas['SLAStatus'] | null;
    /** Tickets not closed yet; null without the tickets extension. */
    openTickets: number | null;
    /** The box below says so and has the button to take it. */
    handedOver: boolean;
    me: string;
    users: Assignee[];
    /** Still sees the conversation once it is someone else's. */
    readAll: boolean;
    canReply: boolean;
    canAssign: boolean;
    backHref: string;
    panelOpen: boolean;
    onPanel: () => void;
    onTickets: () => void;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const [pending, start] = useTransition();
    const name = contactLabel(t, c.contact);
    const address = contactAddress(c.contact) || t('contacts.whatsappUser');
    const open = c.status === 'open';
    const { store, select } = useInbox();
    const departments = useInboxDepartments();
    const assign = (to: string | null) =>
        start(async () => {
            const r = await assignAction(
                c.id,
                to,
                to && to !== me
                    ? users.find((u) => u.id === to)?.name
                    : undefined,
            );
            // It is out of sight now: back to the list instead of an empty
            // "not found".
            if (notify(r) && to && to !== me && !readAll)
                select(undefined, true);
            store.changed(c.id);
        });
    const mine = c.assignee?.id === me;
    return (
        <header className="border-b">
            <div className="flex items-center gap-3 px-3 pt-3 pb-2 sm:px-4">
                <Button
                    asChild
                    size="icon"
                    variant="ghost"
                    className="-ml-1 lg:hidden"
                >
                    <Link
                        href={backHref}
                        prefetch={false}
                        aria-label={t('inbox.thread.back')}
                        onClick={(e) => {
                            if (!plainClick(e)) return;
                            e.preventDefault();
                            select();
                        }}
                    >
                        <ArrowLeft />
                    </Link>
                </Button>
                <ContactAvatar name={name} id={c.contact.id} />
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <h2
                            className="truncate font-semibold"
                            data-testid="thread-title"
                        >
                            {name}
                        </h2>
                        {c.contact.opted_out && (
                            <Badge variant="destructive">
                                {t('inbox.thread.optedOut')}
                            </Badge>
                        )}
                        {!open && (
                            <Badge variant="outline">
                                {t('inbox.filters.closed')}
                            </Badge>
                        )}
                    </div>
                    <p
                        className="truncate text-xs text-muted-foreground"
                        title={t('inbox.thread.via', {
                            phone: address,
                            channel:
                                c.phone_number.verified_name ||
                                c.phone_number.display_phone_number,
                        })}
                    >
                        {t('inbox.thread.via', {
                            phone: address,
                            channel:
                                c.phone_number.verified_name ||
                                c.phone_number.display_phone_number,
                        })}
                    </p>
                </div>
                {canAssign && (
                    <Button
                        variant={open ? 'outline' : 'default'}
                        size="sm"
                        shortcut="k"
                        data-shortcut-label={t(
                            open
                                ? 'inbox.thread.closeLabel'
                                : 'inbox.thread.reopen',
                        )}
                        title={open ? t('inbox.thread.closeLabel') : undefined}
                        disabled={pending}
                        onClick={() =>
                            start(async () => {
                                notify(
                                    await setStatusAction(
                                        c.id,
                                        open ? 'close' : 'reopen',
                                    ),
                                );
                                store.changed(c.id);
                            })
                        }
                    >
                        {open ? <Check /> : <RotateCcw />}
                        {t(open ? 'inbox.thread.close' : 'inbox.thread.reopen')}
                    </Button>
                )}
                <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t('inbox.panel.toggle')}
                    title={t('inbox.panel.toggle')}
                    aria-pressed={panelOpen}
                    onClick={onPanel}
                    data-testid="panel-toggle"
                >
                    <PanelRight />
                </Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 pb-2.5 sm:px-4">
                <OwnerPicker
                    c={c}
                    canReply={canReply}
                    handedOver={handedOver}
                />
                <AutomaticReplies c={c} canReply={canReply} />
                {canAssign &&
                    open &&
                    !c.assignee &&
                    c.owner_type !== 'ai' &&
                    !c.pending_handoff_id && (
                        <Button
                            size="sm"
                            disabled={pending}
                            onClick={() => assign(me)}
                            shortcut="d"
                            data-testid="assign-me"
                        >
                            <Hand /> {t('inbox.thread.takeIt')}
                        </Button>
                    )}
                {canAssign && (
                    <Combobox
                        className="h-8 w-auto max-w-40 sm:max-w-52"
                        aria-label={t(
                            mine
                                ? 'inbox.thread.handOver'
                                : 'inbox.filters.assignee',
                        )}
                        value={c.assignee?.id ?? NOBODY}
                        disabled={pending}
                        onValueChange={(v) => {
                            if (v === (c.assignee?.id ?? NOBODY)) return;
                            assign(v === NOBODY ? null : v);
                        }}
                        options={assignees(c, me, users, {
                            nobody: t('inbox.filters.unassigned'),
                            me: t('inbox.thread.me'),
                            hint: (u) =>
                                [
                                    departments &&
                                        t(`departments.status.${u.status}`),
                                    t('inbox.thread.openChats', {
                                        count: u.open,
                                    }),
                                ]
                                    .filter(Boolean)
                                    .join(' · '),
                        })}
                    />
                )}
                {canReply && <NoReplyButton c={c} />}
                <TransferButton c={c} />
                {openTickets !== null && (
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onTickets}
                        shortcut="t"
                        data-shortcut-label={t('tickets.new')}
                        data-testid="ticket-open"
                    >
                        <TicketIcon />
                        {openTickets > 0 && (
                            <span
                                aria-hidden
                                className="tabular-nums sm:hidden"
                            >
                                {openTickets}
                            </span>
                        )}
                        <span className="sr-only sm:not-sr-only">
                            {openTickets > 0
                                ? t('inbox.tickets.open', {
                                      count: openTickets,
                                  })
                                : t('tickets.new')}
                        </span>
                    </Button>
                )}
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:ml-auto">
                    {c.overdue && (
                        <Badge
                            variant="destructive"
                            data-testid="conversation-overdue"
                        >
                            {t('inbox.list.overdue')}
                        </Badge>
                    )}
                    <SLABadge sla={sla} />
                    {c.window_open && c.window_expires_at ? (
                        <span
                            className="inline-flex items-center gap-1 text-success"
                            title={t('inbox.thread.windowHint')}
                        >
                            <Clock className="size-3.5" />
                            {t('inbox.thread.windowUntil', {
                                time: formatDateTime(c.window_expires_at),
                            })}
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5" />
                            {t('inbox.thread.windowClosed')}
                        </span>
                    )}
                </div>
            </div>
        </header>
    );
}

function assignees(
    c: Conversation,
    me: string,
    users: Assignee[],
    text: { nobody: string; me: string; hint: (u: Assignee) => string },
) {
    const all = new Map<string, { label: string; hint?: string }>([
        [NOBODY, { label: text.nobody }],
        [me, { label: text.me }],
    ]);
    for (const u of users)
        all.set(u.id, {
            label: u.id === me ? text.me : u.name,
            hint: text.hint(u),
        });
    if (c.assignee && !all.has(c.assignee.id))
        all.set(c.assignee.id, { label: c.assignee.name });
    return [...all].map(([value, o]) => ({ value, ...o }));
}

const MODES: ConversationAIMode[] = [
    'off',
    'suggest',
    'auto_reply',
    'awaiting_approval',
];

/** Who answers (a person or the AI) and how far the AI may go. */
function OwnerPicker({
    c,
    canReply,
    handedOver,
}: {
    c: Conversation;
    canReply: boolean;
    handedOver: boolean;
}) {
    const t = useT();
    const { store } = useInbox();
    const [open, setOpen] = useState(false);
    const [pending, start] = useTransition();
    const run = (fn: () => Promise<Parameters<typeof notify>[0]>) =>
        start(async () => {
            notify(await fn());
            store.changed(c.id, [
                'conversation',
                'handoff',
                'drafts',
                'events',
            ]);
        });
    const ai = c.owner_type === 'ai';
    const badge = (
        <>
            <OraLogo />
            {ai
                ? t('inbox.ai.answers')
                : t('inbox.ai.modeIs', {
                      mode: t(`inbox.ai.mode.${c.ai_mode}`),
                  })}
        </>
    );
    return (
        <>
            {canReply ? (
                <Popover open={open} onOpenChange={setOpen}>
                    <PopoverTrigger asChild>
                        <Button
                            variant="outline"
                            size="sm"
                            title={t('inbox.ai.ownerLabel')}
                            data-testid="owner-badge"
                            data-owner={c.owner_type}
                        >
                            {badge}
                            <ChevronDown className="opacity-60" />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent
                        align="start"
                        className="w-72 space-y-3"
                        aria-label={t('inbox.ai.mode.label')}
                    >
                        <div className="text-sm font-medium">
                            {t('inbox.ai.mode.label')}
                        </div>
                        <RadioCards
                            aria-label={t('inbox.ai.mode.label')}
                            value={c.ai_mode}
                            disabled={pending}
                            className="gap-1.5"
                            onValueChange={(v) =>
                                run(() =>
                                    setAIModeAction(
                                        c.id,
                                        v as ConversationAIMode,
                                    ),
                                )
                            }
                            data-testid="ai-mode"
                        >
                            {MODES.map((m) => (
                                <RadioCard
                                    key={m}
                                    value={m}
                                    className="py-2"
                                    aria-label={t(`inbox.ai.mode.${m}`)}
                                >
                                    {t(`inbox.ai.mode.${m}`)}
                                </RadioCard>
                            ))}
                        </RadioCards>
                        {!ai && !c.pending_handoff_id && (
                            <Button
                                variant="outline"
                                className="w-full"
                                disabled={pending}
                                onClick={() => {
                                    setOpen(false);
                                    run(() => handOffAction(c.id, 'ai'));
                                }}
                                data-testid="hand-to-ai"
                            >
                                <OraLogo /> {t('inbox.ai.handToAI')}
                            </Button>
                        )}
                    </PopoverContent>
                </Popover>
            ) : (
                <Badge
                    variant="secondary"
                    data-testid="owner-badge"
                    data-owner={c.owner_type}
                >
                    {badge}
                </Badge>
            )}
            {canReply && (ai || (c.pending_handoff_id && !handedOver)) && (
                <Button
                    size="sm"
                    disabled={pending}
                    onClick={() => run(() => takeOverAction(c.id))}
                    shortcut="d"
                    data-testid="take-over"
                >
                    <Hand /> {t('inbox.ai.takeOver')}
                </Button>
            )}
            {c.ai_status === 'thinking' && (
                <span
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                    data-testid="ai-status"
                    data-status="thinking"
                >
                    <OraLive state="working" className="size-4" />{' '}
                    {t('inbox.ai.thinking')}
                </span>
            )}
            {c.ai_status === 'error' && (
                <span
                    className="inline-flex items-center gap-1 text-xs text-destructive"
                    data-testid="ai-status"
                    data-status="error"
                >
                    <AlertCircle className="size-3" />
                    {t('inbox.ai.error', {
                        detail: aiDetail(t, c.ai_status_detail) || '—',
                    })}
                </span>
            )}
        </>
    );
}
