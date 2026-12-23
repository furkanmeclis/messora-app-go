'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useTransition,
} from 'react';
import {
    AlertCircle,
    ArrowDown,
    ArrowLeft,
    Ban,
    Check,
    CheckCheck,
    Clock,
    ExternalLink,
    FileText,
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
    Search,
    Send,
    Smile,
    SmilePlus,
    Smartphone,
    Sparkles,
    StickyNote,
    Video,
    X,
} from 'lucide-react';
import { deliveryError } from '@/i18n/meta-terms';
import { AdReferrals } from '@/components/ad-referrals';
import { newIdempotencyKey, notify } from '@/components/notify';
import { useContextMenu } from '@/components/context-menu';
import { EmojiPicker, preloadEmojiPicker } from '@/components/emoji-picker';
import {
    ParamIssues,
    TemplateParamsEditor,
} from '@/components/template-params';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { toast } from 'sonner';
import { MediaLibraryPicker } from '@/components/media-library/picker';
import {
    matchQuickReplies,
    renderQuickReply,
    slashQuery,
} from '@/lib/quick-replies';
import { getAssetAction } from '../library/actions';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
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
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { legacyTemplateName } from '@/lib/template-snapshot';
import { useT } from '@/i18n/client';
import type { MessageKey, Translate } from '@/i18n/translate';
import {
    emptyValues,
    issuesOf,
    paramsFromValues,
    shapeOf,
    templateKey,
    type ParamValues,
    type SampleContact,
} from '@/lib/templates';
import { cn } from '@/lib/utils';
import { isConsentReason } from '@/lib/consent';
import { fromPhone, importEnd, isEdited } from '@/lib/coexistence';
import { contactAddress, contactLabel } from '@/lib/contact-label';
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
    Template,
} from '@/lib/types';
import type { ThreadData } from './page';
import { useRealtimeEvents } from '@/components/realtime';
import { shouldDropRow, type DropEvent } from '@/lib/inbox-departments';
import { useInboxDepartments } from './departments-context';
import { RoutingBadge, TakeButton } from './routing-badge';
import { TransferButton } from './transfer-sheet';
import { SLABadge } from './sla-badge';
import { TicketButton } from './ticket-button';
import { TemplateBubble } from './template-bubble';
import {
    ActivityTimeline,
    AutomationRuns,
    ContactAISwitch,
    DraftCard,
    EscalationBanner,
    isAIMessage,
    NoteBubble,
    NoteComposer,
    OwnerControls,
} from './inbox-ai';
import {
    addNoteAction,
    assignAction,
    markReadAction,
    moreConversationsAction,
    olderMessagesAction,
    reactAction,
    replyAction,
    setStatusAction,
    typingAction,
} from './actions';

type UserOption = { id: string; name: string };

/** The translated name of a WhatsApp message type, or the type itself. */
function kindLabel(t: Translate, type: string): string {
    const key = `overview.live.kinds.${type}` as MessageKey;
    const text = t(key);
    return text === key ? type : text;
}

