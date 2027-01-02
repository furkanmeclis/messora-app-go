'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    memo,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    useSyncExternalStore,
    useTransition,
} from 'react';
import {
    AlertCircle,
    ArrowDown,
    Ban,
    Bot,
    Check,
    CheckCheck,
    Clock,
    ExternalLink,
    FileText,
    FlaskConical,
    HelpCircle,
    Image as ImageIcon,
    Inbox as InboxIcon,
    LayoutTemplate,
    MapPin,
    MessageSquare,
    Mic,
    Paperclip,
    PauseCircle,
    Plus,
    Reply as ReplyIcon,
    UserRoundCheck,
    Send,
    Smile,
    SmilePlus,
    Smartphone,
    StickyNote,
    Video,
    X,
    Zap,
} from 'lucide-react';
import { deliveryError } from '@/i18n/meta-terms';
import { BusyNotice } from '@/components/busy-notice';
import { AdReferrals } from '@/components/ad-referrals';
import { newIdempotencyKey, notify } from '@/components/notify';
import { OraLogo } from '@/components/ora/ora-icon';
import { orUndelivered, UnsentNotice, useUnsent } from '@/components/unsent';
import { useContextMenu } from '@/components/context-menu';
import { EmojiPicker, preloadEmojiPicker } from '@/components/emoji-picker';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { toast } from 'sonner';
import { MediaLibraryPicker } from '@/components/media-library/picker';
import { libraryPreviewSrc, messagePreviewSrc } from '@/lib/media-url';
import {
    matchQuickReplies,
    renderQuickReply,
    slashQuery,
} from '@/lib/quick-replies';
import { getAssetAction } from '../library/actions';
import { Label } from '@/components/ui/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
    useDisplayPrefs,
    useFormatDate,
    useFormatDateTime,
    useFormatTimeLabel,
} from '@/components/display-preferences';
import { formatTime } from '@/lib/format';
import { legacyTemplateName } from '@/lib/template-snapshot';
import { useT } from '@/i18n/client';
import type { MessageKey, Translate } from '@/i18n/translate';
import type { SampleContact } from '@/lib/templates';
import { cn } from '@/lib/utils';
import { isConsentReason } from '@/lib/consent';
import { waited, windowLeft } from '@/lib/waiting';
import { canCorrect } from '@/lib/auto-replies';
import {
    AutoReplyButton,
    AutoReplyLabel,
    useAutoReplyCorrection,
} from './auto-reply';
import {
    draftedConversations,
    onDrafts,
    readDraft,
    writeDraft,
} from '@/lib/reply-drafts';
import { fromPhone, importEnd, isEdited } from '@/lib/coexistence';
import { contactAddress, contactLabel } from '@/lib/contact-label';
import { authorName, senderName, senderOf } from '@/lib/sender';
import {
    canReact,
    ownReaction,
    QUICK_REACTIONS,
    reactionBadge,
    withOwnReaction,
    type MessageReaction,
} from '@/lib/reactions';
import {
    byWamid,
    canQuote,
    isMediaType,
    quoteOf,
    type Quote,
} from '@/lib/quote';
import type {
    Conversation,
    ConversationNote,
    InboxMessage,
    MediaAsset,
    QuickReply,
    Schemas,
    Template,
} from '@/lib/types';
import type { ThreadData } from '@/lib/inbox-live';
import type { Assignee } from './page';
import { FileThumb } from '@/components/file-thumb';
import { useBackCloses } from '@/hooks/use-back-closes';
import { useInboxDepartments } from './departments-context';
import { canTake, RoutingBadge, TakeButton } from './routing-badge';
import { ListNoReplyButton, waitsForUs } from './no-reply-button';
import { ConsentBadge } from '../contacts/consent-badges';
import { ContactTags } from './contact-tags';
import { ContactAvatar } from './contact-avatar';
import { openedFromList, threadShown } from './enter-thread';
import { plainClick, useInbox, useInboxState } from './inbox-live';
import { ConversationHeader } from './conversation-header';
import { ContactCards } from './contact-cards';
import { OrdersPanel } from './orders-panel';
import { TicketPanel } from './ticket-panel';
import { ThreadImage, ThreadPlayer } from './message-media';
import { TemplateBubble } from './template-bubble';
import { TemplateComposer } from './template-composer';
import {
    ActivityTimeline,
    AutomationRuns,
    ContactAISwitch,
    DraftCard,
    EscalationBanner,
    isAIMessage,
    NoteBubble,
    NoteComposer,
} from './inbox-ai';
import { AISources } from './ai-sources';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { isNotice, unsupportedText } from '@/lib/unsupported';
import {
    addNoteAction,
    olderMessagesAction,
    reactAction,
    replyAction,
    typingAction,
    type Reply,
} from './actions';

/** The translated name of a WhatsApp message type, or the type itself. */
function kindLabel(t: Translate, type: string): string {
    const key = `overview.live.kinds.${type}` as MessageKey;
    const text = t(key);
    return text === key ? type : text;
}

/** A message's one-line preview; old template rows carried only a name. */
function previewText(
    t: Translate,
    { type, body, unsupported_kind }: NonNullable<Conversation['last_message']>,
): string {
    if (type === 'revoked') return t('inbox.status.revoked');
    if (type === 'unsupported') return unsupportedText(t, unsupported_kind);
    const name = type === 'template' ? legacyTemplateName(body) : undefined;
    if (name) return t('inbox.template.listLabel', { name });
    if (body) return body;
    const kind = kindLabel(t, type);
    return kind.charAt(0).toLocaleUpperCase() + kind.slice(1);
}

function inboxHref(query: string, extra: Record<string, string>): string {
    const q = new URLSearchParams(query);
    for (const [k, v] of Object.entries(extra)) {
        if (v) q.set(k, v);
        else q.delete(k);
    }
    const s = q.toString();
    return s ? `/inbox?${s}` : '/inbox';
}

/** "Waiting 2 h", stronger after a day. */
function WaitingFor({
    since,
    now,
    overdue,
}: {
    since: string;
    now: number;
    overdue: boolean;
}) {
    const t = useT();
    const w = waited(since, now);
    return (
        <span
            className={cn(
                'ml-auto flex shrink-0 items-center gap-1 tabular-nums',
                overdue
                    ? 'font-medium text-destructive'
                    : w.unit !== 'minutes' &&
                          'font-medium text-amber-700 dark:text-amber-400',
            )}
            data-testid="list-waiting-since"
            data-overdue={overdue || undefined}
        >
            <Clock aria-hidden className="size-3" />
            {overdue && `${t('inbox.list.overdue')} · `}
            {t(`inbox.list.waiting.${w.unit}`, { count: w.count })}
        </span>
    );
}

/** How long the customer can still be written to freely. */
function WindowLeft({ c, now }: { c: Conversation; now: number }) {
    const t = useT();
    const left = windowLeft(c, now);
    if (!left) return null;
    const soon = left.unit === 'minutes' || left.count < 2;
    return (
        <span
            className={cn(
                'shrink-0 tabular-nums',
                soon && 'font-medium text-destructive',
            )}
            title={t('inbox.list.left.hint')}
            data-testid="list-window-left"
        >
            {t(`inbox.list.left.${left.unit}`, { count: left.count })}
        </span>
    );
}

// ── List ───────────────────────────────────────────────────────────────────

