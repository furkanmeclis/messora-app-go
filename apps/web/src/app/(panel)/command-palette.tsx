'use client';

import {
    useCallback,
    useEffect,
    useMemo,
    useReducer,
    useRef,
    useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { mayLeave } from '@/components/unsaved-guard';
import { useFormatDateTime } from '@/components/display-preferences';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import {
    BadgePercent,
    Bot,
    BookUser,
    ChartColumn,
    ChevronLeft,
    CircleQuestionMark,
    Clock,
    Copy,
    CornerDownLeft,
    Ellipsis,
    ExternalLink,
    FilePlus,
    Folder,
    FolderPlus,
    FileText,
    Handshake,
    Info,
    Languages,
    LifeBuoy,
    ListFilter,
    ListChecks,
    LoaderCircle,
    Lock,
    LogOut,
    Megaphone,
    MessageSquareText,
    MessagesSquare,
    Pencil,
    Phone,
    Puzzle,
    Search,
    Settings,
    SunMoon,
    Tag,
    Upload,
    UserPlus,
    Users,
    Webhook,
    Workflow,
    X,
    Zap,
    type LucideIcon,
    ImagePlus,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { useT } from '@/i18n/client';
import { leaveLayer, useBackCloses } from '@/hooks/use-back-closes';
import { useIsMobile } from '@/hooks/use-mobile';
import { useModKey } from '@/hooks/use-mod-key';
import type { MessageKey, Translate } from '@/i18n/translate';
import { visibleNav } from '@/lib/navigation';
import {
    contextActions,
    flatten,
    namedBy,
    initialState,
    isExternal,
    matchesQuery,
    parseRecent,
    pushRecent,
    recentKey,
    reducer,
    searchQuery,
    splitHighlights,
    type ContextAction,
    type QuickAction,
    type Range,
    type Row,
    type SearchHit,
    type SearchResults,
    type SearchType,
    type Section,
    type SectionKey,
} from '@/lib/search-palette';
import { cn } from '@/lib/utils';
import { paletteSettings } from '@/lib/settings-nav';
import { openAssistant } from '@/components/assistant/events';
import { OraMono } from '@/components/ora/ora-icon';

type Payload =
    | { kind: 'hit'; hit: SearchHit }
    | { kind: 'recent'; query: string }
    | {
          kind: 'link';
          label: string;
          sub?: string;
          href: string;
          icon: LucideIcon;
          locked?: boolean;
      }
    | { kind: 'run'; label: string; icon: LucideIcon; run: () => void };

type PaletteRow = Row<Payload>;

const TYPE_ICONS: Record<SearchType, LucideIcon> = {
    contacts: BookUser,
    conversations: MessagesSquare,
    messages: MessageSquareText,
    groups: Folder,
    segments: ListFilter,
    tags: Tag,
    campaigns: Megaphone,
    templates: FileText,
    quick_replies: Zap,
    automations: Workflow,
    offers: BadgePercent,
    ai_profiles: Bot,
    phone_numbers: Phone,
    webhooks: Webhook,
    users: Users,
    library: ImagePlus,
    extensions: Puzzle,
    support_tickets: LifeBuoy,
    help_articles: CircleQuestionMark,
};

/** A record's status in the reader's language. */
function statusText(t: Translate, st: string): string {
    if (st === 'open' || st === 'closed') return t(`inbox.filters.${st}`);
    for (const key of [
        `search.status.${st}`,
        `campaigns.statuses.${st}`,
        `templates.statuses.${st.toUpperCase()}`,
    ]) {
        const text = t(key as MessageKey);
        if (text !== key) return text;
    }
    return st;
}

/** Tile colours: one hue per kind of thing, the same wherever it shows. */
const TINT = {
    indigo: 'from-indigo-500 to-indigo-600',
    sky: 'from-sky-500 to-blue-600',
    emerald: 'from-emerald-500 to-emerald-600',
    teal: 'from-teal-500 to-cyan-600',
    amber: 'from-amber-500 to-orange-500',
    rose: 'from-rose-500 to-pink-600',
    violet: 'from-violet-500 to-purple-600',
    slate: 'from-slate-500 to-slate-600',
} as const;
type Tint = keyof typeof TINT;

const TYPE_TINTS: Record<SearchType, Tint> = {
    contacts: 'sky',
    conversations: 'emerald',
    messages: 'emerald',
    groups: 'sky',
    segments: 'sky',
    tags: 'sky',
    campaigns: 'rose',
    templates: 'amber',
    quick_replies: 'amber',
    automations: 'violet',
    offers: 'rose',
    ai_profiles: 'indigo',
    phone_numbers: 'teal',
    webhooks: 'teal',
    users: 'slate',
    library: 'amber',
    extensions: 'violet',
    support_tickets: 'teal',
    help_articles: 'teal',
};

const PAGE_TINTS: Record<string, Tint> = {
    inbox: 'emerald',
    departments: 'emerald',
    tickets: 'emerald',
    contacts: 'sky',
    campaigns: 'rose',
    templates: 'amber',
    library: 'amber',
    automations: 'violet',
    'automation-presets': 'violet',
    market: 'violet',
    channels: 'teal',
    webhooks: 'teal',
    'api-keys': 'teal',
    support: 'teal',
    users: 'slate',
    audit: 'slate',
    'failed-jobs': 'slate',
    settings: 'slate',
    profile: 'slate',
    security: 'slate',
};

const ACTION_TINTS: Record<string, Tint> = {
    campaign: 'rose',
    contact: 'sky',
    template: 'amber',
    library: 'amber',
    automation: 'violet',
    market: 'violet',
    offer: 'rose',
    webhook: 'teal',
    support: 'teal',
    group: 'sky',
    segment: 'sky',
    user: 'slate',
    settings: 'slate',
    logout: 'slate',
};

/** The colour of a row's tile, from what it opens. */
function tintOf(row: PaletteRow): Tint {
    const p = row.payload;
    if (p.kind === 'hit') return TYPE_TINTS[p.hit.type];
    const [kind, name = ''] = row.id.split(/:(.*)/);
    if (kind === 'page') return PAGE_TINTS[name] ?? 'indigo';
    if (kind === 'settings' || p.kind === 'recent') return 'slate';
    return ACTION_TINTS[name.split('.')[0] ?? ''] ?? 'indigo';
}

const QUICK_ICONS: Record<string, LucideIcon> = {
    'campaign.create': Megaphone,
    'contact.create': UserPlus,
    'contact.import': Upload,
    'library.upload': ImagePlus,
    'template.create': FilePlus,
    'automation.create': Workflow,
    'offer.create': BadgePercent,
    'ai_profile.create': Bot,
    'webhook.create': Webhook,
    'user.invite': UserPlus,
    'settings.open': Settings,
    'group.create': FolderPlus,
    'segment.create': ListFilter,
    'support.ticket_create': LifeBuoy,
    'market.open': Puzzle,
    'partner.open': Handshake,
    'partner.usage': ChartColumn,
};

const CONTEXT_ICONS: Record<ContextAction['key'], LucideIcon> = {
    open: CornerDownLeft,
    openNewTab: ExternalLink,
    openConversation: MessagesSquare,
    openContact: BookUser,
    addToCampaign: Megaphone,
    sendCampaign: Megaphone,
    copyPhone: Copy,
    edit: Pencil,
    runs: ListChecks,
    newCampaign: Megaphone,
};

/** Plain and matched parts of a text, from the API's UTF-16 ranges. */
function Highlighted({ text, ranges }: { text: string; ranges?: Range[] }) {
    return (
        <>
            {splitHighlights(text, ranges).map((s, i) =>
                s.match ? (
                    <mark
                        key={i}
                        className="rounded-sm bg-primary/15 px-px text-foreground dark:bg-primary/30"
                    >
                        {s.text}
                    </mark>
                ) : (
                    <span key={i}>{s.text}</span>
                ),
            )}
        </>
    );
}

function readRecent(userId: string): string[] {
    try {
        return parseRecent(window.localStorage.getItem(recentKey(userId)));
    } catch {
        return [];
    }
}

function writeRecent(userId: string, list: string[]) {
    try {
        window.localStorage.setItem(recentKey(userId), JSON.stringify(list));
    } catch {
        // Private windows and blocked storage: recents are a convenience.
    }
}

/**
 * ⌘K / Ctrl+K: search the whole workspace (through the panel's /bff/search,
 * which asks the API with the user's session; the browser never talks to
 * the search engine), jump to a page or run a quick action. Arrow keys
 * move, Tab jumps between groups, Enter opens, ⌘/Ctrl+Enter opens in a new
 * tab, → shows what can be done with a hit.
 */
export function CommandPalette({
    open,
    onOpenChange,
    permissions,
    restricted,
    features = [],
    extensions,
    userId = '',
    initialQuery = '',
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    permissions: string[];
    restricted: boolean;
    /** Plan/programme features that show their own pages (partner). */
    features?: string[];
    /** What the opening button already asks for. */
    initialQuery?: string;
    /** The built-in extensions' states (/me tenant.plan.extensions):
     * pages of an extension that is not installed are left out. */
    extensions?: Readonly<Record<string, string>>;
    userId?: string;
}) {
    const t = useT();
    const mod = useModKey();
    const router = useRouter();
    const isMobile = useIsMobile();
    useBackCloses(isMobile && open, () => onOpenChange(false));
    const { resolvedTheme, setTheme } = useTheme();
    const [s, dispatch] = useReducer(reducer, initialState);
    const [recent, setRecent] = useState<string[]>([]);
    // Each opening starts empty, with the recent searches: the top bar's
    // button and ⌘K open it through `open`, which the dialog's own
    // onOpenChange does not report.
    const [wasOpen, setWasOpen] = useState(false);
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) {
            dispatch({ type: 'reset' });
            if (initialQuery) dispatch({ type: 'query', query: initialQuery });
            setRecent(userId ? readRecent(userId) : []);
        }
    }
    const list = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const seq = useRef(0);
    const q = s.query.trim();

    // Instant results: debounced, the previous request cancelled, late
    // answers ignored (reducer). An empty query still asks once for the
    // quick actions the plan locks.
    useEffect(() => {
        if (!open || restricted) return;
        const ctrl = new AbortController();
        const id = ++seq.current;
        const timer = setTimeout(
            async () => {
                dispatch({ type: 'request', seq: id });
                try {
                    const res = await fetch(`/bff/search?${searchQuery(q)}`, {
                        signal: ctrl.signal,
                        headers: { Accept: 'application/json' },
                        cache: 'no-store',
                    });
                    if (!res.ok) {
                        dispatch({
                            type: 'failure',
                            seq: id,
                            rateLimited: res.status === 429,
                        });
                        return;
                    }
                    const body = (await res.json()) as { data: SearchResults };
                    dispatch({ type: 'success', seq: id, results: body.data });
                } catch {
                    if (!ctrl.signal.aborted)
                        dispatch({ type: 'failure', seq: id });
                }
            },
            q ? 120 : 0,
        );
        return () => {
            clearTimeout(timer);
            ctrl.abort();
        };
    }, [open, restricted, q]);

    const go = useCallback(
        (href: string, newTab = false) => {
            if (newTab) {
                window.open(href, '_blank', 'noopener');
                return;
            }
            onOpenChange(false);
            if (mayLeave(href)) leaveLayer(router, href);
        },
        [onOpenChange, router],
    );

    const remember = useCallback(
        (query: string) => {
            if (!userId) return;
            const next = pushRecent(readRecent(userId), query);
            writeRecent(userId, next);
            setRecent(next);
        },
        [userId],
    );

    // Extra words that find a settings page ("kvkk" finds Data and
    // privacy); most pages are found by their label alone.
    const settingsWords = useCallback(
        (id: string) => {
            const key = `search.keywords.settingsPages.${id}` as MessageKey;
            const words = t(key);
            return words === key ? '' : words;
        },
        [t],
    );

    const quickLabel = useCallback(
        (a: QuickAction) => {
            const key =
                `search.quick.${a.key.replace(/\./g, '_')}` as MessageKey;
            const label = t(key);
            return label === key ? a.title : label;
        },
        [t],
    );

    const rows = useMemo<PaletteRow[]>(() => {
        const sections: Section<Payload>[] = [];
        const add = (
            key: SectionKey,
            items: { id: string; payload: Payload }[],
        ) =>
            sections.push({
                key,
                rows: items.map((i) => ({ ...i, section: key })),
            });

        if (!q && recent.length > 0)
            add(
                'recent',
                recent.map((r) => ({
                    id: `recent:${r}`,
                    payload: { kind: 'recent', query: r },
                })),
            );
        if (q && s.results && s.results.query.trim() === q)
            for (const g of s.results.groups)
                add(
                    g.type,
                    g.hits.map((hit) => ({
                        id: `${g.type}:${hit.id}`,
                        payload: { kind: 'hit', hit },
                    })),
                );

        const server: { id: string; payload: Payload }[] = restricted
            ? []
            : (s.results?.quick_actions ?? []).map((a) => ({
                  id: `qa:${a.key}`,
                  payload: {
                      kind: 'link',
                      label: quickLabel(a),
                      // The page itself says whether to install or to upgrade.
                      href: a.url,
                      icon: QUICK_ICONS[a.key] ?? Zap,
                      locked: a.locked,
                  },
              }));
        const client: { id: string; payload: Payload; words: string }[] = [
            {
                id: 'qa:theme',
                words: t('search.keywords.theme'),
                payload: {
                    kind: 'run',
                    label: t('search.quick.theme'),
                    icon: SunMoon,
                    run: () =>
                        setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'),
                },
            },
            {
                id: 'qa:language',
                words: t('search.keywords.language'),
                payload: {
                    kind: 'link',
                    label: t('search.quick.language'),
                    href: '/account/profile',
                    icon: Languages,
                },
            },
            {
                id: 'qa:logout',
                words: t('search.keywords.logout'),
                payload: {
                    kind: 'run',
                    label: t('search.quick.logout'),
                    icon: LogOut,
                    run: () => {
                        const f = document.createElement('form');
                        f.method = 'post';
                        f.action = '/logout';
                        document.body.appendChild(f);
                        f.submit();
                    },
                },
            },
        ];
        // Ora: with a query, it is asked right
        // away in the side panel.
        const assistant: { id: string; payload: Payload }[] = restricted
            ? []
            : [
                  {
                      id: 'qa:assistant',
                      payload: {
                          kind: 'run',
                          label: q
                              ? t('search.quick.askAssistant', { q })
                              : t('assistant.open'),
                          icon: OraMono,
                          run: () => openAssistant(q || undefined),
                      },
                  },
              ];
        const actions = [
            // Without a query the assistant leads; what was typed looks for
            // a page or a record first, so Enter must not ask the AI.
            ...(q ? [] : assistant),
            ...server,
            ...client
                .filter(
                    (c) =>
                        c.payload.kind !== 'hit' &&
                        c.payload.kind !== 'recent' &&
                        matchesQuery(q, c.payload.label, c.words),
                )
                .map(({ id, payload }) => ({ id, payload })),
            ...(q ? assistant : []),
        ];
        if (!q) add('actions', actions);

        add(
            'pages',
            visibleNav(permissions, restricted, features, extensions)
                .map((n) => ({ n, label: t(n.label) }))
                .filter(({ n, label }) =>
                    matchesQuery(
                        q,
                        label,
                        n.href,
                        n.id === 'ai-assistant'
                            ? t('search.keywords.assistant')
                            : '',
                    ),
                )
                .map(({ n, label }) => ({
                    id: `page:${n.id}`,
                    payload: {
                        kind: 'link',
                        label,
                        href: n.href,
                        icon: n.icon,
                    },
                })),
        );
        if (q && !restricted)
            add(
                'settings',
                paletteSettings(permissions, extensions)
                    .map((x) => ({
                        x,
                        label: t(`settingsNav.items.${x.id}` as MessageKey),
                    }))
                    .filter(({ x, label }) =>
                        matchesQuery(
                            q,
                            label,
                            t('search.sections.settings'),
                            settingsWords(x.id),
                        ),
                    )
                    .map(({ x, label }) => ({
                        id: `settings:${x.href}`,
                        payload: {
                            kind: 'link',
                            label,
                            href: x.href,
                            icon: Settings,
                        },
                    })),
            );
        if (q) add('actions', actions);
        if (q) {
            let best: { row: PaletteRow; score: number } | null = null;
            for (const key of ['pages', 'settings', 'actions'])
                for (const row of sections.find((x) => x.key === key)?.rows ??
                    []) {
                    const p = row.payload;
                    if (p.kind !== 'link' && p.kind !== 'run') continue;
                    const score = namedBy(q, p.label);
                    if (score > (best?.score ?? 0)) best = { row, score };
                }
            if (best) {
                const { row } = best;
                for (const x of sections)
                    x.rows = x.rows.filter((y) => y !== row);
                add('best', [row]);
            }
        }
        return flatten(sections);
    }, [
        q,
        recent,
        s.results,
        restricted,
        quickLabel,
        settingsWords,
        t,
        setTheme,
        resolvedTheme,
        permissions,
        features,
        extensions,
    ]);

    const active = Math.min(s.active, Math.max(0, rows.length - 1));
    const contextRow = s.context
        ? rows.find((r) => r.id === s.context)
        : undefined;
    const contextHit =
        contextRow?.payload.kind === 'hit' ? contextRow.payload.hit : undefined;
    const ctxActions = useMemo(
        () => (contextHit ? contextActions(contextHit, permissions) : []),
        [contextHit, permissions],
    );

    useEffect(() => {
        list.current
            ?.querySelector(
                `[data-index="${contextHit ? s.contextActive : active}"]`,
            )
            ?.scrollIntoView({ block: 'nearest' });
    }, [active, contextHit, s.contextActive]);

    const runRow = (row: PaletteRow | undefined, newTab = false) => {
        if (!row) return;
        const p = row.payload;
        switch (p.kind) {
            case 'hit':
                remember(s.query);
                go(p.hit.url, newTab || isExternal(p.hit.url));
                return;
            case 'recent':
                dispatch({ type: 'query', query: p.query });
                input.current?.focus();
                return;
            case 'link':
                go(p.href, newTab);
                return;
            case 'run':
                onOpenChange(false);
                p.run();
        }
    };

    const runContext = (a: ContextAction | undefined, newTab = false) => {
        if (!a) return;
        if (a.copy) {
            void navigator.clipboard
                ?.writeText(a.copy)
                .then(() => toast.success(t('search.copied')))
                .catch(() => undefined);
            return;
        }
        if (!a.href) return;
        remember(s.query);
        go(a.href, newTab || !!a.newTab);
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        const mod = e.metaKey || e.ctrlKey;
        if (contextHit) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                dispatch({
                    type: 'moveContext',
                    delta: e.key === 'ArrowDown' ? 1 : -1,
                    count: ctxActions.length,
                });
            } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
                e.preventDefault();
                dispatch({ type: 'closeContext' });
            } else if (e.key === 'Enter') {
                e.preventDefault();
                runContext(ctxActions[s.contextActive], mod);
            } else if (e.key === 'Tab') {
                e.preventDefault();
            }
            return;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            dispatch({
                type: 'move',
                delta: e.key === 'ArrowDown' ? 1 : -1,
                count: rows.length,
            });
        } else if (e.key === 'Tab') {
            e.preventDefault();
            dispatch({ type: 'jump', dir: e.shiftKey ? -1 : 1, rows });
        } else if (e.key === 'Enter') {
            e.preventDefault();
            runRow(rows[active], mod);
        } else if (e.key === 'ArrowRight') {
            const el = e.currentTarget;
            const row = rows[active];
            if (
                row?.payload.kind === 'hit' &&
                el.selectionStart === el.value.length
            ) {
                e.preventDefault();
                dispatch({ type: 'openContext', id: row.id });
            }
        }
    };

    const sectionLabel = (k: SectionKey) =>
        t(`search.sections.${k}` as MessageKey);
    const loading = s.status === 'loading' && !!q;
    const engineLimited = !!q && s.results?.engine === 'database';
    const showNoResults =
        !!q &&
        s.status === 'done' &&
        // The assistant is always offered; it is no result.
        rows.every((r) => r.id === 'qa:assistant') &&
        s.results?.query.trim() === q;
    const optionId = (i: number) => `palette-option-${i}`;
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                showCloseButton={false}
                aria-describedby={undefined}
                onEscapeKeyDown={(e) => {
                    if (contextHit) {
                        e.preventDefault();
                        dispatch({ type: 'closeContext' });
                    }
                }}
                className="top-0 left-0 flex h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 sm:top-[12%] sm:left-1/2 sm:h-auto sm:max-h-[76vh] sm:max-w-2xl sm:-translate-x-1/2 sm:rounded-xl"
                data-testid="command-palette"
            >
                <DialogTitle className="sr-only">
                    {t('search.label')}
                </DialogTitle>
                <div className="flex items-center gap-3 border-b px-4">
                    {loading ? (
                        <LoaderCircle className="size-4 shrink-0 animate-spin text-muted-foreground" />
                    ) : (
                        <Search className="size-4 shrink-0 text-muted-foreground" />
                    )}
                    <input
                        ref={input}
                        autoFocus
                        value={s.query}
                        role="combobox"
                        aria-label={t('search.label')}
                        aria-expanded
                        aria-controls="palette-list"
                        aria-autocomplete="list"
                        aria-activedescendant={
                            rows.length > 0 && !contextHit
                                ? optionId(active)
                                : undefined
                        }
                        placeholder={t('search.placeholder')}
                        maxLength={100}
                        enterKeyHint="search"
                        autoComplete="off"
                        spellCheck={false}
                        className="h-14 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:h-12 sm:text-sm"
                        onChange={(e) =>
                            dispatch({ type: 'query', query: e.target.value })
                        }
                        onKeyDown={onKeyDown}
                    />
                    {s.query && (
                        <button
                            type="button"
                            aria-label={t('search.clear')}
                            onClick={() => {
                                dispatch({ type: 'query', query: '' });
                                input.current?.focus();
                            }}
                            className="rounded p-1 text-muted-foreground hover:text-foreground"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                    <Kbd className="hidden sm:inline-flex">Esc</Kbd>
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className="text-sm text-muted-foreground sm:hidden"
                    >
                        {t('search.footer.close')}
                    </button>
                </div>

                {(engineLimited || s.status === 'error') && (
                    <p
                        role="status"
                        className="flex items-center gap-2 border-b bg-muted/50 px-4 py-2 text-xs text-muted-foreground"
                    >
                        <Info className="size-3.5 shrink-0" />
                        {s.status === 'error'
                            ? t(
                                  s.rateLimited
                                      ? 'search.rateLimited'
                                      : 'search.error',
                              )
                            : t('search.limited')}
                    </p>
                )}

                <div
                    ref={list}
                    id="palette-list"
                    role="listbox"
                    aria-label={t('search.label')}
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
                >
                    {contextHit ? (
                        <>
                            <button
                                type="button"
                                onClick={() =>
                                    dispatch({ type: 'closeContext' })
                                }
                                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-muted-foreground hover:bg-accent"
                            >
                                <ChevronLeft className="size-3.5" />
                                {t('search.context.back')}
                            </button>
                            <p className="truncate px-2 pt-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                {t('search.context.title', {
                                    name: contextHit.title,
                                })}
                            </p>
                            {ctxActions.map((a, i) => {
                                const Icon = CONTEXT_ICONS[a.key];
                                return (
                                    <div
                                        key={a.key}
                                        role="option"
                                        aria-selected={i === s.contextActive}
                                        data-index={i}
                                        onMouseEnter={() =>
                                            dispatch({
                                                type: 'moveContext',
                                                delta: i - s.contextActive,
                                                count: ctxActions.length,
                                            })
                                        }
                                        onClick={(e) =>
                                            runContext(
                                                a,
                                                e.metaKey || e.ctrlKey,
                                            )
                                        }
                                        className={cn(
                                            'flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-sm',
                                            i === s.contextActive &&
                                                'bg-accent text-accent-foreground',
                                        )}
                                    >
                                        <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-background">
                                            <Icon className="size-4" />
                                        </span>
                                        {t(
                                            `search.context.${a.key}` as MessageKey,
                                        )}
                                    </div>
                                );
                            })}
                        </>
                    ) : (
                        <>
                            {!q && recent.length === 0 && (
                                <div className="px-3 pt-4 pb-2">
                                    <p className="text-sm font-medium">
                                        {t('search.emptyTitle')}
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {t('search.emptyHint')}
                                    </p>
                                </div>
                            )}
                            {showNoResults && (
                                <div
                                    className="px-3 py-6 text-center"
                                    data-testid="palette-no-results"
                                >
                                    <p className="text-sm font-medium">
                                        {t('search.noResults', { query: q })}
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {t('search.noResultsHint')}
                                    </p>
                                </div>
                            )}
                            {rows.map((row, i) => {
                                const heading =
                                    i === 0 ||
                                    rows[i - 1]?.section !== row.section;
                                return (
                                    <div key={row.id}>
                                        {heading && (
                                            <div className="flex items-center justify-between px-2 pt-3 pb-1">
                                                <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                                    {sectionLabel(row.section)}
                                                </p>
                                                {row.section === 'recent' && (
                                                    <button
                                                        type="button"
                                                        className="text-[11px] text-muted-foreground hover:text-foreground"
                                                        onClick={() => {
                                                            writeRecent(
                                                                userId,
                                                                [],
                                                            );
                                                            setRecent([]);
                                                            input.current?.focus();
                                                        }}
                                                    >
                                                        {t(
                                                            'search.clearRecent',
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                        <PaletteOption
                                            row={row}
                                            index={i}
                                            id={optionId(i)}
                                            selected={i === active}
                                            lockedLabel={t('search.locked')}
                                            moreLabel={t('search.context.more')}
                                            statusLabel={(st) =>
                                                statusText(t, st)
                                            }
                                            onHover={() =>
                                                dispatch({
                                                    type: 'set',
                                                    index: i,
                                                })
                                            }
                                            onRun={(newTab) =>
                                                runRow(row, newTab)
                                            }
                                            onMore={() => {
                                                dispatch({
                                                    type: 'set',
                                                    index: i,
                                                });
                                                dispatch({
                                                    type: 'openContext',
                                                    id: row.id,
                                                });
                                                input.current?.focus();
                                            }}
                                        />
                                    </div>
                                );
                            })}
                        </>
                    )}
                </div>

                <div className="hidden items-center gap-4 border-t px-4 py-2 text-[11px] text-muted-foreground sm:flex">
                    <span className="flex items-center gap-1">
                        <Kbd>↑</Kbd>
                        <Kbd>↓</Kbd> {t('search.footer.navigate')}
                    </span>
                    <span className="flex items-center gap-1">
                        <Kbd>↵</Kbd> {t('search.footer.open')}
                    </span>
                    <span className="flex items-center gap-1">
                        <Kbd>{mod('↵')}</Kbd> {t('search.footer.newTab')}
                    </span>
                    <span className="flex items-center gap-1">
                        <Kbd>Tab</Kbd> {t('search.footer.groups')}
                    </span>
                    <span className="flex items-center gap-1">
                        <Kbd>→</Kbd> {t('search.footer.actions')}
                    </span>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function PaletteOption({
    row,
    index,
    id,
    selected,
    lockedLabel,
    moreLabel,
    statusLabel,
    onHover,
    onRun,
    onMore,
}: {
    row: PaletteRow;
    index: number;
    id: string;
    selected: boolean;
    lockedLabel: string;
    moreLabel: string;
    statusLabel: (s: string) => string;
    onHover: () => void;
    onRun: (newTab: boolean) => void;
    onMore: () => void;
}) {
    const formatDateTime = useFormatDateTime();
    const p = row.payload;
    let Icon: LucideIcon;
    let title: React.ReactNode;
    let sub: React.ReactNode = null;
    let badge: React.ReactNode = null;
    switch (p.kind) {
        case 'hit':
            Icon = TYPE_ICONS[p.hit.type];
            title = (
                <Highlighted
                    text={p.hit.title}
                    ranges={p.hit.highlights.title}
                />
            );
            if (p.hit.subtitle)
                sub = (
                    <Highlighted
                        text={p.hit.subtitle}
                        ranges={p.hit.highlights.subtitle}
                    />
                );
            if (p.hit.type === 'messages' && p.hit.at)
                badge = (
                    <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDateTime(p.hit.at)}
                    </span>
                );
            else if (p.hit.status)
                badge = (
                    <span className="hidden shrink-0 rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline">
                        {statusLabel(p.hit.status)}
                    </span>
                );
            break;
        case 'recent':
            Icon = Clock;
            title = p.query;
            break;
        case 'link':
            Icon = p.icon;
            title = p.label;
            if (p.locked)
                badge = (
                    <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                        <Lock className="size-3" aria-hidden />
                        {lockedLabel}
                    </span>
                );
            break;
        case 'run':
            Icon = p.icon;
            title = p.label;
            break;
    }
    return (
        <div
            id={id}
            role="option"
            aria-selected={selected}
            data-index={index}
            data-section={row.section}
            onMouseMove={selected ? undefined : onHover}
            onClick={(e) => onRun(e.metaKey || e.ctrlKey)}
            className={cn(
                'group flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm',
                selected && 'bg-accent text-accent-foreground',
            )}
        >
            <span
                className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-lg bg-linear-to-br text-white shadow-xs',
                    TINT[tintOf(row)],
                )}
            >
                <Icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate">{title}</span>
                {sub && (
                    <span className="block truncate text-xs text-muted-foreground">
                        {sub}
                    </span>
                )}
            </span>
            {badge}
            {p.kind === 'hit' && (
                <button
                    type="button"
                    aria-label={moreLabel}
                    tabIndex={-1}
                    onClick={(e) => {
                        e.stopPropagation();
                        onMore();
                    }}
                    className={cn(
                        'shrink-0 rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground',
                        !selected && 'sm:invisible sm:group-hover:visible',
                    )}
                >
                    <Ellipsis className="size-4" />
                </button>
            )}
            {selected && (
                <CornerDownLeft className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" />
            )}
        </div>
    );
}