/** A message's one-line preview; old template rows carried only a name. */
function previewText(t: Translate, type: string, body: string): string {
    if (type === 'revoked') return t('inbox.status.revoked');
    const name = type === 'template' ? legacyTemplateName(body) : undefined;
    if (name) return t('inbox.template.listLabel', { name });
    return body || `[${kindLabel(t, type)}]`;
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

const TONES = [
    'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    'bg-teal-500/15 text-teal-700 dark:text-teal-300',
];

function initials(name: string): string {
    const parts = name.replace(/^\+/, '').trim().split(/\s+/);
    if (/^\d/.test(parts[0] ?? '')) return '#';
    return (
        ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toLocaleUpperCase(
            'tr',
        ) || '?'
    );
}

function ContactAvatar({
    name,
    id,
    className,
}: {
    name: string;
    id: string;
    className?: string;
}) {
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return (
        <Avatar className={cn('size-9', className)}>
            <AvatarFallback
                className={cn('text-xs font-semibold', TONES[h % TONES.length])}
            >
                {initials(name)}
            </AvatarFallback>
        </Avatar>
    );
}

// ── Filters ────────────────────────────────────────────────────────────────

const STATUSES = [
    ['open', 'inbox.filters.open'],
    ['closed', 'inbox.filters.closed'],
    ['all', 'inbox.filters.all'],
] as const;
const ASSIGNEES = [
    ['', 'inbox.filters.everyone'],
    ['me', 'inbox.filters.mine'],
    ['unassigned', 'inbox.filters.unassigned'],
] as const;
const WINDOW_FILTERS = [
    ['open', 'inbox.filters.windowOpen'],
    ['closing', 'inbox.filters.windowClosing'],
    ['closed', 'inbox.filters.windowClosed'],
] as const;
const AI_FILTERS = [
    ['ai', 'inbox.ai.filters.ai'],
    ['waiting_human', 'inbox.ai.filters.waiting'],
] as const;

export function InboxFilters({
    title,
    unreadTotal,
    status,
    assignee,
    unread,
    ai,
    window: win,
    q,
}: {
    title: string;
    unreadTotal: number;
    status: string;
    assignee: string;
    unread: boolean;
    ai: string;
    window: string;
    q: string;
}) {
    const t = useT();
    const router = useRouter();
    const [text, setText] = useState(q);
    const base = new URLSearchParams();
    if (status !== 'open') base.set('status', status);
    if (assignee) base.set('assignee', assignee);
    if (unread) base.set('unread', '1');
    if (q) base.set('q', q);
    if (ai) base.set('ai', ai);
    if (win) base.set('window', win);
    const query = base.toString();

    // Search as you type (after a short pause).
    useEffect(() => {
        if (text.trim() === q) return;
        const id = setTimeout(
            () => router.replace(inboxHref(query, { q: text.trim(), c: '' })),
            300,
        );
        return () => clearTimeout(id);
    }, [text, q, query, router]);

    const pill = (active: boolean) =>
        cn(
            'rounded-full px-2.5 py-1 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
            active
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted',
        );
    return (
        <div className="space-y-2 border-b p-3">
            <div className="flex items-center justify-between gap-2">
                <h1 className="text-base font-semibold">{title}</h1>
                {unreadTotal > 0 && (
                    <Badge
                        className="rounded-full"
                        aria-label={t('inbox.list.unread', {
                            count: unreadTotal,
                        })}
                    >
                        {unreadTotal}
                    </Badge>
                )}
            </div>
            <form
                role="search"
                className="relative"
                onSubmit={(e) => {
                    e.preventDefault();
                    router.replace(inboxHref(query, { q: text.trim(), c: '' }));
                }}
            >
                <Label htmlFor="inbox-search" className="sr-only">
                    {t('inbox.filters.searchLabel')}
                </Label>
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                    id="inbox-search"
                    value={text}
                    maxLength={100}
                    data-search
                    className="pl-8"
                    placeholder={t('inbox.filters.searchPlaceholder')}
                    onChange={(e) => setText(e.target.value)}
                />
            </form>
            <nav
                aria-label={t('inbox.filters.status')}
                className="flex flex-wrap gap-1"
            >
                {STATUSES.map(([v, label]) => (
                    <Link
                        key={v}
                        href={inboxHref(query, {
                            status: v === 'open' ? '' : v,
                            c: '',
                        })}
                        aria-current={status === v ? 'page' : undefined}
                        className={pill(status === v)}
                    >
                        {t(label)}
                    </Link>
                ))}
                <Link
                    href={inboxHref(query, {
                        unread: unread ? '' : '1',
                        c: '',
                    })}
                    aria-current={unread ? 'page' : undefined}
                    className={pill(unread)}
                >
                    {t('inbox.filters.unread')}
                </Link>
            </nav>
            <nav
                aria-label={t('inbox.filters.assignee')}
                className="flex flex-wrap gap-1"
            >
                {ASSIGNEES.map(([v, label]) => (
                    <Link
                        key={v || 'all'}
                        href={inboxHref(query, { assignee: v, c: '' })}
                        aria-current={assignee === v ? 'page' : undefined}
                        className={pill(assignee === v)}
                    >
                        {t(label)}
                    </Link>
                ))}
            </nav>
            <nav
                aria-label={t('inbox.filters.window')}
                className="flex flex-wrap gap-1"
            >
                {WINDOW_FILTERS.map(([v, label]) => (
                    <Link
                        key={v}
                        href={inboxHref(query, {
                            window: win === v ? '' : v,
                            c: '',
                        })}
                        aria-current={win === v ? 'page' : undefined}
                        className={pill(win === v)}
                        data-testid={`filter-window-${v}`}
                    >
                        {t(label)}
                    </Link>
                ))}
            </nav>
            <nav
                aria-label={t('inbox.ai.filters.label')}
                className="flex flex-wrap gap-1"
            >
                {AI_FILTERS.map(([v, label]) => (
                    <Link
                        key={v}
                        href={inboxHref(query, {
                            ai: ai === v ? '' : v,
                            c: '',
                        })}
                        aria-current={ai === v ? 'page' : undefined}
                        className={pill(ai === v)}
                        data-testid={`filter-${v}`}
                    >
                        {t(label)}
                    </Link>
                ))}
            </nav>
        </div>
    );
}

// ── List ───────────────────────────────────────────────────────────────────

export function ConversationList({
    initial,
    initialCursor,
    query,
    selected,
}: {
    initial: Conversation[];
    initialCursor?: string;
    query: string;
    selected?: string;
}) {
    const t = useT();
    const timeLabel = useFormatTimeLabel();
    const [more, setMore] = useState<Conversation[]>([]);
    const [cursor, setCursor] = useState<string | undefined>(undefined);
    const [loaded, setLoaded] = useState(false);
    const [pending, startTransition] = useTransition();
    // Departments mode: a row that left the member's scope goes at once,
    // before the refresh lands (the server decides again then).
    const departments = useInboxDepartments();
    const [dropped, setDropped] = useState<ReadonlySet<string>>(new Set());
    useRealtimeEvents((_, e) => {
        if (!departments || e.type !== 'conversation.updated') return;
        const ev = e as unknown as DropEvent;
        if (shouldDropRow({ id: ev.conversation_id }, ev, departments.me))
            setDropped((d) => new Set(d).add(ev.conversation_id));
    });
    // Live refreshes replace the first page; extra pages stay below it.
    const ids = new Set(initial.map((c) => c.id));
    const items = [...initial, ...more.filter((c) => !ids.has(c.id))].filter(
        (c) => !dropped.has(c.id),
    );
    const next = loaded ? cursor : initialCursor;

    const sentinel = useRef<HTMLDivElement>(null);
    const loadMore = () =>
        startTransition(async () => {
            if (!next) return;
            const r = await moreConversationsAction(query, next);
            if (notify(r)) {
                setMore((m) => [...m, ...r.data.items]);
                setCursor(r.data.next);
                setLoaded(true);
            }
        });
    // The next page loads when the end of the list scrolls into view.
    useEffect(() => {
        const el = sentinel.current;
        if (!el || !next) return;
        const io = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting) && !pending)
                    loadMore();
            },
            { rootMargin: '200px' },
        );
        io.observe(el);
        return () => io.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- loadMore reads the latest cursor
    }, [next, pending]);

    if (items.length === 0) {
        return (
            <Empty className="flex-1 py-12">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <InboxIcon />
                    </EmptyMedia>
                    <EmptyTitle>{t('inbox.list.empty')}</EmptyTitle>
                    <EmptyDescription>
                        {t('inbox.list.emptyHint')}
                    </EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }
    return (
        <div className="min-h-0 flex-1 overflow-y-auto">
            <ul data-testid="conversation-list">
                {items.map((c) => {
                    const name = contactLabel(t, c.contact);
                    const last = c.last_message;
                    return (
                        <li key={c.id} className="relative">
                            <Link
                                href={inboxHref(query, { c: c.id })}
                                aria-current={
                                    c.id === selected ? 'true' : undefined
                                }
                                data-testid="conversation-item"
                                className={cn(
                                    'relative flex gap-3 border-b px-3 py-2.5 outline-none hover:bg-muted/60 focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                                    c.unread_count > 0 && 'bg-primary/[0.04]',
                                    c.id === selected && 'bg-muted',
                                )}
                            >
                                {c.unread_count > 0 && (
                                    <span
                                        aria-hidden
                                        className="absolute inset-y-0 left-0 w-0.5 bg-primary"
                                    />
                                )}
                                <ContactAvatar
                                    name={name}
                                    id={c.contact.id}
                                    className="mt-0.5"
                                />
                                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                    <span className="flex items-center justify-between gap-2">
                                        <span
                                            className={cn(
                                                'truncate text-sm',
                                                c.unread_count > 0 &&
                                                    'font-semibold',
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
                                            {last?.direction === 'outbound' && (
                                                <CheckCheck className="size-3.5 shrink-0" />
                                            )}
                                            <span className="truncate">
                                                {last
                                                    ? (last.direction ===
                                                      'outbound'
                                                          ? t('inbox.list.you')
                                                          : '') +
                                                      previewText(
                                                          t,
                                                          last.type,
                                                          last.body,
                                                      )
                                                    : '—'}
                                            </span>
                                        </span>
                                        <span className="flex shrink-0 items-center gap-1">
                                            <RoutingBadge c={c} />
                                            {c.owner_type === 'ai' && (
                                                <Badge
                                                    className="h-4 gap-0.5 bg-violet-600 px-1.5 text-[10px] text-white"
                                                    data-testid="list-ai"
                                                >
                                                    <Sparkles className="size-2.5" />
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
                                                    aria-label={t(
                                                        'inbox.list.unread',
                                                        {
                                                            count: c.unread_count,
                                                        },
                                                    )}
                                                    data-testid="unread-count"
                                                >
                                                    {c.unread_count}
                                                </Badge>
                                            )}
                                        </span>
                                    </span>
                                    {c.assignee && (
                                        <span className="truncate text-[11px] text-muted-foreground">
                                            {t('inbox.list.assignedTo', {
                                                name: c.assignee.name,
                                            })}
                                        </span>
                                    )}
                                </span>
                            </Link>
                            <span className="absolute right-3 bottom-1.5">
                                <TakeButton c={c} />
                            </span>
                        </li>
                    );
                })}
            </ul>
            {next && (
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

function Ticks({ status }: { status: InboxMessage['status'] }) {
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
        <span role="img" aria-label={label} title={label} data-testid="ticks">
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
        return (
            // eslint-disable-next-line @next/next/no-img-element -- served by the BFF with the session, not optimisable
            <img
                src={src}
                alt={alt}
                className="max-h-72 rounded-md"
                loading="lazy"
            />
        );
    }
    if (m.type === 'video')
        return <video src={src} controls className="max-h-72 rounded-md" />;
    if (m.type === 'audio')
        return <audio src={src} controls aria-label={t('inbox.media.voice')} />;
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
    'size-7 shrink-0 rounded-full text-[#54656f] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 dark:text-[#8696a0]';

/**
 * The hover button that opens the quick reactions of a message; "+" opens
 * the full emoji picker in the same popover, as in WhatsApp.
 */
function ReactionPicker({
    own,
    onReact,
}: {
    own?: string;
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
                {out ? t('inbox.quote.you') : contact}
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
    const name = quote ? (out ? t('inbox.quote.you') : contact) : '';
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
function ReplyButton({ onClick }: { onClick: () => void }) {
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
}) {
    const t = useT();
    const menu = useContextMenu(() =>
        onQuote
            ? [
                  [
                      {
                          id: 'quote-reply',
                          label: t('inbox.quote.reply'),
                          icon: ReplyIcon,
                          run: onQuote,
                      },
                  ],
              ]
            : null,
    );
    const prefs = useDisplayPrefs();
    const formatDateTime = useFormatDateTime();
    const out = m.direction === 'outbound';
    const byAI = isAIMessage(m);
    const at = m.direction === 'inbound' ? m.occurred_at : m.created_at;
    const aiLabel = byAI && (
        <p
            className="flex items-center gap-1 text-[11px] font-medium text-violet-700 dark:text-violet-300"
            data-testid="ai-label"
        >
            <Sparkles className="size-3" />
            {t('inbox.ai.aiLabel')}
        </p>
    );
    // Deleted on WhatsApp: only that is said, whatever is still stored.
    const deleted = !!m.revoked_at;
    const failure = deliveryError(t, m.error_code, m.error_title);
    const footer = (
        <>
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
                <div className="relative min-w-0">
                    <div
                        className={cn(
                            'rounded-lg text-sm shadow-sm transition-shadow duration-500',
                            highlighted &&
                                'ring-4 ring-sky-400/70 dark:ring-sky-500/60',
                            template
                                ? 'w-[20rem] overflow-hidden'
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
                                top={aiLabel}
                                chrome={footer}
                            />
                        ) : (
                            <>
                                {aiLabel}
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
                                              : `[${m.type}]`}
                                    </p>
                                )}
                                {footer}
                            </>
                        )}
                    </div>
                    <ReactionBadge reactions={reactions} out={out} me={me} />
                </div>
                {(onReact || onQuote) && (
                    <div
                        className={cn(
                            'flex shrink-0 items-center',
                            out && 'flex-row-reverse',
                        )}
                    >
                        {onReact && (
                            <ReactionPicker
                                own={ownReaction(reactions)}
                                onReact={onReact}
                            />
                        )}
                        {onQuote && <ReplyButton onClick={onQuote} />}
                    </div>
                )}
            </div>
        </li>
    );
}

export function Thread({
    selected,
    data,
    me,
    users,
    canReply,
    canAssign,
    canNote,
    backHref,
}: {
    selected?: string;
    data: ThreadData | null;
    me: string;
    users: UserOption[];
    canReply: boolean;
    canAssign: boolean;
    canNote: boolean;
    backHref: string;
}) {
    const t = useT();
    if (!selected || !data) {
        return (
            <Empty className="h-full">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <MessageSquare />
                    </EmptyMedia>
                    <EmptyTitle>
                        {selected
                            ? t('inbox.thread.notFound')
                            : t('inbox.thread.select')}
                    </EmptyTitle>
                    <EmptyDescription>
                        {selected
                            ? t('inbox.thread.notFoundHint')
                            : t('inbox.thread.selectHint')}
                    </EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }
    return (
        <div className="grid h-full min-h-0 xl:grid-cols-[1fr_18rem]">
            <ThreadMain
                data={data}
                me={me}
                users={users}
                canReply={canReply}
                canAssign={canAssign}
                backHref={backHref}
            />
            <ContactPanel data={data} canNote={canNote} />
        </div>
    );
}

function ThreadMain({
    data,
    me,
    users,
    canReply,
    canAssign,
    backHref,
}: {
    data: ThreadData;
    me: string;
    users: UserOption[];
    canReply: boolean;
    canAssign: boolean;
    backHref: string;
}) {
    const t = useT();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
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

    const meName = users.find((u) => u.id === me)?.name;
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
                ...(meName ? { name: meName } : {}),
            },
            new Date().toISOString(),
        );
    };
    const react = (m: InboxMessage, emoji: string) => {
        setOwnPending((p) => ({ ...p, [m.id]: { emoji, settled: false } }));
        void reactAction(c.id, m.id, emoji, newIdempotencyKey()).then((r) => {
            const ok = notify(r);
            setOwnPending((p) => {
                const { [m.id]: mine, ...rest } = p;
                if (!mine || mine.emoji !== emoji) return p; // a newer choice
                return ok
                    ? { ...rest, [m.id]: { emoji, settled: true } }
                    : rest;
            });
        });
    };
    const contactName = contactLabel(t, c.contact);
    const loadedByWamid = byWamid(messages);

    /** The quote shown in m's bubble, when m replies to a message. */
    const quotedOf = (m: InboxMessage) => {
        const w = m.reply_to_wamid;
        if (!w) return undefined;
        const target = loadedByWamid.get(w);
        if (target) return { quote: quoteOf(target), state: 'loaded' as const };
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
        el.scrollIntoView({
            block: 'center',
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
        if (seeking || pending || missing.has(wamid)) return;
        setSeeking(wamid);
        try {
            let cursor = next;
            const found: InboxMessage[] = [];
            let hit: InboxMessage | undefined;
            for (let page = 0; cursor && !hit && page < 20; page++) {
                const r = await olderMessagesAction(c.id, cursor);
                if (!notify(r)) return;
                found.push(...r.data.items);
                hit = r.data.items.find((m) => m.wamid === wamid);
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
            else setMissing((s) => new Set(s).add(wamid));
        } finally {
            setSeeking(null);
        }
    };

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

    // Opening a conversation (or a new customer message while it is open)
    // marks it read for the team; the list's badge follows.
    useEffect(() => {
        if (c.unread_count > 0)
            void markReadAction(c.id).then(() => router.refresh());
    }, [c.id, c.unread_count, router]);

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
        if (nearBottom.current) toBottom();
        else setUnseen(true);
    }, [newest, newestNote]);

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
    const name = contactLabel(t, c.contact);

    return (
        <div className="flex min-h-0 flex-col border-r">
            <header className="flex flex-wrap items-center gap-3 border-b px-3 py-2.5">
                <Button
                    asChild
                    size="icon"
                    variant="ghost"
                    className="lg:hidden"
                >
                    <Link href={backHref} aria-label={t('inbox.thread.back')}>
                        <ArrowLeft />
                    </Link>
                </Button>
                <ContactAvatar name={name} id={c.contact.id} />
                <div className="min-w-[8rem] flex-1">
                    <h2
                        className="truncate text-sm font-semibold"
                        data-testid="thread-title"
                    >
                        {name}
                    </h2>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span className="truncate">
                            {t('inbox.thread.via', {
                                phone:
                                    contactAddress(c.contact) ||
                                    t('contacts.whatsappUser'),
                                channel:
                                    c.phone_number.verified_name ||
                                    c.phone_number.display_phone_number,
                            })}
                        </span>
                        {c.window_open && c.window_expires_at ? (
                            <span
                                className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400"
                                title={t('inbox.thread.windowHint')}
                            >
                                <Clock className="size-3" />
                                {t('inbox.thread.windowUntil', {
                                    time: formatDateTime(c.window_expires_at),
                                })}
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1">
                                <Clock className="size-3" />
                                {t('inbox.thread.windowClosed')}
                            </span>
                        )}
                        {c.contact.opted_out && (
                            <Badge
                                variant="destructive"
                                className="h-4 px-1.5 text-[10px]"
                            >
                                {t('inbox.thread.optedOut')}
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
                    </div>
                </div>
                {canAssign && (
                    <ConversationActions c={c} me={me} users={users} />
                )}
                <div className="basis-full">
                    <OwnerControls c={c} canReply={canReply} />
                </div>
            </header>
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
                        className="mx-auto max-w-3xl space-y-1.5"
                        aria-live="polite"
                        data-testid="thread"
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
                {draft && <DraftCard c={c} draft={draft} canReply={canReply} />}
                {canReply ? (
                    <ReplyBox
                        c={c}
                        templates={data.templates}
                        quickReplies={data.quickReplies}
                        agentName={meName ?? ''}
                        contact={sampleOf(data)}
                        contactName={contactName}
                        quote={activeQuote}
                        onClearQuote={() => setQuote(null)}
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
                <li className="flex justify-center py-1" aria-hidden>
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

function ConversationActions({
    c,
    me,
    users,
}: {
    c: Conversation;
    me: string;
    users: UserOption[];
}) {
    const t = useT();
    const [pending, startTransition] = useTransition();
    const options = new Map<string, string>([
        ['none', t('inbox.filters.unassigned')],
        [me, t('inbox.thread.me')],
    ]);
    for (const u of users) if (!options.has(u.id)) options.set(u.id, u.name);
    if (c.assignee && !options.has(c.assignee.id))
        options.set(c.assignee.id, c.assignee.name);
    return (
        <div className="flex items-center gap-2">
            <SLABadge conversationId={c.id} />
            <TicketButton c={c} />
            <TransferButton c={c} />
            <Select
                value={c.assignee?.id ?? 'none'}
                disabled={pending}
                onValueChange={(v) =>
                    startTransition(async () => {
                        notify(
                            await assignAction(c.id, v === 'none' ? null : v),
                        );
                    })
                }
            >
                <SelectTrigger
                    size="sm"
                    className="w-36"
                    aria-label={t('inbox.filters.assignee')}
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {[...options].map(([id, name]) => (
                        <SelectItem key={id} value={id}>
                            {name}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() =>
                    startTransition(async () => {
                        notify(
                            await setStatusAction(
                                c.id,
                                c.status === 'open' ? 'close' : 'reopen',
                            ),
                        );
                    })
                }
            >
                {c.status === 'open'
                    ? t('inbox.thread.close')
                    : t('inbox.thread.reopen')}
            </Button>
        </div>
    );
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
    const name =
        quote.direction === 'outbound' ? t('inbox.quote.you') : contact;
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

function ReplyBox({
    c,
    templates,
    quickReplies,
    agentName,
    contact,
    contactName,
    quote,
    onClearQuote,
}: {
    c: Conversation;
    templates: Template[];
    /** The team's quick replies, offered after typing "/". */
    quickReplies: QuickReply[];
    /** The signed-in member's name ({{agent.name}}). */
    agentName: string;
    contact: SampleContact;
    contactName: string;
    /** The message the next free-form message quotes. */
    quote: InboxMessage | null;
    onClearQuote: () => void;
}) {
    const t = useT();
    const [mode, setMode] = useState(c.window_open ? 'text' : 'template');
    const [text, setText] = useState('');
    const textarea = useRef<HTMLTextAreaElement>(null);
    // The caret before the emoji picker took the focus.
    const caret = useRef<{ start: number; end: number } | null>(null);
    const quoted = quote ? quoteOf(quote) : null;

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
    const key = useRef(newIdempotencyKey());
    const [attachOpen, setAttachOpen] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [asset, setAsset] = useState<MediaAsset | null>(null);
    const [uploading, setUploading] = useState(false);

    // "/hou" in an empty box offers the team's quick replies.
    const slash = file || asset ? null : slashQuery(text);
    const quickMatches =
        slash !== null && quickReplies.length > 0
            ? matchQuickReplies(quickReplies, slash)
            : [];
    const [quickIndex, setQuickIndex] = useState(0);
    const [quickDismissed, setQuickDismissed] = useState<string | null>(null);
    const quickOpen =
        slash !== null && quickReplies.length > 0 && quickDismissed !== text;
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
        if (r.media_asset_id && body.length > 1024) {
            toast.warning(t('quickReplies.truncated'));
        }
        setText(r.media_asset_id ? body.slice(0, 1024) : body);
        setQuickIndex(0);
        caret.current = null;
        requestAnimationFrame(() => textarea.current?.focus());
        if (r.media_asset_id) {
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

    const send = (
        reply: Parameters<typeof replyAction>[1],
        after?: () => void,
    ) =>
        startTransition(async () => {
            // A quote goes with free-form messages only (the action leaves
            // it off templates).
            const r = await replyAction(
                c.id,
                reply,
                key.current,
                reply.type !== 'template' ? quoted?.wamid : undefined,
            );
            if (notify(r)) {
                key.current = newIdempotencyKey();
                setText('');
                setFile(null);
                setAsset(null);
                caret.current = null;
                if (reply.type !== 'template') onClearQuote();
                after?.();
            }
        });
    const sendText = async () => {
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
                });
                const out = await res.json().catch(() => null);
                if (!res.ok || !out?.data?.id) {
                    notify({
                        ok: false,
                        code: out?.error?.code ?? 'UPLOAD_FAILED',
                        message:
                            out?.error?.message ??
                            t('inbox.reply.uploadFailed'),
                    });
                    return;
                }
                send({
                    type: mediaKind(file.type),
                    id: out.data.id,
                    filename: file.name,
                    caption: text.trim() || undefined,
                });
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
                <TabsTrigger value="note" data-testid="composer-note">
                    <StickyNote /> {t('inbox.ai.composer.note')}
                </TabsTrigger>
            </TabsList>
            <TabsContent value="note">
                <NoteComposer c={c} />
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
                            <PopoverContent align="start" className="w-80 p-2">
                                <MediaLibraryPicker
                                    kinds={[
                                        'image',
                                        'video',
                                        'document',
                                        'audio',
                                    ]}
                                    accept={ATTACH_ACCEPT}
                                    testId="attach-picker"
                                    onFile={(f) => {
                                        setFile(f);
                                        setAsset(null);
                                        setAttachOpen(false);
                                    }}
                                    onAsset={(a) => {
                                        setAsset(a);
                                        setFile(null);
                                        setAttachOpen(false);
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
                        <div className="relative flex-1 space-y-1">
                            {quickOpen && (
                                <div
                                    role="listbox"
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
                                        quickMatches.slice(0, 8).map((r, i) => (
                                            <button
                                                key={r.id}
                                                type="button"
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
                                </div>
                            )}
                            {(file || asset) && (
                                <div className="flex items-center gap-2 text-sm">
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
                                ref={textarea}
                                value={text}
                                maxLength={file || asset ? 1024 : 4096}
                                rows={2}
                                className="max-h-48 min-h-10 resize-none"
                                placeholder={
                                    file || asset
                                        ? t('inbox.reply.captionPlaceholder')
                                        : t('inbox.reply.placeholder')
                                }
                                onChange={(e) => {
                                    setText(e.target.value);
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
                                        const shown = Math.min(
                                            quickMatches.length,
                                            8,
                                        );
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
                                            (e.key === 'Enter' &&
                                                !e.ctrlKey &&
                                                !e.metaKey) ||
                                            e.key === 'Tab'
                                        ) {
                                            e.preventDefault();
                                            const r = quickMatches[quickActive];
                                            if (r) chooseQuick(r);
                                            return;
                                        }
                                    }
                                    if (e.key === 'Escape' && quickOpen) {
                                        e.preventDefault();
                                        setQuickDismissed(text);
                                        return;
                                    }
                                    // Escape drops the quote, as in WhatsApp.
                                    if (e.key === 'Escape' && quoted) {
                                        e.preventDefault();
                                        onClearQuote();
                                        return;
                                    }
                                    if (
                                        e.key === 'Enter' &&
                                        (e.ctrlKey || e.metaKey)
                                    ) {
                                        e.preventDefault();
                                        sendText();
                                    }
                                }}
                            />
                        </div>
                        <Button
                            type="submit"
                            size="icon"
                            aria-label={t('inbox.reply.send')}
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
                    c={c}
                    templates={templates}
                    contact={contact}
                    pending={pending}
                    onSend={(reply, done) => send(reply, done)}
                />
            </TabsContent>
        </Tabs>
    );
}

/** Pick a template, fill its values for this customer, see it, send it. */
function TemplateComposer({
    c,
    templates,
    contact,
    pending,
    onSend,
}: {
    c: Conversation;
    templates: Template[];
    contact: SampleContact;
    pending: boolean;
    onSend: (
        reply: Parameters<typeof replyAction>[1],
        done: () => void,
    ) => void;
}) {
    const t = useT();
    const [chosen, setChosen] = useState('');
    const [values, setValues] = useState<ParamValues>(emptyValues);
    const [tried, setTried] = useState(false);
    const template = templates.find((x) => templateKey(x) === chosen);
    const shape = useMemo(
        () => (template ? shapeOf(template) : null),
        [template],
    );
    const attributeKeys = Object.keys(contact.attributes ?? {});

    if (c.contact.opted_out) {
        return (
            <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{t('inbox.reply.optedOut')}</AlertDescription>
            </Alert>
        );
    }
    if (templates.length === 0) {
        return (
            <p className="text-sm text-muted-foreground">
                {t('inbox.reply.noTemplates')}
            </p>
        );
    }
    const issues = shape ? issuesOf(values, shape) : [];
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-2">
                <Combobox
                    className="flex-1"
                    aria-label={t('inbox.reply.template')}
                    value={chosen}
                    onValueChange={(v) => {
                        setChosen(v);
                        setValues(emptyValues());
                        setTried(false);
                    }}
                    placeholder={t('inbox.reply.chooseTemplate')}
                    searchPlaceholder={t('campaigns.wizard.searchTemplates')}
                    emptyText={t('campaigns.wizard.noTemplateMatch')}
                    options={templates.map((x) => ({
                        value: templateKey(x),
                        label: `${x.name} (${x.language})`,
                        keywords: `${x.name} ${x.language} ${x.category}`,
                    }))}
                />
                {template && (
                    <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t('common.close')}
                        onClick={() => {
                            setChosen('');
                            setValues(emptyValues());
                            setTried(false);
                        }}
                    >
                        <X />
                    </Button>
                )}
            </div>
            {template && shape && (
                <div className="@container space-y-2">
                    {/* Kept short so the conversation stays readable above it. */}
                    <div className="grid max-h-[34svh] gap-4 overflow-y-auto pr-1 @2xl:grid-cols-[1fr_17rem]">
                        <div className="space-y-3">
                            <TemplateParamsEditor
                                shape={shape}
                                value={values}
                                onChange={setValues}
                                attributeKeys={attributeKeys}
                                phoneNumberId={c.phone_number.id}
                            />
                            {tried && (
                                <ParamIssues shape={shape} value={values} />
                            )}
                        </div>
                        <WhatsAppPreview
                            className="@2xl:self-start"
                            components={template.components}
                            params={values}
                            contact={contact}
                            mediaSrc={
                                values.mediaPreview ??
                                values.media?.link ??
                                shape.exampleMedia
                            }
                            mediaName={values.media?.filename}
                        />
                    </div>
                    <div className="flex justify-end">
                        <Button
                            disabled={pending}
                            onClick={() => {
                                setTried(true);
                                if (issues.length > 0) return;
                                onSend(
                                    {
                                        type: 'template',
                                        name: template.name,
                                        language: template.language,
                                        params: paramsFromValues(values, shape),
                                    },
                                    () => {
                                        setChosen('');
                                        setValues(emptyValues());
                                        setTried(false);
                                    },
                                );
                            }}
                        >
                            {pending ? <Spinner /> : <Send />}{' '}
                            {t('inbox.reply.sendTemplate')}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}

// ── Customer panel ─────────────────────────────────────────────────────────

function ContactPanel({
    data,
    canNote,
}: {
    data: ThreadData;
    canNote: boolean;
}) {
    const t = useT();
    const [tab, setTab] = useState('customer');
    return (
        <aside
            className="hidden min-h-0 overflow-y-auto p-4 xl:block"
            aria-label={t('inbox.panel.customer')}
        >
            <Tabs value={tab} onValueChange={setTab}>
                <TabsList className="mb-3 w-full">
                    <TabsTrigger value="customer">
                        {t('inbox.ai.panel.customer')}
                    </TabsTrigger>
                    <TabsTrigger value="activity" data-testid="tab-activity">
                        {t('inbox.ai.panel.activity')}
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="customer">
                    <CustomerDetails data={data} canNote={canNote} />
                </TabsContent>
                <TabsContent value="activity" className="space-y-5">
                    <ActivityTimeline
                        key={data.conversation.id}
                        c={data.conversation}
                        items={data.activity}
                        cursor={data.activityCursor}
                    />
                    <AutomationRuns runs={data.runs} />
                </TabsContent>
            </Tabs>
        </aside>
    );
}

function CustomerDetails({
    data,
    canNote,
}: {
    data: ThreadData;
    canNote: boolean;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const { contact, notes, events } = data;
    const [note, setNote] = useState('');
    const [pending, startTransition] = useTransition();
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
                    <Badge variant="secondary">
                        {t('inbox.panel.subscribed')}
                    </Badge>
                )}
                {contact && (
                    <Button asChild size="sm" variant="outline">
                        <Link href={`/contacts/${contact.id}`}>
                            <ExternalLink /> {t('inbox.panel.openContact')}
                        </Link>
                    </Button>
                )}
            </div>
            <ContactAISwitch c={data.conversation} canEdit={canNote} />
            {contact?.referrals && contact.referrals.length > 0 && (
                <AdReferrals referrals={contact.referrals} limit={2} />
            )}
            {contact && contact.tags.length > 0 && (
                <section className="space-y-1.5">
                    <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {t('inbox.panel.tags')}
                    </h3>
                    <div className="flex flex-wrap gap-1">
                        {contact.tags.map((tag) => (
                            <Badge key={tag.id} variant="outline">
                                {tag.name}
                            </Badge>
                        ))}
                    </div>
                </section>
            )}
            {contact && (
                <section className="space-y-2">
                    <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {t('inbox.panel.notes')}
                    </h3>
                    {canNote && (
                        <form
                            className="space-y-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (!note.trim()) return;
                                startTransition(async () => {
                                    if (
                                        notify(
                                            await addNoteAction(
                                                contact.id,
                                                note.trim(),
                                            ),
                                        )
                                    )
                                        setNote('');
                                });
                            }}
                        >
                            <Label htmlFor="note" className="sr-only">
                                {t('inbox.panel.newNote')}
                            </Label>
                            <Textarea
                                id="note"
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