/** One conversation of the list; drawn again only when it changed. */
const ConversationRow = memo(function ConversationRow({
    c,
    query,
    selected,
    chosen,
    step,
    draft,
    canReply,
    me,
    now,
}: {
    c: Conversation;
    query: string;
    selected: boolean;
    /** While choosing conversations: whether this is one of them. */
    chosen?: boolean;
    /** J opens the next one, P the previous (K closes the open one). */
    step?: 'next' | 'previous';
    /** A reply begun and not sent. */
    draft?: string;
    canReply: boolean;
    me: string;
    now: number;
}) {
    const t = useT();
    const timeLabel = useFormatTimeLabel();
    const departments = useInboxDepartments();
    const { select, toggle } = useInbox();
    const name = contactLabel(t, c.contact);
    const last = c.last_message;
    return (
        <li className="relative">
            <Link
                href={inboxHref(query, { c: c.id })}
                // A row that moves up would load its page
                // ahead, for every message that arrives.
                prefetch={false}
                aria-current={selected ? 'true' : undefined}
                data-testid="conversation-item"
                onClick={(e) => {
                    if (!plainClick(e)) return;
                    e.preventDefault();
                    if (chosen !== undefined) return toggle(c.id);
                    openedFromList(e, c.id, selected);
                    select(c.id);
                }}
                {...(step === 'next' && {
                    'data-shortcut': 'j',
                    'data-shortcut-label': t('inbox.list.next'),
                })}
                {...(step === 'previous' && {
                    'data-shortcut': 'p',
                    'data-shortcut-label': t('inbox.list.previous'),
                })}
                className={cn(
                    'relative flex gap-3 border-b px-3 py-2.5 outline-none hover:bg-muted/60 focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                    c.unread_count > 0 && 'bg-primary/[0.04]',
                    (selected || chosen) && 'bg-muted',
                )}
            >
                {c.unread_count > 0 && (
                    <span
                        aria-hidden
                        className="absolute inset-y-0 left-0 w-0.5 bg-primary"
                    />
                )}
                {chosen === undefined ? (
                    <ContactAvatar
                        name={name}
                        id={c.contact.id}
                        className="mt-0.5"
                    />
                ) : (
                    // The row is the button; this shows it.
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center">
                        <Checkbox
                            checked={chosen}
                            tabIndex={-1}
                            aria-hidden
                            className="pointer-events-none"
                        />
                    </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center justify-between gap-2">
                        <span
                            className={cn(
                                'truncate text-sm',
                                c.unread_count > 0 && 'font-semibold',
                            )}
                        >
                            {name}
                        </span>
                        <time
                            dateTime={c.last_message_at}
                            className={cn(
                                'shrink-0 text-xs tabular-nums',
                                c.unread_count > 0
                                    ? 'font-medium text-primary'
                                    : 'text-muted-foreground',
                            )}
                        >
                            {timeLabel(c.last_message_at)}
                        </time>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                        <span
                            className={cn(
                                'flex min-w-0 items-center gap-1 text-xs',
                                c.unread_count > 0
                                    ? 'font-medium text-foreground'
                                    : 'text-muted-foreground',
                            )}
                        >
                            {draft !== undefined ? (
                                <span
                                    className="shrink-0 font-medium text-destructive"
                                    data-testid="list-draft"
                                >
                                    {t('inbox.list.draft')}
                                </span>
                            ) : (
                                last?.direction === 'outbound' &&
                                last.status && (
                                    <span className="shrink-0">
                                        <Ticks
                                            status={
                                                last.status as InboxMessage['status']
                                            }
                                            testId={null}
                                        />
                                    </span>
                                )
                            )}
                            <span className="truncate">
                                {draft !== undefined
                                    ? draft
                                    : last
                                      ? (last.direction === 'outbound'
                                            ? `${senderName(t, senderOf(last, me))}: `
                                            : '') + previewText(t, last)
                                      : '—'}
                            </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                            <RoutingBadge c={c} />
                            {c.owner_type === 'ai' && (
                                <Badge
                                    className="h-4 gap-0.5 bg-violet-500/15 px-1.5 text-[10px] text-violet-700 dark:text-violet-300"
                                    data-testid="list-ai"
                                >
                                    <OraLogo className="size-3!" />
                                    {t('inbox.ai.aiLabel')}
                                </Badge>
                            )}
                            {c.pending_handoff_id && (
                                <Badge
                                    variant="outline"
                                    className="h-4 border-amber-500 px-1.5 text-[10px] text-amber-700 dark:text-amber-300"
                                    data-testid="list-waiting"
                                >
                                    {t('inbox.ai.waiting')}
                                </Badge>
                            )}
                            {c.status === 'closed' && (
                                <Badge
                                    variant="outline"
                                    className="h-4 px-1.5 text-[10px]"
                                >
                                    {t('inbox.filters.closed')}
                                </Badge>
                            )}
                            {c.unread_count > 0 && (
                                <Badge
                                    className="h-5 min-w-5 rounded-full px-1.5"
                                    aria-label={t('inbox.list.unread', {
                                        count: c.unread_count,
                                    })}
                                    data-testid="unread-count"
                                >
                                    {c.unread_count}
                                </Badge>
                            )}
                        </span>
                    </span>
                    {(c.assignee ||
                        c.waiting_since ||
                        c.pending_handoff_id ||
                        canTake(departments, c)) && (
                        <span
                            className={cn(
                                'flex h-6 items-center gap-2 text-[11px] text-muted-foreground',
                                // Room for the button beside.
                                canReply &&
                                    waitsForUs(c) &&
                                    !canTake(departments, c) &&
                                    'pr-7 pointer-coarse:h-9 pointer-coarse:pr-10',
                            )}
                        >
                            <span className="truncate">
                                {c.assignee
                                    ? t('inbox.list.assignedTo', {
                                          name:
                                              c.assignee.id === me
                                                  ? t('inbox.thread.me')
                                                  : c.assignee.name,
                                      })
                                    : t('inbox.filters.unassigned')}
                            </span>
                            {c.pending_handoff_id && c.status === 'open' && (
                                <WindowLeft c={c} now={now} />
                            )}
                            {c.waiting_since &&
                                c.owner_type !== 'ai' &&
                                !canTake(departments, c) && (
                                    <WaitingFor
                                        since={c.waiting_since}
                                        now={now}
                                        overdue={!!c.overdue}
                                    />
                                )}
                        </span>
                    )}
                </span>
            </Link>
            <span
                className="absolute right-3 bottom-2.5"
                hidden={chosen !== undefined}
            >
                <TakeButton c={c} />
                {canReply && waitsForUs(c) && !canTake(departments, c) && (
                    <ListNoReplyButton c={c} name={name} />
                )}
            </span>
        </li>
    );
});

export function ConversationList({
    query,
    filtered,
    search,
    narrowed,
    waiting,
    overdue,
    canReply,
    me,
}: {
    query: string;
    /** Whether a filter or a search narrows the list. */
    filtered: boolean;
    /** What is searched for ('' = no search). */
    search: string;
    /** Filters besides the search are on: they may hide the result. */
    narrowed: boolean;
    /** The list shows who waits for an answer, longest first. */
    waiting: boolean;
    /** The list shows who has waited too long. */
    overdue: boolean;
    canReply: boolean;
    me: string;
}) {
    const t = useT();
    const { store, chosen } = useInbox();
    const {
        rows: items,
        more,
        loadingMore: pending,
        selected,
        now,
        listBusy,
    } = useInboxState();
    const drafts = useSyncExternalStore(
        onDrafts,
        () => draftedConversations(me),
        () => '',
    ).split(',');

    const sentinel = useRef<HTMLDivElement>(null);
    const loadMore = () =>
        void store
            .loadMore()
            .catch((err: Error) =>
                toast.error(err.message || t('errors.API_UNREACHABLE')),
            );
    // The next page loads when the end of the list scrolls into view.
    useEffect(() => {
        const el = sentinel.current;
        if (!el || !more || pending) return;
        const io = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) loadMore();
            },
            { rootMargin: '200px' },
        );
        io.observe(el);
        return () => io.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the store has the latest cursor
    }, [more, pending]);

    if (listBusy) return <BusyNotice className="flex-1 py-12" />;
    if (items.length === 0) {
        return (
            <Empty className="flex-1 py-12">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <InboxIcon />
                    </EmptyMedia>
                    <EmptyTitle>
                        {search && narrowed
                            ? t('inbox.list.filteredOut', { q: search })
                            : t(
                                  search
                                      ? 'inbox.list.noMatch'
                                      : waiting
                                        ? 'inbox.list.nobodyWaits'
                                        : overdue
                                          ? 'inbox.list.nothingOverdue'
                                          : filtered
                                            ? 'inbox.list.noMatch'
                                            : 'inbox.list.empty',
                              )}
                    </EmptyTitle>
                    {!filtered && (
                        <EmptyDescription>
                            {t('inbox.list.emptyHint')}
                        </EmptyDescription>
                    )}
                </EmptyHeader>
                {filtered && (
                    <Button asChild size="sm" variant="outline">
                        {search && narrowed ? (
                            <Link
                                href={`/inbox?q=${encodeURIComponent(search)}`}
                                className="h-auto max-w-full py-1.5 whitespace-normal"
                            >
                                {t('inbox.list.searchAll', { q: search })}
                            </Link>
                        ) : (
                            <Link href="/inbox">
                                {t('inbox.filters.clear')}
                            </Link>
                        )}
                    </Button>
                )}
                {search && (
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-auto max-w-full py-1.5 whitespace-normal"
                        onClick={() =>
                            window.dispatchEvent(
                                new CustomEvent('messora:palette-open', {
                                    detail: search,
                                }),
                            )
                        }
                    >
                        {t('inbox.list.searchMessages', { q: search })}
                    </Button>
                )}
            </Empty>
        );
    }
    // J and P open the next and the previous one.
    const at = items.findIndex((c) => c.id === selected);
    return (
        <div className="min-h-0 flex-1 overflow-y-auto">
            <p className="sr-only" role="status">
                {t('inbox.list.shown', { count: items.length })}
            </p>
            <ul data-testid="conversation-list">
                {items.map((c, i) => (
                    <ConversationRow
                        key={c.id}
                        c={c}
                        query={query}
                        selected={c.id === selected}
                        chosen={chosen ? chosen.has(c.id) : undefined}
                        step={
                            i === at + 1
                                ? 'next'
                                : i === at - 1
                                  ? 'previous'
                                  : undefined
                        }
                        draft={
                            drafts.includes(c.id) && c.id !== selected
                                ? readDraft(me, c.id)
                                : undefined
                        }
                        canReply={canReply}
                        me={me}
                        now={now}
                    />
                ))}
            </ul>
            {more && (
                <div ref={sentinel} className="flex justify-center p-3">
                    {pending ? (
                        <Spinner />
                    ) : (
                        <Button variant="ghost" size="sm" onClick={loadMore}>
                            {t('inbox.list.loadMore')}
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}

// ── Thread ─────────────────────────────────────────────────────────────────

function Ticks({
    status,
    testId = 'ticks',
}: {
    status: InboxMessage['status'];
    testId?: string | null;
}) {
    const t = useT();
    const label = t(`inbox.status.${status}`);
    const icon =
        status === 'pending' || status === 'sending' ? (
            <Clock className="size-3.5" />
        ) : status === 'sent' ? (
            <Check className="size-3.5" />
        ) : status === 'delivered' ? (
            <CheckCheck className="size-3.5" />
        ) : status === 'read' ? (
            <CheckCheck className="size-3.5 text-sky-500" />
        ) : status === 'failed' ? (
            <AlertCircle className="size-3.5 text-destructive" />
        ) : status === 'deferred' ? (
            <Clock className="size-3.5 text-amber-600" />
        ) : status === 'held' ? (
            <PauseCircle className="size-3.5" />
        ) : status === 'skipped' ? (
            <Ban className="size-3.5 text-destructive" />
        ) : status === 'cancelled' ? (
            <Ban className="size-3.5" />
        ) : (
            <HelpCircle className="size-3.5" />
        );
    return (
        <span
            role="img"
            aria-label={label}
            title={label}
            data-testid={testId ?? undefined}
        >
            {icon}
        </span>
    );
}

function MediaView({
    conversationId,
    m,
}: {
    conversationId: string;
    m: InboxMessage;
}) {
    const t = useT();
    const md = m.media;
    if (!md) return null;
    if (md.status !== 'stored') {
        return (
            <p className="text-xs italic opacity-80">
                {md.status === 'failed'
                    ? t('inbox.media.failed')
                    : t('inbox.media.downloading')}
            </p>
        );
    }
    const src = `/bff/media/${conversationId}/${md.id}`;
    const alt =
        m.body || t('inbox.media.fromCustomer', { type: kindLabel(t, m.type) });
    if (m.type === 'image' || m.type === 'sticker') {
        const preview = messagePreviewSrc(conversationId, md.id);
        return (
            <ThreadImage
                srcs={
                    md.library_asset
                        ? [libraryPreviewSrc(md.id), preview]
                        : [preview]
                }
                original={src}
                alt={alt}
            />
        );
    }
    if (m.type === 'video') return <ThreadPlayer kind="video" src={src} />;
    if (m.type === 'audio')
        return (
            <ThreadPlayer
                kind="audio"
                src={src}
                label={t('inbox.media.voice')}
            />
        );
    return (
        <a
            href={src}
            className="flex items-center gap-2 rounded-md bg-black/5 p-2 underline-offset-2 hover:underline dark:bg-white/10"
            download={md.filename || undefined}
        >
            <FileText className="size-5 shrink-0" />{' '}
            <span className="truncate">
                {md.filename || t('inbox.media.download')}
            </span>
        </a>
    );
}

/** The page a message's link leads to; its picture comes from the API. */
function LinkPreviewCard({
    conversationId,
    preview: p,
}: {
    conversationId: string;
    preview: NonNullable<InboxMessage['link_preview']>;
}) {
    const host = URL.canParse(p.url) ? new URL(p.url).hostname : '';
    return (
        <a
            href={p.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            data-testid="link-preview"
            className="-mx-1 block max-w-80 overflow-hidden rounded-md bg-black/5 dark:bg-white/10"
        >
            {p.image && (
                // eslint-disable-next-line @next/next/no-img-element -- served by the BFF with the session, not optimisable
                <img
                    src={`/bff/media/${conversationId}/${p.image.id}`}
                    alt=""
                    width={p.image.width}
                    height={p.image.height}
                    className="max-h-44 w-full object-cover"
                    loading="lazy"
                />
            )}
            <span className="block space-y-0.5 px-2.5 py-2">
                <span className="line-clamp-2 font-medium break-words">
                    {p.title}
                </span>
                {p.description && (
                    <span className="line-clamp-2 text-xs break-words opacity-80">
                        {p.description}
                    </span>
                )}
                <span className="block truncate text-xs opacity-70">
                    {host}
                </span>
            </span>
        </a>
    );
}

/** The name of who reacted, for tooltips and the fallback line. */
function reactorName(t: Translate, r: MessageReaction, me: string): string {
    if (r.by.type === 'member' && r.by.member_id === me)
        return t('inbox.reactions.you');
    return r.by.name || t('inbox.reactions.business');
}

/**
 * A reaction to a message older than the loaded history (the API attaches
 * the others to their message): a compact line instead of a bubble.
 */
function ReactionLine({ m, contact }: { m: InboxMessage; contact: string }) {
    const t = useT();
    const out = m.direction === 'outbound';
    const emoji = m.reaction?.emoji ?? m.body;
    const name = out ? t('inbox.reactions.business') : contact;
    return (
        <li
            className={cn('flex', out ? 'justify-end' : 'justify-start')}
            data-testid="reaction-fallback"
            data-direction={m.direction}
        >
            <p className="rounded-md bg-white/80 px-2 py-0.5 text-xs text-[#54656f] shadow-sm dark:bg-[#182229] dark:text-[#8696a0]">
                {emoji
                    ? t('inbox.reactions.earlier', { name, emoji })
                    : t('inbox.reactions.earlierRemoved', { name })}
            </p>
        </li>
    );
}

/**
 * Something the customer did to a message (deleted it, edited it …): a line
 * between the messages, not one of them. Which message it was is not known.
 */
function NoticeLine({ m }: { m: InboxMessage }) {
    const t = useT();
    const prefs = useDisplayPrefs();
    const formatDateTime = useFormatDateTime();
    const [open, setOpen] = useState(false);
    const text = (
        <>
            {unsupportedText(t, m.unsupported_kind)}
            <span aria-hidden> · </span>
            <time
                dateTime={m.occurred_at}
                title={
                    m.unsupported_kind === 'revoke'
                        ? undefined
                        : formatDateTime(m.occurred_at)
                }
            >
                {formatTime(m.occurred_at, prefs)}
            </time>
        </>
    );
    const look =
        'rounded-md bg-white/80 px-2 py-0.5 text-center text-xs text-[#54656f] shadow-sm dark:bg-[#182229] dark:text-[#8696a0]';
    return (
        <li
            className="flex justify-center"
            data-testid="message-notice"
            data-kind={m.unsupported_kind}
        >
            {m.unsupported_kind === 'revoke' ? (
                <Tooltip open={open} onOpenChange={setOpen}>
                    <TooltipTrigger asChild>
                        {/* A tap opens it too; the tooltip alone closes on one. */}
                        <button
                            type="button"
                            className={cn(
                                look,
                                'cursor-help outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            )}
                            onPointerDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                                e.preventDefault();
                                setOpen(true);
                            }}
                        >
                            {text}
                        </button>
                    </TooltipTrigger>
                    <TooltipContent>
                        {t('inbox.unsupported.revokeHint')}
                    </TooltipContent>
                </Tooltip>
            ) : (
                <p className={look}>{text}</p>
            )}
        </li>
    );
}

/** The emoji badge overlapping the bottom edge of a bubble. */
function ReactionBadge({
    reactions,
    out,
    me,
}: {
    reactions: MessageReaction[];
    out: boolean;
    me: string;
}) {
    const t = useT();
    const badge = reactionBadge(reactions);
    if (!badge) return null;
    const label = t('inbox.reactions.badge', {
        list: reactions
            .map((r) => `${reactorName(t, r, me)} ${r.emoji}`)
            .join(', '),
    });
    return (
        <span
            role="img"
            aria-label={label}
            title={label}
            data-testid="reactions"
            className={cn(
                'absolute -bottom-3.5 flex items-center gap-0.5 rounded-full border border-black/5 bg-white px-1.5 py-0.5 text-sm leading-none shadow-sm dark:border-white/10 dark:bg-[#202c33]',
                out ? 'right-2' : 'left-2',
            )}
        >
            {badge.emojis.map((e) => (
                <span key={e}>{e}</span>
            ))}
            {badge.count > 1 && (
                <span className="ml-0.5 text-[11px] text-[#54656f] dark:text-[#8696a0]">
                    {badge.count}
                </span>
            )}
        </span>
    );
}

/** The classes of a bubble's hover actions (react, reply). */
const HOVER_ACTION =
    'size-7 shrink-0 rounded-full text-[#54656f] opacity-0 pointer-coarse:opacity-70 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 dark:text-[#8696a0]';

/**
 * The hover button that opens the quick reactions of a message; "+" opens
 * the full emoji picker in the same popover, as in WhatsApp.
 */
function ReactionPicker({
    own,
    tabStop,
    onReact,
}: {
    own?: string;
    tabStop?: boolean;
    onReact: (emoji: string) => void;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [full, setFull] = useState(false);
    const pick = (emoji: string) => {
        setOpen(false);
        setFull(false);
        onReact(emoji);
    };
    // Our reaction from the full picker sits after the quick ones, pressed,
    // so it can be removed the same way.
    const extra =
        own && !(QUICK_REACTIONS as readonly string[]).includes(own)
            ? own
            : undefined;
    const option = (e: string) => (
        <button
            key={e}
            type="button"
            className={cn(
                'flex size-9 items-center justify-center rounded-full text-xl transition-transform hover:scale-125 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                own === e && 'bg-muted',
            )}
            aria-pressed={own === e}
            aria-label={e}
            // Choosing the current emoji again removes it, as in WhatsApp.
            onClick={() => pick(own === e ? '' : e)}
            data-testid="reaction-option"
        >
            {e}
        </button>
    );
    return (
        <Popover
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (!o) setFull(false);
            }}
        >
            <PopoverTrigger asChild>
                <Button
                    size="icon"
                    variant="ghost"
                    className={HOVER_ACTION}
                    aria-label={t('inbox.reactions.react')}
                    title={t('inbox.reactions.react')}
                    onPointerEnter={preloadEmojiPicker}
                    onFocus={preloadEmojiPicker}
                    data-testid="react"
                    data-message-action="react"
                    tabIndex={tabStop ? undefined : -1}
                >
                    <SmilePlus className="size-4" />
                </Button>
            </PopoverTrigger>
            {full ? (
                <PopoverContent
                    className="w-auto overflow-hidden p-0"
                    side="top"
                    collisionPadding={16}
                    aria-label={t('inbox.reactions.menu')}
                >
                    <EmojiPicker onSelect={(e) => pick(own === e ? '' : e)} />
                </PopoverContent>
            ) : (
                <PopoverContent
                    className="flex w-auto items-center gap-0.5 rounded-full p-1"
                    side="top"
                    aria-label={t('inbox.reactions.menu')}
                >
                    {QUICK_REACTIONS.map(option)}
                    {extra && option(extra)}
                    <Button
                        size="icon"
                        variant="ghost"
                        className="size-9 rounded-full bg-muted/60"
                        aria-label={t('emoji.more')}
                        title={t('emoji.more')}
                        aria-haspopup="dialog"
                        onClick={() => setFull(true)}
                        data-testid="reaction-more"
                    >
                        <Plus className="size-4" />
                    </Button>
                    {own && (
                        <Button
                            size="icon"
                            variant="ghost"
                            className="size-9 rounded-full"
                            aria-label={t('inbox.reactions.remove')}
                            title={t('inbox.reactions.remove')}
                            onClick={() => pick('')}
                            data-testid="reaction-remove"
                        >
                            <X className="size-4" />
                        </Button>
                    )}
                </PopoverContent>
            )}
        </Popover>
    );
}

/** The icon of a quoted message's type, when it has one. */
function QuoteKindIcon({ type }: { type: string }) {
    const c = 'size-3.5 shrink-0';
    if (type === 'image' || type === 'sticker')
        return <ImageIcon className={c} />;
    if (type === 'video') return <Video className={c} />;
    if (type === 'audio') return <Mic className={c} />;
    if (type === 'document') return <FileText className={c} />;
    if (type === 'location') return <MapPin className={c} />;
    if (type === 'template') return <LayoutTemplate className={c} />;
    return null;
}

/** The name of a quoted message's type ("Photo"), for quotes without text. */
function quoteKind(t: Translate, type: string): string {
    const key = `inbox.quote.kinds.${type}` as MessageKey;
    const text = t(key);
    return text === key ? kindLabel(t, type) : text;
}

/** Who wrote the quoted message. */
const quoteAuthor = (t: Translate, q: Quote, contact: string) =>
    q.direction === 'inbound'
        ? contact
        : senderName(t, q.sender ?? { kind: 'team' });

/** What a quote shows: who wrote the message and a line of it. */
function QuoteContent({ quote, contact }: { quote: Quote; contact: string }) {
    const t = useT();
    const out = quote.direction === 'outbound';
    const media = isMediaType(quote.type) || quote.type === 'template';
    const text =
        quote.snippet ||
        (quote.type === 'document' ? quote.filename : undefined) ||
        quoteKind(t, quote.type);
    return (
        <>
            <span
                className={cn(
                    'block truncate text-xs font-semibold',
                    out
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-sky-700 dark:text-sky-400',
                )}
            >
                {quoteAuthor(t, quote, contact)}
            </span>
            <span className="flex min-w-0 items-start gap-1 text-xs opacity-80">
                {media && (
                    <span className="mt-px">
                        <QuoteKindIcon type={quote.type} />
                    </span>
                )}
                <span className="line-clamp-2 break-words">{text}</span>
            </span>
        </>
    );
}

/**
 * The quoted message inside a reply's bubble, as in WhatsApp. Clicking it
 * goes to the original (loading older history when needed).
 */
function QuotedBlock({
    quote,
    state,
    contact,
    onJump,
}: {
    /** The quoted message when it is loaded. */
    quote?: Quote | null;
    /** unknown: not loaded yet; searching; missing: not in the history. */
    state: 'loaded' | 'unknown' | 'searching' | 'missing';
    contact: string;
    onJump: () => void;
}) {
    const t = useT();
    const out = quote?.direction === 'outbound';
    const name = quote ? quoteAuthor(t, quote, contact) : '';
    return (
        <button
            type="button"
            onClick={onJump}
            disabled={state === 'missing' || state === 'searching'}
            aria-label={
                quote
                    ? t('inbox.quote.jump', { name })
                    : t('inbox.quote.earlier')
            }
            className={cn(
                'flex w-full min-w-0 flex-col items-stretch rounded-md border-l-4 bg-black/5 px-2 py-1 text-left transition-colors hover:bg-black/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:hover:bg-black/5 dark:bg-white/10 dark:hover:bg-white/15 dark:disabled:hover:bg-white/10',
                !quote
                    ? 'border-[#8696a0]'
                    : out
                      ? 'border-emerald-500'
                      : 'border-sky-500',
            )}
            data-testid="quoted"
            data-state={state}
        >
            {quote ? (
                <QuoteContent quote={quote} contact={contact} />
            ) : (
                <>
                    <span className="block truncate text-xs font-semibold text-[#54656f] dark:text-[#8696a0]">
                        {t('inbox.quote.earlier')}
                    </span>
                    <span
                        className="flex items-center gap-1 text-xs italic opacity-80"
                        aria-live="polite"
                    >
                        {state === 'searching' && (
                            <Spinner className="size-3" />
                        )}
                        {state === 'missing'
                            ? t('inbox.quote.unavailable')
                            : state === 'searching'
                              ? t('inbox.quote.searching')
                              : t('inbox.quote.earlierHint')}
                    </span>
                </>
            )}
        </button>
    );
}

/** The hover button that quotes a message in the composer. */
function ReplyButton({
    tabStop,
    onClick,
}: {
    tabStop?: boolean;
    onClick: () => void;
}) {
    const t = useT();
    return (
        <Button
            size="icon"
            variant="ghost"
            className={HOVER_ACTION}
            aria-label={t('inbox.quote.replyTo')}
            title={t('inbox.quote.reply')}
            onClick={onClick}
            data-testid="quote-reply"
            data-message-action="quote"
            tabIndex={tabStop ? undefined : -1}
        >
            <ReplyIcon className="size-4" />
        </Button>
    );
}

function Bubble({
    conversationId,
    m,
    me,
    contact,
    reactions,
    onReact,
    onQuote,
    quoted,
    onJump,
    highlighted,
    sources,
    canOpenSources,
    correctable,
    autoReplySettings,
    tabStop,
}: {
    conversationId: string;
    m: InboxMessage;
    me: string;
    contact: string;
    /** The message's reactions, with our pending one applied. */
    reactions: MessageReaction[];
    /** Set when we can react to the message. */
    onReact?: (emoji: string) => void;
    /** Set when we can reply to the message with a quote. */
    onQuote?: () => void;
    /** For a quoted reply: the quoted message and whether it is loaded. */
    quoted?: {
        quote: Quote | null;
        state: 'loaded' | 'unknown' | 'searching' | 'missing';
    };
    onJump?: () => void;
    /** Briefly marks the message (the target of a quote that was clicked). */
    highlighted?: boolean;
    /** What the AI's answer rests on. */
    sources: Schemas['AIAnswerSource'][];
    canOpenSources: boolean;
    /** We may say whether it is an automatic reply. */
    correctable: boolean;
    autoReplySettings?: string;
    /** Its buttons are in the Tab order (moveBetweenMessages). */
    tabStop?: boolean;
}) {
    const t = useT();
    const { busy: correcting, correct } = useAutoReplyCorrection(
        conversationId,
        m,
    );
    const automatic = !!m.auto_reply?.automatic;
    const menu = useContextMenu(() => {
        const items = [
            ...(onQuote
                ? [
                      {
                          id: 'quote-reply',
                          label: t('inbox.quote.reply'),
                          icon: ReplyIcon,
                          run: onQuote,
                      },
                  ]
                : []),
            ...(correctable
                ? [
                      {
                          id: 'auto-reply',
                          label: t(
                              automatic
                                  ? 'autoReplies.chat.markReal'
                                  : 'autoReplies.chat.markAutomatic',
                          ),
                          icon: automatic ? UserRoundCheck : Bot,
                          run: () => correct(!automatic),
                      },
                  ]
                : []),
        ];
        return items.length > 0 ? [items] : null;
    });
    const prefs = useDisplayPrefs();
    const formatDateTime = useFormatDateTime();
    const out = m.direction === 'outbound';
    const byAI = isAIMessage(m);
    const sender = senderOf(m, me);
    const at = m.direction === 'inbound' ? m.occurred_at : m.created_at;
    // Everybody's messages are on our side: who wrote it, unless it was me.
    const by = byAI ? (
        <p
            className="flex items-center gap-1 text-[11px] font-medium text-violet-700 dark:text-violet-300"
            data-testid="ai-label"
        >
            <OraLogo className="size-3.5" />
            {t('inbox.ai.aiLabel')}
        </p>
    ) : (
        out &&
        !fromPhone(m) &&
        sender.kind !== 'me' && (
            <p
                className="truncate text-[11px] font-medium opacity-70"
                data-testid="sent-by"
                aria-hidden
            >
                {senderName(t, sender)}
            </p>
        )
    );
    // Marked on my own too: the text alone reads like the campaign itself.
    const top = automatic ? (
        <AutoReplyLabel
            m={m}
            settingsHref={autoReplySettings}
            busy={correcting}
            onReal={correctable ? () => correct(false) : undefined}
        />
    ) : m.campaign_test ? (
        <>
            {by}
            <p
                className="flex items-center gap-1 text-[11px] font-medium opacity-80"
                data-testid="campaign-test"
            >
                <FlaskConical className="size-3" />
                {t('inbox.thread.campaignTest')}
            </p>
        </>
    ) : (
        by
    );
    // Deleted on WhatsApp: only that is said, whatever is still stored.
    const deleted = !!m.revoked_at;
    const failure = deliveryError(t, m.error_code, m.error_title);
    const footer = (
        <>
            {byAI && <AISources sources={sources} canOpen={canOpenSources} />}
            {m.status === 'skipped' && (
                <p
                    className="flex items-start gap-1 text-xs text-destructive"
                    data-testid="message-skipped"
                >
                    <Ban className="mt-0.5 size-3 shrink-0" />
                    {isConsentReason(m.error_code)
                        ? t(`consent.reasons.${m.error_code}`)
                        : m.error_code === 'replied_from_phone'
                          ? t('inbox.status.repliedFromPhone')
                          : m.error_code === 'automatic_replies_stopped'
                            ? t('inbox.status.repliesStopped')
                            : t('inbox.status.skipped')}
                </p>
            )}
            {m.status === 'failed' && failure && (
                <p className="flex items-start gap-1 text-xs text-destructive">
                    <AlertCircle className="mt-0.5 size-3 shrink-0" />
                    {failure}
                </p>
            )}
            <p className="flex items-center justify-end gap-1 text-[11px] opacity-60">
                {isEdited(m) && (
                    <span data-testid="message-edited">
                        {t('inbox.status.edited')} ·
                    </span>
                )}
                <time dateTime={at} title={formatDateTime(at)}>
                    {formatTime(at, prefs)}
                </time>
                {out && <Ticks status={m.status} />}
            </p>
        </>
    );
    const template = m.type === 'template' ? m.template : null;
    if (m.type === 'reaction') return <ReactionLine m={m} contact={contact} />;
    if (isNotice(m)) return <NoticeLine m={m} />;
    return (
        <li
            className={cn(
                'flex',
                out ? 'justify-end' : 'justify-start',
                reactions.length > 0 && 'pb-3.5',
            )}
            data-testid="message"
            data-id={m.id}
            data-wamid={m.wamid ?? undefined}
            data-direction={m.direction}
            data-status={m.status}
            data-ai={byAI ? 'true' : undefined}
            data-highlighted={highlighted ? 'true' : undefined}
        >
            <div
                className={cn(
                    'group flex max-w-[78%] min-w-0 items-center gap-1',
                    out && 'flex-row-reverse',
                )}
                {...menu}
            >
                {/* Side and colour say it to the eye only. */}
                <span className="sr-only">
                    {t('inbox.thread.sender', {
                        name: out ? senderName(t, sender) : contact,
                        time: formatDateTime(at),
                    })}
                </span>
                <div className="relative min-w-0">
                    <div
                        className={cn(
                            'rounded-lg text-sm shadow-sm transition-shadow duration-500',
                            highlighted &&
                                'ring-4 ring-sky-400/70 dark:ring-sky-500/60',
                            template
                                ? 'w-[20rem] max-w-full overflow-hidden'
                                : 'space-y-1 px-2.5 py-1.5',
                            out
                                ? 'rounded-tr-none bg-[#d9fdd3] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]'
                                : 'rounded-tl-none bg-white text-[#111b21] dark:bg-[#202c33] dark:text-[#e9edef]',
                            byAI &&
                                'bg-violet-100 ring-1 ring-violet-400/60 dark:bg-violet-950 dark:ring-violet-500/50',
                            (m.status === 'failed' || m.status === 'skipped') &&
                                'ring-1 ring-destructive/60',
                        )}
                    >
                        {template ? (
                            <TemplateBubble
                                conversationId={conversationId}
                                snapshot={template}
                                top={top}
                                chrome={footer}
                            />
                        ) : (
                            <>
                                {top}
                                {fromPhone(m) && (
                                    <p
                                        className="flex items-center gap-1 text-[11px] font-medium opacity-70"
                                        data-testid="from-phone"
                                    >
                                        <Smartphone className="size-3" />
                                        {t('inbox.status.fromPhone')}
                                    </p>
                                )}
                                {!deleted && quoted && (
                                    <QuotedBlock
                                        quote={quoted.quote}
                                        state={quoted.state}
                                        contact={contact}
                                        onJump={() => onJump?.()}
                                    />
                                )}
                                {!deleted && (
                                    <MediaView
                                        conversationId={conversationId}
                                        m={m}
                                    />
                                )}
                                {!deleted && m.link_preview && (
                                    <LinkPreviewCard
                                        conversationId={conversationId}
                                        preview={m.link_preview}
                                    />
                                )}
                                {!deleted && m.body && (
                                    <p className="break-words whitespace-pre-wrap">
                                        {m.body}
                                    </p>
                                )}
                                {(deleted || (!m.body && !m.media)) && (
                                    <p className="italic opacity-80">
                                        {deleted
                                            ? t('inbox.status.revoked')
                                            : m.placeholder
                                              ? t('inbox.status.viewInApp')
                                              : m.type === 'unsupported'
                                                ? unsupportedText(
                                                      t,
                                                      m.unsupported_kind,
                                                  )
                                                : t('inbox.media.missing', {
                                                      type: kindLabel(
                                                          t,
                                                          m.type,
                                                      ),
                                                  })}
                                    </p>
                                )}
                                {footer}
                            </>
                        )}
                    </div>
                    <ReactionBadge reactions={reactions} out={out} me={me} />
                </div>
                {(onReact || onQuote || correctable) && (
                    <div
                        className={cn(
                            'flex shrink-0 items-center',
                            out && 'flex-row-reverse',
                        )}
                    >
                        {onReact && (
                            <ReactionPicker
                                tabStop={tabStop}
                                own={ownReaction(reactions)}
                                onReact={onReact}
                            />
                        )}
                        {onQuote && (
                            <ReplyButton tabStop={tabStop} onClick={onQuote} />
                        )}
                        {correctable && (
                            <AutoReplyButton
                                automatic={automatic}
                                busy={correcting}
                                className={HOVER_ACTION}
                                tabStop={tabStop}
                                onClick={() => correct(!automatic)}
                            />
                        )}
                    </div>
                )}
            </div>
        </li>
    );
}

// Whether the panel stays beside the thread on a wide screen; kept while
// moving between conversations.
let docked = true;

type ThreadProps = {
    me: string;
    meName: string;
    users: Assignee[];
    /** Sees every conversation, not only their own and nobody's. */
    readAll: boolean;
    canReply: boolean;
    canAssign: boolean;
    canNote: boolean;
    backHref: string;
};

export function Thread(props: ThreadProps) {
    const t = useT();
    const { store, select } = useInbox();
    const { selected, thread, status, rows, threadBusy } = useInboxState();
    // The message a search result leads to.
    const focus = useSearchParams().get('m') ?? undefined;
    if (selected && status === 'loading' && threadBusy)
        return <BusyNotice className="h-full" />;
    if (selected && status === 'loading') {
        const row = rows.find((c) => c.id === selected);
        return (
            <div
                className="flex h-full flex-col"
                data-testid="thread-loading"
                role="status"
            >
                <p className="flex h-14 items-center border-b px-4 font-semibold">
                    {row && contactLabel(t, row.contact)}
                </p>
                <span className="flex flex-1 items-center justify-center bg-[#efeae2] dark:bg-[#0b141a]">
                    <Spinner />
                </span>
            </div>
        );
    }
    if (!selected || !thread) {
        const failed = status === 'failed';
        return (
            <Empty className="h-full">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <MessageSquare />
                    </EmptyMedia>
                    <EmptyTitle>
                        {failed
                            ? t('errors.API_UNREACHABLE')
                            : selected
                              ? t('inbox.thread.notFound')
                              : t('inbox.thread.select')}
                    </EmptyTitle>
                    {!failed && (
                        <EmptyDescription>
                            {selected
                                ? t('inbox.thread.notFoundHint')
                                : t('inbox.thread.selectHint')}
                        </EmptyDescription>
                    )}
                </EmptyHeader>
                {failed && (
                    <Button
                        size="sm"
                        onClick={() => store.open(selected, true)}
                    >
                        {t('common.retry')}
                    </Button>
                )}
                {selected && (
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => select(undefined, true)}
                    >
                        {t('inbox.thread.back')}
                    </Button>
                )}
            </Empty>
        );
    }
    return <OpenThread key={selected} data={thread} focus={focus} {...props} />;
}

type PanelTab = 'customer' | 'orders' | 'activity' | 'tickets';

/** The thread with its panel: beside it on a wide screen, over it on a
 * narrow one. */
function OpenThread({
    data,
    me,
    meName,
    users,
    readAll,
    canReply,
    canAssign,
    canNote,
    backHref,
    focus,
}: ThreadProps & {
    data: ThreadData;
    /** The message a search result leads to. */
    focus?: string;
}) {
    const t = useT();
    const [dock, setDock] = useState(docked);
    const [sheet, setSheet] = useState(false);
    useBackCloses(sheet, () => setSheet(false));
    const [tab, setTab] = useState<PanelTab>('customer');
    const show = (next?: PanelTab) => {
        if (next) setTab(next);
        if (window.matchMedia('(min-width: 1280px)').matches) {
            docked = next ? true : !dock;
            setDock(docked);
        } else setSheet(true);
    };
    const panel = (
        <ContactPanel
            data={data}
            me={me}
            canNote={canNote}
            tab={tab}
            onTab={setTab}
        />
    );
    return (
        <div
            className={cn(
                'grid h-full min-h-0 grid-cols-1',
                dock && 'xl:grid-cols-[minmax(0,1fr)_20rem]',
            )}
        >
            <ThreadMain
                data={data}
                me={me}
                meName={meName}
                users={users}
                canReply={canReply}
                focus={focus}
                header={
                    <ConversationHeader
                        c={data.conversation}
                        sla={data.sla}
                        openTickets={
                            data.tickets &&
                            data.tickets.filter((x) => x.status !== 'closed')
                                .length
                        }
                        handedOver={!!data.pendingHandoff}
                        me={me}
                        users={users}
                        readAll={readAll}
                        canReply={canReply}
                        canAssign={canAssign}
                        backHref={backHref}
                        panelOpen={dock}
                        onPanel={() => show()}
                        onTickets={() => show('tickets')}
                    />
                }
            />
            {dock && (
                <aside
                    className="hidden min-h-0 overflow-y-auto border-l p-4 xl:block"
                    aria-label={t('inbox.panel.title')}
                >
                    {panel}
                </aside>
            )}
            <Sheet open={sheet} onOpenChange={setSheet}>
                <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-md">
                    <SheetHeader>
                        <SheetTitle>{t('inbox.panel.title')}</SheetTitle>
                    </SheetHeader>
                    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
                        {panel}
                    </div>
                </SheetContent>
            </Sheet>
        </div>
    );
}

function ThreadMain({
    data,
    me,
    meName,
    users,
    canReply,
    focus,
    header,
}: {
    data: ThreadData;
    me: string;
    meName: string;
    users: Assignee[];
    canReply: boolean;
    focus?: string;
    header: React.ReactNode;
}) {
    const t = useT();
    const { store } = useInbox();
    const formatDate = useFormatDate();
    const c = data.conversation;
    const [older, setOlder] = useState<InboxMessage[]>([]);
    const [olderCursor, setOlderCursor] = useState<string | undefined>();
    const [loadedOlder, setLoadedOlder] = useState(false);
    const [pending, startTransition] = useTransition();
    const scroller = useRef<HTMLDivElement>(null);
    const topSentinel = useRef<HTMLDivElement>(null);
    const anchor = useRef<{ height: number; top: number } | null>(null);
    const nearBottom = useRef(true);
    const seenNewest = useRef('');
    const [unseen, setUnseen] = useState(false);
    const [today] = useState(() => Date.now());
    // Our reactions not yet in the loaded history, by message id ('' =
    // removed): shown at once, dropped once the history has them.
    const [ownPending, setOwnPending] = useState<
        Record<string, { emoji: string; settled: boolean }>
    >({});
    // The message being replied to (the composer's quote bar).
    const [quote, setQuote] = useState<InboxMessage | null>(null);
    // The message a clicked quote leads to, marked for a moment.
    const [highlight, setHighlight] = useState<string | null>(null);
    // Quoted messages being looked for in older pages, and those that are
    // not in the history at all.
    const [seeking, setSeeking] = useState<string | null>(null);
    const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
    const jumpTo = useRef<string | null>(null);

    // The API pages newest first; the thread reads oldest first.
    const recentIds = new Set(data.messages.map((m) => m.id));
    const messages = [
        ...older.filter((m) => !recentIds.has(m.id)).reverse(),
        ...[...data.messages].reverse(),
    ];
    const next = loadedOlder ? olderCursor : data.nextCursor;
    const newest = data.messages[0]?.id ?? '';
    const newestNote = data.convNotes[0]?.id ?? '';
    // Internal notes sit in the thread by time, within the loaded messages.
    const msgAt = (m: InboxMessage) =>
        m.direction === 'inbound' ? m.occurred_at : m.created_at;
    const oldestAt = messages[0] ? msgAt(messages[0]) : '';
    const entries: (
        | { kind: 'm'; m: InboxMessage; at: string }
        | { kind: 'n'; n: ConversationNote; at: string }
    )[] = [
        ...messages.map((m) => ({ kind: 'm' as const, m, at: msgAt(m) })),
        ...data.convNotes
            .filter((n) => !next || n.created_at >= oldestAt)
            .map((n) => ({ kind: 'n' as const, n, at: n.created_at })),
    ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    const imported = importEnd(
        entries.map((e) => (e.kind === 'm' ? e.m : undefined)),
    );
    const draft = data.drafts.find((d) => d.status === 'pending');
    const sourcesOf = (usage: string | null | undefined) =>
        usage ? data.aiSources.filter((s) => s.ai_usage_id === usage) : [];

    // A refreshed history (the action's revalidation or a realtime event)
    // carries our settled reactions; older pages keep their local copy.
    useEffect(() => {
        const recent = new Set(data.messages.map((m) => m.id));
        setOwnPending((p) => {
            const next = Object.fromEntries(
                Object.entries(p).filter(
                    ([id, v]) => !(v.settled && recent.has(id)),
                ),
            );
            return Object.keys(next).length === Object.keys(p).length
                ? p
                : next;
        });
    }, [data.messages]);

    const reactionsOf = (m: InboxMessage): MessageReaction[] => {
        const base = m.reactions ?? [];
        const p = ownPending[m.id];
        if (!p) return base;
        return withOwnReaction(
            base,
            p.emoji,
            {
                type: 'member',
                member_id: me,
                name: meName,
            },
            new Date().toISOString(),
        );
    };
    const react = (m: InboxMessage, emoji: string) => {
        setOwnPending((p) => ({ ...p, [m.id]: { emoji, settled: false } }));
        void orUndelivered(
            () => reactAction(c.id, m.id, emoji, newIdempotencyKey()),
            t('inbox.unsent.toast'),
        ).then((r) => {
            const ok = notify(r);
            store.changed(c.id, ['messages']);
            setOwnPending((p) => {
                const { [m.id]: mine, ...rest } = p;
                if (!mine || mine.emoji !== emoji) return p; // a newer choice
                return ok
                    ? { ...rest, [m.id]: { emoji, settled: true } }
                    : rest;
            });
        });
    };
    const lastUsable = messages.findLast((m) => canQuote(m, c.window_open))?.id;
    const contactName = contactLabel(t, c.contact);
    const loadedByWamid = byWamid(messages);

    /** The quote shown in m's bubble, when m replies to a message. */
    const quotedOf = (m: InboxMessage) => {
        const w = m.reply_to_wamid;
        if (!w) return undefined;
        const target = loadedByWamid.get(w);
        if (target)
            return { quote: quoteOf(target, me), state: 'loaded' as const };
        return {
            quote: null,
            state: missing.has(w)
                ? ('missing' as const)
                : seeking === w
                  ? ('searching' as const)
                  : ('unknown' as const),
        };
    };

    /** Scrolls to the message with this id and marks it for a moment. */
    const reveal = (id: string) => {
        const el = scroller.current?.querySelector<HTMLElement>(
            `[data-testid="message"][data-id="${id}"]`,
        );
        if (!el) return;
        const reduce = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;
        // Only the thread moves: scrollIntoView would also shift the page
        // around it.
        const box = scroller.current as HTMLElement;
        const from = box.getBoundingClientRect();
        const to = el.getBoundingClientRect();
        nearBottom.current = false;
        box.scrollTo({
            top:
                box.scrollTop +
                (to.top - from.top) -
                Math.max(0, (from.height - to.height) / 2),
            behavior: reduce ? 'auto' : 'smooth',
        });
        setHighlight(id);
    };

    /**
     * Goes to the quoted message: at once when it is loaded, otherwise after
     * loading older pages until it turns up (at most 20 pages, 1,000
     * messages), or marks it as not available.
     */
    const goToQuoted = async (wamid: string) => {
        const target = loadedByWamid.get(wamid);
        if (target) return reveal(target.id);
        if (missing.has(wamid)) return;
        await seek(wamid, (m) => m.wamid === wamid);
    };
    const seek = async (wanted: string, is: (m: InboxMessage) => boolean) => {
        if (seeking || pending) return;
        setSeeking(wanted);
        try {
            let cursor = next;
            const found: InboxMessage[] = [];
            let hit: InboxMessage | undefined;
            for (let page = 0; cursor && !hit && page < 20; page++) {
                const r = await olderMessagesAction(c.id, cursor);
                if (!notify(r)) return;
                found.push(...r.data.items);
                hit = r.data.items.find(is);
                cursor = r.data.next;
            }
            if (found.length > 0) {
                setOlder((o) => {
                    const have = new Set(o.map((m) => m.id));
                    return [...o, ...found.filter((m) => !have.has(m.id))];
                });
                setOlderCursor(cursor);
                setLoadedOlder(true);
            }
            if (hit) jumpTo.current = hit.id;
            else setMissing((s) => new Set(s).add(wanted));
        } finally {
            setSeeking(null);
        }
    };

    useEffect(() => threadShown(c.id), [c.id]);

    // A search result leads to its message, not to the end of the chat.
    useEffect(() => {
        if (!focus) return;
        if (messages.some((m) => m.id === focus)) reveal(focus);
        else void seek(focus, (m) => m.id === focus);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
    }, [focus]);

    // A quoted message found in older pages: go to it once it is rendered.
    useEffect(() => {
        const id = jumpTo.current;
        if (!id) return;
        jumpTo.current = null;
        reveal(id);
    }, [older.length]);

    // The mark fades after a moment, as in WhatsApp.
    useEffect(() => {
        if (!highlight) return;
        const timer = setTimeout(() => setHighlight(null), 1600);
        return () => clearTimeout(timer);
    }, [highlight]);

    // A closed window cannot carry a quoted reply.
    const activeQuote =
        canReply && quote && canQuote(quote, c.window_open) ? quote : null;

    const toBottom = (smooth = false) => {
        const el = scroller.current;
        if (el)
            el.scrollTo({
                top: el.scrollHeight,
                behavior: smooth ? 'smooth' : 'auto',
            });
        setUnseen(false);
    };

    // A new message: follow it when the reader is at the bottom, otherwise
    // offer a jump instead of moving the text they are reading.
    useEffect(() => {
        // What we just sent is followed too: nobody calls that "new".
        const mine = data.messages[0]?.direction === 'outbound';
        const sent = newest !== seenNewest.current && mine;
        seenNewest.current = newest;
        if (nearBottom.current || sent) toBottom();
        else setUnseen(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the newest message decides
    }, [newest, newestNote]);

    // A photo or a preview that loads later makes the thread longer: stay at
    // the end when the reader is there.
    const list = useRef<HTMLOListElement>(null);
    useEffect(() => {
        const el = list.current;
        if (!el) return;
        const ro = new ResizeObserver(() => {
            if (nearBottom.current && !anchor.current) toBottom();
        });
        ro.observe(el);
        // The reply box growing (or a phone's keyboard) makes it shorter.
        if (scroller.current) ro.observe(scroller.current);
        return () => ro.disconnect();
    }, []);

    const loadOlder = () => {
        const el = scroller.current;
        if (!next || pending || seeking || !el) return;
        anchor.current = { height: el.scrollHeight, top: el.scrollTop };
        startTransition(async () => {
            const r = await olderMessagesAction(c.id, next);
            if (notify(r)) {
                setOlder((o) => [...o, ...r.data.items]);
                setOlderCursor(r.data.next);
                setLoadedOlder(true);
            }
        });
    };

    // Older messages are inserted above: keep the visible ones in place.
    useLayoutEffect(() => {
        const el = scroller.current;
        const a = anchor.current;
        if (!el || !a) return;
        el.scrollTop = el.scrollHeight - a.height + a.top;
        anchor.current = null;
    }, [older.length]);

    // Scrolling near the top loads the previous page, like WhatsApp.
    useEffect(() => {
        const el = topSentinel.current;
        const root = scroller.current;
        if (!el || !root || !next) return;
        const io = new IntersectionObserver(
            (e) => {
                if (e.some((x) => x.isIntersecting)) loadOlder();
            },
            { root, rootMargin: '300px 0px 0px 0px' },
        );
        io.observe(el);
        return () => io.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- loadOlder reads the latest cursor
    }, [next, pending]);

    const dayLabel = (iso: string) => {
        const d = formatDate(iso);
        if (d === formatDate(new Date(today).toISOString()))
            return t('inbox.thread.today');
        if (d === formatDate(new Date(today - 86_400_000).toISOString()))
            return t('inbox.thread.yesterday');
        return d;
    };

    return (
        <div id="conversation-thread" className="flex min-h-0 min-w-0 flex-col">
            {header}
            {data.pendingHandoff && (
                <EscalationBanner
                    c={c}
                    handoff={data.pendingHandoff}
                    canReply={canReply}
                />
            )}
            <div className="relative min-h-0 flex-1">
                <div
                    ref={scroller}
                    className="h-full overflow-y-auto bg-[#efeae2] px-3 py-4 dark:bg-[#0b141a]"
                    tabIndex={0}
                    role="region"
                    data-thread-messages
                    aria-label={t('inbox.thread.messages')}
                    onScroll={(e) => {
                        const el = e.currentTarget;
                        nearBottom.current =
                            el.scrollHeight - el.scrollTop - el.clientHeight <
                            120;
                        if (nearBottom.current && unseen) setUnseen(false);
                    }}
                >
                    {next && (
                        <div
                            ref={topSentinel}
                            className="mb-3 flex justify-center"
                        >
                            {pending ? (
                                <Spinner />
                            ) : (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={loadOlder}
                                >
                                    {t('inbox.thread.loadOlder')}
                                </Button>
                            )}
                        </div>
                    )}
                    <ol
                        ref={list}
                        className="mx-auto max-w-3xl space-y-1.5"
                        aria-live="polite"
                        data-testid="thread"
                        onKeyDown={moveBetweenMessages}
                    >
                        {entries.map((e, i) => {
                            const prev = entries[i - 1];
                            const newDay =
                                !prev ||
                                formatDate(prev.at) !== formatDate(e.at);
                            return (
                                <MessageWithDay
                                    key={e.kind === 'm' ? e.m.id : e.n.id}
                                    day={newDay ? dayLabel(e.at) : null}
                                    importEnd={i === imported}
                                >
                                    {e.kind === 'm' ? (
                                        <Bubble
                                            conversationId={c.id}
                                            m={e.m}
                                            me={me}
                                            contact={contactName}
                                            reactions={reactionsOf(e.m)}
                                            onReact={
                                                canReply &&
                                                canReact(e.m, c.window_open)
                                                    ? (emoji) =>
                                                          react(e.m, emoji)
                                                    : undefined
                                            }
                                            onQuote={
                                                canReply &&
                                                canQuote(e.m, c.window_open)
                                                    ? () => setQuote(e.m)
                                                    : undefined
                                            }
                                            quoted={quotedOf(e.m)}
                                            onJump={() => {
                                                const w = e.m.reply_to_wamid;
                                                if (w) void goToQuoted(w);
                                            }}
                                            highlighted={highlight === e.m.id}
                                            sources={sourcesOf(e.m.ai_usage_id)}
                                            canOpenSources={data.canOpenSources}
                                            correctable={
                                                canReply &&
                                                !!c.auto_reply_recognition &&
                                                canCorrect(e.m)
                                            }
                                            autoReplySettings={
                                                data.autoReplySettings
                                            }
                                            tabStop={e.m.id === lastUsable}
                                        />
                                    ) : (
                                        <NoteBubble n={e.n} />
                                    )}
                                </MessageWithDay>
                            );
                        })}
                    </ol>
                </div>
                {unseen && (
                    <Button
                        size="sm"
                        className="absolute right-4 bottom-4 rounded-full shadow-md"
                        onClick={() => toBottom(true)}
                    >
                        <ArrowDown /> {t('inbox.thread.newMessages')}
                    </Button>
                )}
            </div>
            <div className="space-y-2 border-t bg-background p-3">
                {draft && (
                    <DraftCard
                        c={c}
                        draft={draft}
                        canReply={canReply}
                        sources={
                            <AISources
                                sources={sourcesOf(draft.ai_usage_id)}
                                canOpen={data.canOpenSources}
                            />
                        }
                    />
                )}
                {canReply ? (
                    <ReplyBox
                        c={c}
                        templates={data.templates}
                        quickReplies={data.quickReplies}
                        me={me}
                        colleagues={users.filter((u) => u.id !== me)}
                        agentName={meName}
                        contact={sampleOf(data)}
                        contactName={contactName}
                        quote={activeQuote}
                        onClearQuote={() => setQuote(null)}
                        newest={newest}
                    />
                ) : (
                    <p className="text-sm text-muted-foreground">
                        {t('inbox.thread.cannotReply')}
                    </p>
                )}
            </div>
        </div>
    );
}

/**
 * Arrow up and down go from a message's button to the same button of the
 * message before or after: only the newest message's buttons are Tab stops,
 * so the reply box is not dozens of presses away.
 */
function moveBetweenMessages(e: React.KeyboardEvent<HTMLElement>) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const from = (e.target as HTMLElement).closest<HTMLElement>(
        '[data-message-action]',
    );
    if (!from) return;
    const all = [
        ...e.currentTarget.querySelectorAll<HTMLElement>(
            `[data-message-action="${from.dataset.messageAction}"]`,
        ),
    ];
    const to = all[all.indexOf(from) + (e.key === 'ArrowUp' ? -1 : 1)];
    if (!to) return;
    e.preventDefault();
    to.focus();
}

function MessageWithDay({
    day,
    importEnd: ends,
    children,
}: {
    day: string | null;
    /** The chat transferred from the phone ends with this entry. */
    importEnd: boolean;
    children: React.ReactNode;
}) {
    const t = useT();
    return (
        <>
            {day && (
                <li className="flex justify-center py-1">
                    <span className="rounded-md bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-[#54656f] shadow-sm dark:bg-[#182229] dark:text-[#8696a0]">
                        {day}
                    </span>
                </li>
            )}
            {children}
            {ends && (
                <li
                    className="flex items-center gap-3 py-2 text-[11px] text-[#54656f] dark:text-[#8696a0]"
                    data-testid="import-end"
                >
                    <span className="h-px flex-1 bg-current opacity-25" />
                    <span className="flex items-center gap-1 text-center">
                        <Smartphone className="size-3 shrink-0" />
                        {t('inbox.status.importEnd')}
                    </span>
                    <span className="h-px flex-1 bg-current opacity-25" />
                </li>
            )}
        </>
    );
}

function sampleOf(data: ThreadData): SampleContact {
    const c = data.contact;
    const name =
        data.conversation.contact.name ||
        data.conversation.contact.profile_name;
    return c
        ? { ...c, name: c.name || c.profile_name }
        : { name, phone: data.conversation.contact.phone };
}

/** The quote bar above the composer: the message the reply quotes. */
function QuoteBar({
    quote,
    contact,
    onClose,
}: {
    quote: Quote;
    contact: string;
    onClose: () => void;
}) {
    const t = useT();
    const name = quoteAuthor(t, quote, contact);
    return (
        <div
            className="flex items-center gap-2 rounded-lg border bg-muted/50 p-1.5 pl-2"
            role="group"
            aria-label={t('inbox.quote.replyingTo', { name })}
            data-testid="quote-bar"
        >
            <ReplyIcon className="size-4 shrink-0 text-muted-foreground" />
            <div
                className={cn(
                    'min-w-0 flex-1 rounded-md border-l-4 bg-background/70 px-2 py-1',
                    quote.direction === 'outbound'
                        ? 'border-emerald-500'
                        : 'border-sky-500',
                )}
            >
                <QuoteContent quote={quote} contact={contact} />
            </div>
            <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 shrink-0"
                aria-label={t('inbox.quote.cancel')}
                title={t('inbox.quote.cancel')}
                onClick={onClose}
                data-testid="quote-cancel"
            >
                <X />
            </Button>
        </div>
    );
}

/** The composer's emoji button: the full picker, inserting at the caret. */
function ComposerEmoji({
    onPick,
    onClose,
}: {
    onPick: (emoji: string) => void;
    onClose: () => void;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    return (
        <Popover
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (!o) onClose();
            }}
        >
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t('emoji.open')}
                    title={t('emoji.open')}
                    onPointerEnter={preloadEmojiPicker}
                    onFocus={preloadEmojiPicker}
                    data-testid="composer-emoji"
                >
                    <Smile />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                side="top"
                collisionPadding={16}
                className="w-auto overflow-hidden p-0"
                aria-label={t('emoji.picker')}
                // Focus goes back to the text, not to this button.
                onCloseAutoFocus={(e) => e.preventDefault()}
            >
                <EmojiPicker onSelect={onPick} />
            </PopoverContent>
        </Popover>
    );
}

/** A message as it was sent, with the message it quotes. */
type Outgoing = {
    reply: Reply;
    replyTo?: string;
    /** The newest message shown when it was sent. */
    seen?: string;
};

/** Sending the same again is the same message, whatever came in since. */
const sameOutgoing = ({ reply, replyTo }: Outgoing) => ({ reply, replyTo });

/** Says that somebody else answered in the meantime; it can be sent anyway. */
function AdvancedDialog({
    author,
    onClose,
    onSend,
}: {
    author: Schemas['MessageAuthor'] | null;
    onClose: () => void;
    onSend: () => void;
}) {
    const t = useT();
    // The text stays while the dialog closes.
    const [shown, setShown] = useState(author);
    if (author && author !== shown) setShown(author);
    return (
        <AlertDialog open={!!author} onOpenChange={(o) => !o && onClose()}>
            <AlertDialogContent data-testid="conversation-advanced">
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {t('clickfix.advanced.title')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {t('clickfix.advanced.body', {
                            author: shown ? authorName(t, shown) : '',
                        })}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>
                        {t('clickfix.advanced.back')}
                    </AlertDialogCancel>
                    <AlertDialogAction
                        onClick={onSend}
                        data-testid="conversation-advanced-send"
                    >
                        {t('clickfix.advanced.send')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

/** What an unsent message says, in one line. */
function outgoingText(t: Translate, r: Reply): string {
    if (r.type === 'text') return r.body;
    if (r.type === 'template') return `${t('inbox.reply.template')}: ${r.name}`;
    return [r.filename || kindLabel(t, r.type), r.caption]
        .filter(Boolean)
        .join(' · ');
}

function ReplyBox({
    c,
    templates,
    quickReplies,
    me,
    colleagues,
    agentName,
    contact,
    contactName,
    quote,
    onClearQuote,
    newest,
}: {
    c: Conversation;
    templates: Template[];
    /** The team's quick replies, offered after typing "/". */
    quickReplies: QuickReply[];
    me: string;
    /** Who a note can mention. */
    colleagues: Assignee[];
    /** The signed-in member's name ({{agent.name}}). */
    agentName: string;
    contact: SampleContact;
    contactName: string;
    /** The message the next free-form message quotes. */
    quote: InboxMessage | null;
    onClearQuote: () => void;
    /** The id of the newest message of the thread as shown, or ''. */
    newest: string;
}) {
    const t = useT();
    const { store } = useInbox();
    const [mode, setMode] = useState(c.window_open ? 'text' : 'template');
    // What was written and not sent stays with the conversation. The server
    // does not know it, so it is read after the first render.
    const [text, setTextState] = useState('');
    const setText = (v: string) => {
        setTextState(v);
        writeDraft(me, c.id, v);
    };
    useEffect(() => {
        const kept = readDraft(me, c.id);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the tab's storage is not there while rendering on the server
        if (kept) setTextState((v) => v || kept);
    }, [me, c.id]);
    const textarea = useRef<HTMLTextAreaElement>(null);
    // The caret before the emoji picker took the focus.
    const caret = useRef<{ start: number; end: number } | null>(null);
    const quoted = quote ? quoteOf(quote, me) : null;

    // Replying to a message switches to the message tab and its text.
    const [shownQuote, setShownQuote] = useState(quote);
    if (quote !== shownQuote) {
        setShownQuote(quote);
        if (quote) setMode('text');
    }
    useEffect(() => {
        if (quote) requestAnimationFrame(() => textarea.current?.focus());
    }, [quote]);

    // The customer sees "typing..." while the agent writes: at most one
    // request per 20 seconds (WhatsApp shows it for 25).
    const typedAt = useRef(0);
    const signalTyping = () => {
        if (!c.window_open || Date.now() - typedAt.current < 20_000) return;
        typedAt.current = Date.now();
        void typingAction(c.id);
    };

    const [pending, startTransition] = useTransition();
    const { unsent, deliver, discard } = useUnsent<Outgoing>(
        `${me}:${c.id}`,
        sameOutgoing,
    );
    // Refused because somebody else answered in the meantime.
    const [advanced, setAdvanced] = useState<{
        out: Outgoing;
        after?: () => void;
        author: Schemas['MessageAuthor'];
    } | null>(null);
    const [attachOpen, setAttachOpen] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    // After an attachment is chosen: write the caption, or Enter sends.
    const toBox = () => setTimeout(() => textarea.current?.focus(), 50);
    /** A file was just chosen in the attach menu. */
    const picked = useRef(false);
    const [asset, setAsset] = useState<MediaAsset | null>(null);
    const [uploading, setUploading] = useState(false);
    // Trying again sends the file that is at Meta already: the same message.
    const uploaded = useRef<{ file: File; id: string } | null>(null);

    // "/hou" in an empty box offers the team's quick replies.
    const [quickAsked, setQuickAsked] = useState(false);
    const slash = slashQuery(text);
    const quickMatches =
        quickReplies.length === 0
            ? []
            : quickAsked
              ? quickReplies
              : slash !== null
                ? matchQuickReplies(quickReplies, slash)
                : [];
    const [quickIndex, setQuickIndex] = useState(0);
    const [quickDismissed, setQuickDismissed] = useState<string | null>(null);
    const quickOpen =
        quickAsked ||
        (slash !== null && quickReplies.length > 0 && quickDismissed !== text);
    const quickActive = Math.min(
        quickIndex,
        Math.max(0, quickMatches.length - 1),
    );
    const chooseQuick = (r: QuickReply) => {
        const body = renderQuickReply(
            r.body,
            c.contact.name || c.contact.profile_name || '',
            agentName,
        );
        // A caption is shorter than a message. A file already attached stays.
        const attached = !!file || !!asset;
        const caption = attached || !!r.media_asset_id;
        if (caption && body.length > 1024) {
            toast.warning(t('quickReplies.truncated'));
        }
        // Chosen with the button, it goes after what is already written.
        const before =
            quickAsked && slash === null && text ? `${text.trimEnd()} ` : '';
        setText((before + body).slice(0, caption ? 1024 : 4096));
        setQuickAsked(false);
        setQuickIndex(0);
        caret.current = null;
        requestAnimationFrame(() => textarea.current?.focus());
        if (r.media_asset_id && !attached) {
            void getAssetAction(r.media_asset_id).then((res) => {
                if (notify(res)) {
                    setAsset(res.data);
                    setFile(null);
                }
            });
        }
    };

    /** Puts emoji at the caret (or the end) and keeps typing after it. */
    const insertEmoji = (emoji: string) => {
        const el = textarea.current;
        const at = caret.current ?? {
            start: el?.selectionStart ?? text.length,
            end: el?.selectionEnd ?? text.length,
        };
        const max = file || asset ? 1024 : 4096;
        const next = text.slice(0, at.start) + emoji + text.slice(at.end);
        if (next.length > max) return;
        setText(next);
        const pos = at.start + emoji.length;
        // The picker keeps the focus for more emojis; the caret is put
        // back after them when it closes.
        caret.current = { start: pos, end: pos };
    };

    /** Empties the box of what was sent, not of what was typed since then. */
    const clearSent = (reply: Reply) => {
        if (reply.type === 'template') return;
        // The draft is the text also when another chat is open by now.
        const now = textarea.current?.value ?? readDraft(me, c.id);
        const sent = reply.type === 'text' ? reply.body : reply.caption;
        if (now.trim() === (sent ?? '').trim()) setText('');
        if (reply.type !== 'text') {
            setFile(null);
            setAsset(null);
        }
        caret.current = null;
    };
    const deliverReply = (out: Outgoing, after?: () => void) =>
        startTransition(async () => {
            const { reply, replyTo } = out;
            const r = await deliver(out, (o, key) =>
                replyAction(c.id, o.reply, key, o.replyTo, o.seen),
            );
            store.changed(c.id, ['messages', 'conversation', 'drafts']);
            if (!r.ok && r.advanced) {
                setAdvanced({ out, after, author: r.advanced.author });
                return;
            }
            if (!notify(r)) return;
            clearSent(reply);
            if (replyTo && replyTo === quoted?.wamid) onClearQuote();
            after?.();
        });
    // A quote goes with free-form messages only.
    const send = (reply: Reply, after?: () => void) =>
        deliverReply(
            {
                reply,
                replyTo: reply.type !== 'template' ? quoted?.wamid : undefined,
                seen: newest || undefined,
            },
            after,
        );
    const sendText = async () => {
        // "/refund" is a quick reply being chosen, not a message.
        const chosen = quickOpen ? quickMatches[quickActive] : undefined;
        if (chosen && !quickAsked) return chooseQuick(chosen);
        // "Hello {{first_name}}" must not reach a customer.
        const blank = /\{\{[^{}]*\}\}/.exec(text)?.[0];
        if (blank) {
            toast.error(t('inbox.reply.unfilled', { field: blank }));
            return;
        }
        if (asset) {
            send({
                type: asset.kind,
                asset_id: asset.id,
                filename: asset.name,
                caption: text.trim() || undefined,
            });
            return;
        }
        if (file) {
            const sendFile = (id: string) =>
                send({
                    type: mediaKind(file.type),
                    id,
                    filename: file.name,
                    caption: text.trim() || undefined,
                });
            if (uploaded.current?.file === file)
                return sendFile(uploaded.current.id);
            setUploading(true);
            try {
                const q = new URLSearchParams({
                    filename: file.name,
                    phone_number_id: c.phone_number.id,
                });
                const res = await fetch(`/bff/media-upload?${q}`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': file.type || 'application/octet-stream',
                    },
                    body: file,
                }).catch(() => null);
                const out = await res?.json().catch(() => null);
                if (!res?.ok || !out?.data?.id) {
                    notify({
                        ok: false,
                        code: out?.error?.code ?? 'UPLOAD_FAILED',
                        message:
                            out?.error?.message ??
                            t('inbox.reply.uploadFailed'),
                    });
                    return;
                }
                uploaded.current = { file, id: out.data.id };
                sendFile(out.data.id);
            } finally {
                setUploading(false);
            }
            return;
        }
        if (text.trim()) send({ type: 'text', body: text });
    };

    return (
        <Tabs value={mode} onValueChange={setMode}>
            <TabsList>
                <TabsTrigger value="text">
                    <MessageSquare /> {t('inbox.reply.message')}
                </TabsTrigger>
                <TabsTrigger value="template">
                    <LayoutTemplate /> {t('inbox.reply.template')}
                </TabsTrigger>
                <TabsTrigger
                    value="note"
                    data-testid="composer-note"
                    // The tab takes the focus with the press; the box gets it
                    // with the click.
                    onClick={() =>
                        requestAnimationFrame(() =>
                            document
                                .getElementById('conversation-note')
                                ?.focus(),
                        )
                    }
                >
                    <StickyNote /> {t('inbox.ai.composer.note')}
                </TabsTrigger>
            </TabsList>
            {unsent.map((u) => (
                <UnsentNotice
                    key={u.key}
                    title={t('inbox.unsent.message')}
                    preview={outgoingText(t, u.content.reply)}
                    pending={pending || uploading}
                    onRetry={() => deliverReply(u.content)}
                    onDiscard={() => {
                        discard(u.key);
                        clearSent(u.content.reply);
                    }}
                />
            ))}
            <AdvancedDialog
                author={advanced?.author ?? null}
                onClose={() => setAdvanced(null)}
                onSend={() => {
                    if (!advanced) return;
                    const { reply, replyTo } = advanced.out;
                    deliverReply({ reply, replyTo }, advanced.after);
                }}
            />
            <TabsContent value="note">
                <NoteComposer c={c} me={me} colleagues={colleagues} />
            </TabsContent>
            <TabsContent value="text" className="space-y-2">
                {quoted && c.window_open && (
                    <QuoteBar
                        quote={quoted}
                        contact={contactName}
                        onClose={() => {
                            onClearQuote();
                            textarea.current?.focus();
                        }}
                    />
                )}
                {c.status === 'closed' && c.window_open && (
                    <p
                        role="status"
                        className="text-xs text-muted-foreground"
                        data-testid="reply-closed"
                    >
                        {t('inbox.reply.closed')}
                    </p>
                )}
                {!c.window_open ? (
                    <Alert data-testid="window-closed">
                        <Clock />
                        <AlertTitle>{t('inbox.reply.outsideTitle')}</AlertTitle>
                        <AlertDescription>
                            {t('inbox.reply.outsideBody')}
                        </AlertDescription>
                    </Alert>
                ) : (
                    <form
                        className="flex items-end gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            sendText();
                        }}
                    >
                        <Label htmlFor="reply" className="sr-only">
                            {t('inbox.reply.label')}
                        </Label>
                        <Popover open={attachOpen} onOpenChange={setAttachOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label={t('inbox.reply.attach')}
                                >
                                    <Paperclip />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent
                                align="start"
                                className="w-80 p-2"
                                aria-label={t('inbox.reply.attach')}
                                // With a file chosen the caption is next.
                                onCloseAutoFocus={(e) => {
                                    if (!picked.current) return;
                                    picked.current = false;
                                    e.preventDefault();
                                    toBox();
                                }}
                            >
                                <MediaLibraryPicker
                                    kinds={[
                                        'image',
                                        'video',
                                        'document',
                                        'audio',
                                    ]}
                                    accept={ATTACH_ACCEPT}
                                    testId="attach-picker"
                                    // A customer's invoice is no material
                                    // for the whole team.
                                    saveByDefault={false}
                                    onFile={(f) => {
                                        setFile(f);
                                        setAsset(null);
                                        picked.current = true;
                                        setAttachOpen(false);
                                        toBox();
                                    }}
                                    onAsset={(a) => {
                                        setAsset(a);
                                        setFile(null);
                                        picked.current = true;
                                        setAttachOpen(false);
                                        toBox();
                                    }}
                                />
                            </PopoverContent>
                        </Popover>
                        <ComposerEmoji
                            onPick={insertEmoji}
                            onClose={() => {
                                const el = textarea.current;
                                const at = caret.current;
                                el?.focus();
                                if (el && at)
                                    el.setSelectionRange(at.start, at.end);
                            }}
                        />
                        {quickReplies.length > 0 && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={t('quickReplies.pickerLabel')}
                                title={t('quickReplies.pickerLabel')}
                                aria-pressed={quickAsked}
                                // The box keeps the focus.
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                    setQuickAsked((v) => !v);
                                    setQuickIndex(0);
                                    textarea.current?.focus();
                                }}
                                data-testid="composer-quick-replies"
                            >
                                <Zap />
                            </Button>
                        )}
                        <div className="relative flex-1 space-y-1">
                            {quickOpen && (
                                <div
                                    role="listbox"
                                    id="quick-replies"
                                    aria-label={t('quickReplies.pickerLabel')}
                                    data-testid="quick-reply-picker"
                                    className="absolute right-0 bottom-full left-0 z-20 mb-1 max-h-60 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
                                >
                                    {quickMatches.length === 0 ? (
                                        <p className="px-2 py-1.5 text-sm text-muted-foreground">
                                            {t('quickReplies.pickerNone', {
                                                query: slash ?? '',
                                            })}
                                        </p>
                                    ) : (
                                        quickMatches.map((r, i) => (
                                            <button
                                                key={r.id}
                                                type="button"
                                                tabIndex={-1}
                                                id={`quick-reply-${i}`}
                                                role="option"
                                                aria-selected={
                                                    i === quickActive
                                                }
                                                data-testid={`quick-reply-option-${r.shortcut}`}
                                                className={cn(
                                                    'flex w-full flex-col items-start gap-0.5 rounded-sm px-2 py-1.5 text-left text-sm',
                                                    i === quickActive
                                                        ? 'bg-accent text-accent-foreground'
                                                        : 'hover:bg-accent/60',
                                                )}
                                                onMouseEnter={() =>
                                                    setQuickIndex(i)
                                                }
                                                onMouseDown={(e) => {
                                                    // The box keeps the focus.
                                                    e.preventDefault();
                                                    chooseQuick(r);
                                                }}
                                            >
                                                <span className="font-medium text-primary">
                                                    /{r.shortcut}
                                                </span>
                                                <span className="line-clamp-2 text-xs text-muted-foreground">
                                                    {r.body}
                                                </span>
                                            </button>
                                        ))
                                    )}
                                    <Link
                                        href="/settings/quick-replies"
                                        tabIndex={-1}
                                        className="sticky -bottom-1 block border-t bg-popover px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                                    >
                                        {t('quickReplies.manage')}
                                    </Link>
                                </div>
                            )}
                            {(file || asset) && (
                                <div className="flex items-center gap-2 text-sm">
                                    {file && <FileThumb file={file} />}
                                    <Badge
                                        variant="secondary"
                                        className="max-w-full truncate"
                                        data-testid="reply-attachment"
                                    >
                                        <FileText /> {file?.name ?? asset?.name}
                                    </Badge>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        aria-label={t('common.remove')}
                                        onClick={() => {
                                            setFile(null);
                                            setAsset(null);
                                        }}
                                    >
                                        <X />
                                    </Button>
                                </div>
                            )}
                            <Textarea
                                id="reply"
                                data-shortcut="r"
                                data-shortcut-label={t('inbox.reply.label')}
                                aria-autocomplete="list"
                                aria-controls={
                                    quickOpen ? 'quick-replies' : undefined
                                }
                                aria-activedescendant={
                                    quickOpen && quickMatches.length > 0
                                        ? `quick-reply-${quickActive}`
                                        : undefined
                                }
                                ref={textarea}
                                value={text}
                                maxLength={file || asset ? 1024 : 4096}
                                onPaste={(e) => {
                                    const max = file || asset ? 1024 : 4096;
                                    const el = e.currentTarget;
                                    const rest =
                                        el.value.length -
                                        (el.selectionEnd - el.selectionStart);
                                    const add =
                                        e.clipboardData.getData('text').length;
                                    if (rest + add > max)
                                        toast.warning(
                                            t('inbox.reply.tooLong', { max }),
                                        );
                                }}
                                rows={2}
                                className="max-h-48 min-h-10 resize-none"
                                placeholder={
                                    file || asset
                                        ? t('inbox.reply.captionPlaceholder')
                                        : t('inbox.reply.placeholder')
                                }
                                onChange={(e) => {
                                    setText(e.target.value);
                                    setQuickAsked(false);
                                    caret.current = null;
                                    if (e.target.value) signalTyping();
                                }}
                                onBlur={(e) => {
                                    caret.current = {
                                        start: e.currentTarget.selectionStart,
                                        end: e.currentTarget.selectionEnd,
                                    };
                                }}
                                onFocus={() => {
                                    caret.current = null;
                                }}
                                onKeyDown={(e) => {
                                    if (quickOpen && quickMatches.length > 0) {
                                        const shown = quickMatches.length;
                                        if (e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            setQuickIndex(
                                                (quickActive + 1) % shown,
                                            );
                                            return;
                                        }
                                        if (e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            setQuickIndex(
                                                (quickActive + shown - 1) %
                                                    shown,
                                            );
                                            return;
                                        }
                                        if (
                                            e.key === 'Enter' &&
                                            !e.ctrlKey &&
                                            !e.metaKey
                                        ) {
                                            e.preventDefault();
                                            const r = quickMatches[quickActive];
                                            if (r) chooseQuick(r);
                                            return;
                                        }
                                    }
                                    if (e.key === 'Escape' && quickOpen) {
                                        e.preventDefault();
                                        setQuickAsked(false);
                                        setQuickDismissed(text);
                                        return;
                                    }
                                    // Escape drops the quote, as in WhatsApp.
                                    if (e.key === 'Escape' && quoted) {
                                        e.preventDefault();
                                        onClearQuote();
                                        return;
                                    }
                                    // Enter sends and Shift+Enter starts a
                                    // line, as in WhatsApp; a phone's Enter
                                    // key starts a line.
                                    if (
                                        e.key === 'Enter' &&
                                        !e.shiftKey &&
                                        !e.nativeEvent.isComposing &&
                                        (e.ctrlKey ||
                                            e.metaKey ||
                                            window.matchMedia('(pointer: fine)')
                                                .matches)
                                    ) {
                                        e.preventDefault();
                                        if (!pending && !uploading)
                                            void sendText();
                                    }
                                }}
                            />
                        </div>
                        <Button
                            type="submit"
                            size="icon"
                            aria-label={t('inbox.reply.send')}
                            title={t('inbox.reply.sendHint')}
                            disabled={
                                pending ||
                                uploading ||
                                (!text.trim() && !file && !asset)
                            }
                        >
                            {pending || uploading ? <Spinner /> : <Send />}
                        </Button>
                    </form>
                )}
            </TabsContent>
            <TabsContent value="template">
                <TemplateComposer
                    phoneNumberId={c.phone_number.id}
                    optedOut={c.contact.opted_out}
                    templates={templates}
                    contact={contact}
                    contactId={c.contact.id}
                    pending={pending}
                    onSend={(reply, done) =>
                        send({ type: 'template', ...reply }, () => {
                            done();
                            toast.success(t('inbox.reply.templateSent'));
                        })
                    }
                />
            </TabsContent>
        </Tabs>
    );
}

// ── Customer panel ─────────────────────────────────────────────────────────

function ContactPanel({
    data,
    me,
    canNote,
    tab,
    onTab,
}: {
    data: ThreadData;
    me: string;
    canNote: boolean;
    tab: PanelTab;
    onTab: (tab: PanelTab) => void;
}) {
    const t = useT();
    const { store } = useInbox();
    // Read when somebody looks at it.
    const wanted = tab === 'activity' && !data.activity;
    useEffect(() => {
        if (wanted) store.refresh(['activity', 'runs'], 0);
    }, [wanted, store]);
    return (
        <Tabs
            value={
                (tab === 'tickets' && !data.tickets) ||
                (tab === 'orders' && !data.orders)
                    ? 'customer'
                    : tab
            }
            onValueChange={(v) => onTab(v as PanelTab)}
        >
            <TabsList className="mb-4 w-full">
                <TabsTrigger value="customer">
                    {t('inbox.ai.panel.customer')}
                </TabsTrigger>
                {data.orders && (
                    <TabsTrigger value="orders" data-testid="tab-orders">
                        {t('stores.order.tab')}
                    </TabsTrigger>
                )}
                {data.tickets && (
                    <TabsTrigger value="tickets" data-testid="tab-tickets">
                        {t('tickets.title')}
                    </TabsTrigger>
                )}
                <TabsTrigger value="activity" data-testid="tab-activity">
                    {t('inbox.ai.panel.activity')}
                </TabsTrigger>
            </TabsList>
            <TabsContent value="customer">
                <CustomerDetails data={data} canNote={canNote} me={me} />
            </TabsContent>
            {data.orders && (
                <TabsContent value="orders">
                    <OrdersPanel orders={data.orders} />
                </TabsContent>
            )}
            {data.tickets && (
                <TabsContent value="tickets">
                    <TicketPanel
                        c={data.conversation}
                        tickets={data.tickets}
                        canManage={data.canManageTickets}
                    />
                </TabsContent>
            )}
            <TabsContent value="activity" className="space-y-5">
                {data.activity && data.runs ? (
                    <>
                        <ActivityTimeline
                            key={data.conversation.id}
                            c={data.conversation}
                            items={data.activity}
                            cursor={data.activityCursor}
                        />
                        <AutomationRuns runs={data.runs} />
                    </>
                ) : (
                    <Spinner className="mx-auto" />
                )}
            </TabsContent>
        </Tabs>
    );
}

function CustomerDetails({
    data,
    me,
    canNote,
}: {
    data: ThreadData;
    me: string;
    canNote: boolean;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const { store } = useInbox();
    const { contact, notes, events } = data;
    const [note, setNote] = useState('');
    const noteBox = useRef<HTMLTextAreaElement>(null);
    const [pending, startTransition] = useTransition();
    const { unsent, deliver, discard } = useUnsent<{ body: string }>(
        `${me}:contact-note:${contact?.id ?? ''}`,
    );
    const addNote = (body: string) =>
        startTransition(async () => {
            if (!contact) return;
            const r = await deliver({ body }, (n, key) =>
                addNoteAction(contact.id, n.body, key),
            );
            store.refresh(['notes'], 0);
            if (!notify(r)) return;
            setNote((now) => (now.trim() === body ? '' : now));
            noteBox.current?.focus();
        });
    const name = contactLabel(t, data.conversation.contact);
    return (
        <div className="space-y-5">
            <div className="flex flex-col items-center gap-2 text-center">
                <ContactAvatar
                    name={name}
                    id={data.conversation.contact.id}
                    className="size-16 text-base"
                />
                <div>
                    <p className="font-semibold">{name}</p>
                    <p className="text-sm text-muted-foreground">
                        {contactAddress(data.conversation.contact)}
                    </p>
                    {contact?.email && (
                        <p className="text-sm text-muted-foreground">
                            {contact.email}
                        </p>
                    )}
                </div>
                {data.conversation.contact.opted_out ? (
                    <Badge variant="destructive">
                        {t('inbox.thread.optedOut')}
                    </Badge>
                ) : (
                    contact && (
                        <ConsentBadge
                            category="marketing"
                            status={contact.consent.marketing.status}
                        />
                    )
                )}
                {contact && (
                    <Button asChild size="sm" variant="outline">
                        <Link href={`/contacts/${contact.id}`} prefetch={false}>
                            <ExternalLink /> {t('inbox.panel.openContact')}
                        </Link>
                    </Button>
                )}
            </div>
            {data.cards && data.cards.length > 0 && (
                <ContactCards
                    conversationId={data.conversation.id}
                    initial={data.cards}
                    contactName={contact?.name ?? ''}
                />
            )}
            <ContactAISwitch c={data.conversation} canEdit={canNote} />
            {contact?.referrals && contact.referrals.length > 0 && (
                <AdReferrals referrals={contact.referrals} limit={2} />
            )}
            {contact && (canNote || contact.tags.length > 0) && (
                <ContactTags
                    key={contact.id}
                    contactId={contact.id}
                    tags={contact.tags}
                    canEdit={canNote}
                />
            )}
            {contact && (
                <section className="space-y-2">
                    <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {t('inbox.panel.notes')}
                    </h3>
                    {unsent.map((u) => (
                        <UnsentNotice
                            key={u.key}
                            title={t('inbox.unsent.note')}
                            preview={u.content.body}
                            pending={pending}
                            onRetry={() => addNote(u.content.body)}
                            onDiscard={() => discard(u.key)}
                        />
                    ))}
                    {canNote && (
                        <form
                            className="space-y-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (note.trim()) addNote(note.trim());
                            }}
                        >
                            <Label htmlFor="note" className="sr-only">
                                {t('inbox.panel.newNote')}
                            </Label>
                            <Textarea
                                id="note"
                                ref={noteBox}
                                rows={2}
                                maxLength={5000}
                                value={note}
                                placeholder={t('inbox.panel.notePlaceholder')}
                                onChange={(e) => setNote(e.target.value)}
                            />
                            <Button
                                size="sm"
                                type="submit"
                                disabled={pending || !note.trim()}
                            >
                                {t('inbox.panel.addNote')}
                            </Button>
                        </form>
                    )}
                    {notes.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('inbox.panel.noNotes')}
                        </p>
                    ) : (
                        <ul className="space-y-2 text-sm">
                            {notes.slice(0, 5).map((n) => (
                                <li
                                    key={n.id}
                                    className="rounded-md bg-amber-500/10 p-2"
                                >
                                    <p className="whitespace-pre-wrap">
                                        {n.body}
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {n.author_name} ·{' '}
                                        {formatDateTime(n.created_at)}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}
            <section className="space-y-2">
                <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    {t('inbox.panel.history')}
                </h3>
                {events.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('inbox.panel.noHistory')}
                    </p>
                ) : (
                    <ol className="space-y-2 border-l pl-3 text-sm">
                        {events.slice(0, 10).map((e) => (
                            <li key={e.id}>
                                {t(`inbox.panel.events.${e.kind}`)}
                                {e.assignee
                                    ? t('inbox.panel.to', {
                                          name: e.assignee.name,
                                      })
                                    : ''}
                                <span className="block text-xs text-muted-foreground">
                                    {e.actor_type === 'system'
                                        ? t('inbox.panel.byCustomer')
                                        : t('inbox.panel.by', {
                                              name:
                                                  e.actor_name ??
                                                  t('inbox.panel.apiKey'),
                                          })}{' '}
                                    · {formatDateTime(e.created_at)}
                                </span>
                            </li>
                        ))}
                    </ol>
                )}
            </section>
        </div>
    );
}

/** File types WhatsApp accepts as media messages. */
const ATTACH_ACCEPT =
    'image/jpeg,image/png,image/webp,video/mp4,video/3gpp,audio/aac,audio/mpeg,audio/mp4,audio/ogg,application/pdf,text/plain,.doc,.docx,.xls,.xlsx,.ppt,.pptx';

/** The WhatsApp message type for an attached file. */
function mediaKind(mime: string): 'image' | 'video' | 'audio' | 'document' {
    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('audio/')) return 'audio';
    return 'document';
}
