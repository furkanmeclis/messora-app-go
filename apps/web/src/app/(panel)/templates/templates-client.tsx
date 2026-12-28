'use client';

import {
    useEffect,
    useMemo,
    useState,
    useTransition,
    type ReactNode,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
    AlertCircle,
    Braces,
    FileText,
    Image as ImageIcon,
    Info,
    Layers,
    Plus,
    RefreshCw,
    Search,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { HelpLink } from '@/components/help-link';
import { Highlight, MARK } from '@/components/highlight';
import { notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { useLocale, useT } from '@/i18n/client';
import { rejectionReason } from '@/i18n/meta-terms';
import { STATUS_TONE, TEMPLATE_STATUS_ICON } from '@/lib/status-icons';
import { categoryNews } from '@/lib/template-detail';
import { templateLanguageName } from '@/lib/template-languages';
import {
    findRanges,
    matchTemplate,
    searchWords,
    type HiddenPart,
} from '@/lib/template-search';
import {
    TEMPLATE_STATUSES,
    isMediaHeader,
    isRejection,
    shapeOf,
} from '@/lib/templates';
import type { Schemas, Template } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    TemplateSortSelect,
    useTemplateSort,
} from '@/components/template-sort';
import { sortTemplates } from '@/lib/template-sort';
import { TagChip, TagDot } from '../contacts/tag-chip';
import {
    SaveTemplateMediaChoice,
    useSaveTemplateMedia,
    useTemplateMediaImport,
} from '../library/template-media';
import { syncAccountAction } from '../settings/phone-numbers/actions';
import { loadTemplate } from './actions';
import {
    CampaignButton,
    CopyButton,
    DeleteTemplate,
    type TemplateRights,
} from './template-actions';
import {
    CATEGORIES,
    TemplateStatusBadge,
    categoryLabel,
    hasQuality,
    isRejected,
    qualityLabel,
    statusLabel,
} from './template-labels';
import { TemplatePanel } from './template-panel';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Option = { id: string; name: string };

const ALL = 'all';

// ── Filters ───────────────────────────────────────────────────────────────

export function TemplateFilters({
    accounts,
    account,
    status,
}: {
    accounts: Option[];
    account: string;
    status: string;
}) {
    const t = useT();
    const router = useRouter();
    const pathname = usePathname();
    const go = (next: { account?: string; status?: string }) => {
        // The search and the list's own filters stay as they are.
        const q = new URLSearchParams(window.location.search);
        const set = (k: string, v: string) =>
            v && v !== ALL ? q.set(k, v) : q.delete(k);
        set('account', next.account ?? account);
        set('status', next.status ?? status);
        const qs = q.toString();
        router.push(qs ? `${pathname}?${qs}` : pathname);
    };
    return (
        <div className="flex flex-wrap items-center gap-2">
            {accounts.length > 1 && (
                <Select
                    value={account || ALL}
                    onValueChange={(v) => go({ account: v })}
                >
                    <SelectTrigger
                        className="w-56"
                        aria-label={t('templates.filters.account')}
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value={ALL}>
                            {t('templates.filters.allAccounts')}
                        </SelectItem>
                        {accounts.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                                {a.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
            <Select
                value={status || ALL}
                onValueChange={(v) => go({ status: v })}
            >
                <SelectTrigger
                    className="w-44"
                    aria-label={t('templates.filters.status')}
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value={ALL}>
                        <Layers className="text-muted-foreground" />
                        {t('templates.filters.allStatuses')}
                    </SelectItem>
                    {TEMPLATE_STATUSES.map((s) => {
                        const Icon = TEMPLATE_STATUS_ICON[s] ?? Layers;
                        return (
                            <SelectItem key={s} value={s}>
                                <Icon className={STATUS_TONE[s]} />
                                {statusLabel(t, s)}
                            </SelectItem>
                        );
                    })}
                </SelectContent>
            </Select>
            {(account || status) && (
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => go({ account: '', status: '' })}
                >
                    <X /> {t('templates.filters.clear')}
                </Button>
            )}
        </div>
    );
}

/**
 * Meta decides on a submitted template within minutes: while one waits, a
 * visible page asks again every half minute and when it is returned to.
 */
function usePendingRefresh(waiting: boolean) {
    const router = useRouter();
    useEffect(() => {
        if (!waiting) return;
        const refresh = () => {
            if (document.visibilityState === 'visible') router.refresh();
        };
        const timer = setInterval(refresh, 30_000);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [waiting, router]);
}

// ── List ──────────────────────────────────────────────────────────────────

/** Changes the address without asking the server for the page again. */
function setQuery(patch: Record<string, string>, add = false) {
    const url = new URL(window.location.href);
    for (const [k, v] of Object.entries(patch)) {
        if (v && v !== ALL) url.searchParams.set(k, v);
        else url.searchParams.delete(k);
    }
    window.history[add ? 'pushState' : 'replaceState'](null, '', url);
}

/** The template named by ?id=, also one the list leaves out. */
function useOpenTemplate(templates: Template[]) {
    const t = useT();
    const raw = useSearchParams().get('id')?.trim().toLowerCase() ?? '';
    const listed = templates.find((x) => x.id === raw);
    const [other, setOther] = useState<Template | null>(null);
    const [again, setAgain] = useState(0);
    const missing = !!raw && !listed;
    useEffect(() => {
        if (!missing) return;
        let gone = false;
        const load = UUID.test(raw) ? loadTemplate(raw) : Promise.resolve(null);
        void load.then((r) => {
            if (gone) return;
            if (r?.ok) {
                setOther(r.data);
                return;
            }
            setQuery({ id: '' });
            if (!r || r.code === 'NOT_FOUND') toast.error(t('search.notFound'));
            else notify(r);
        });
        return () => {
            gone = true;
        };
    }, [missing, raw, again, t]);
    return {
        open: listed ?? (missing && other?.id === raw ? other : null),
        reload: () => setAgain((n) => n + 1),
    };
}

const openerId = (id: string) => `template-open-${id}`;

export function TemplateList({
    templates,
    rights,
    filtered,
    hasAccounts,
    tags,
    departments = [],
}: {
    templates: Template[];
    rights: TemplateRights;
    filtered: boolean;
    hasAccounts: boolean;
    /** The workspace's own tags for templates. */
    tags: Schemas['TemplateTag'][];
    /** Departments mode: the departments a template can be opened to
     * (empty: no department assignment). */
    departments?: Schemas['DepartmentRef'][];
}) {
    const t = useT();
    const router = useRouter();
    const locale = useLocale();
    const params = useSearchParams();
    const cat = params.get('category') || ALL;
    const lang = params.get('language') || ALL;
    const head = params.get('header') || ALL;
    // A tag that is gone filters nothing.
    const tag = tags.find((x) => x.id === params.get('tag'))?.id ?? ALL;
    const [q, setQ] = useState(params.get('q') ?? '');
    const words = useMemo(() => searchWords(q), [q]);
    useEffect(() => {
        // Not with every letter: browsers limit how often it may change.
        const timer = setTimeout(() => {
            const now = new URL(window.location.href).searchParams.get('q');
            if ((now ?? '') !== q.trim()) setQuery({ q: q.trim() });
        }, 300);
        return () => clearTimeout(timer);
    }, [q]);
    const [sort, setSort] = useTemplateSort();
    const { open, reload } = useOpenTemplate(templates);
    const show = (id: string) => setQuery({ id }, !open);
    const close = () => {
        const id = open?.id;
        setQuery({ id: '' });
        if (id)
            requestAnimationFrame(() =>
                document.getElementById(openerId(id))?.focus(),
            );
    };
    const clear = () => {
        setQ('');
        setQuery({ q: '', category: '', language: '', header: '', tag: '' });
    };
    const languages = [...new Set(templates.map((x) => x.language))].sort();
    const shown = sortTemplates(templates, sort).flatMap((x) => {
        const sh = shapeOf(x);
        if (cat !== ALL && x.category.toUpperCase() !== cat) return [];
        if (lang !== ALL && x.language !== lang) return [];
        if (tag !== ALL && !x.tags?.some((y) => y.id === tag)) return [];
        if (
            head !== ALL &&
            (head === 'media' ? !isMediaHeader(sh.header) : sh.header !== head)
        )
            return [];
        const match = matchTemplate(x, words);
        return match ? [{ tpl: x, hidden: match.hidden }] : [];
    });

    usePendingRefresh(
        templates.some((x) => x.status.toUpperCase() === 'PENDING'),
    );

    const panel = (
        <TemplatePanel
            template={open}
            onClose={close}
            rights={rights}
            tags={tags}
            departments={departments}
            words={words}
            onChanged={() => {
                router.refresh();
                reload();
            }}
        />
    );
    if (templates.length === 0) {
        return (
            <>
                <EmptyList filtered={filtered} hasAccounts={hasAccounts} />
                {panel}
            </>
        );
    }
    const select = (
        label: string,
        name: string,
        value: string,
        options: [string, ReactNode][],
    ) => (
        <Select value={value} onValueChange={(v) => setQuery({ [name]: v })}>
            <SelectTrigger className="w-auto min-w-36" aria-label={label}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {options.map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                        {l}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
    return (
        <div className="@container space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full @xl:w-64">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        aria-label={t('templates.list.search')}
                        placeholder={t('templates.list.search')}
                        className="pl-8"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                    />
                </div>
                <TemplateSortSelect value={sort} onChange={setSort} />
                {select(t('templates.list.category'), 'category', cat, [
                    [ALL, t('templates.list.allCategories')],
                    ...CATEGORIES.map((c): [string, string] => [
                        c,
                        categoryLabel(t, c),
                    ]),
                ])}
                {languages.length > 1 &&
                    select(t('templates.list.language'), 'language', lang, [
                        [ALL, t('templates.list.allLanguages')],
                        ...languages.map((l): [string, string] => [
                            l,
                            templateLanguageName(l, locale),
                        ]),
                    ])}
                {select(t('templates.list.headerType'), 'header', head, [
                    [ALL, t('templates.list.allHeaders')],
                    ['none', t('templates.create.headerKinds.NONE')],
                    ['text', t('templates.create.headerKinds.TEXT')],
                    ['media', t('templates.list.mediaHeader')],
                ])}
                {tags.length > 0 &&
                    select(t('templates.tags.filter'), 'tag', tag, [
                        [ALL, t('templates.tags.all')],
                        ...tags.map((x): [string, ReactNode] => [
                            x.id,
                            <span
                                key={x.id}
                                className="flex items-center gap-2"
                            >
                                <TagDot color={x.color} />
                                {x.name}
                            </span>,
                        ]),
                    ])}
                <span
                    className="ml-auto text-sm text-muted-foreground"
                    role="status"
                >
                    {t('templates.list.count', { count: shown.length })}
                </span>
            </div>
            {shown.length === 0 ? (
                <Empty className="rounded-lg border py-10">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <Search />
                        </EmptyMedia>
                        <EmptyTitle>
                            {t('templates.list.emptyFiltered')}
                        </EmptyTitle>
                    </EmptyHeader>
                    <Button variant="outline" size="sm" onClick={clear}>
                        <X /> {t('templates.filters.clear')}
                    </Button>
                </Empty>
            ) : (
                <ul
                    className="grid gap-4 @2xl:grid-cols-2 @6xl:grid-cols-3"
                    aria-label={t('templates.list.label')}
                >
                    {shown.map(({ tpl, hidden }) => (
                        <li key={tpl.id} className="min-w-0">
                            <TemplateCard
                                tpl={tpl}
                                words={words}
                                hidden={hidden}
                                rights={rights}
                                current={open?.id === tpl.id}
                                onOpen={() => show(tpl.id)}
                                onDeleted={() => {
                                    if (open?.id === tpl.id) close();
                                }}
                            />
                        </li>
                    ))}
                </ul>
            )}
            {panel}
        </div>
    );
}

function EmptyList({
    filtered,
    hasAccounts,
}: {
    filtered: boolean;
    hasAccounts: boolean;
}) {
    const t = useT();
    return (
        <Card>
            <CardContent>
                <Empty className="py-10">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <FileText />
                        </EmptyMedia>
                        <EmptyTitle>
                            {filtered
                                ? t('templates.list.emptyFiltered')
                                : t('templates.list.empty')}
                        </EmptyTitle>
                        <EmptyDescription>
                            {filtered
                                ? t('templates.list.emptyFilteredHint')
                                : hasAccounts
                                  ? t('templates.list.emptyHint')
                                  : t('templates.list.emptyNoAccounts')}
                        </EmptyDescription>
                    </EmptyHeader>
                    {!filtered && !hasAccounts && (
                        <Button asChild>
                            <Link href="/settings/meta">
                                {t('overview.home.start.steps.number.action')}
                            </Link>
                        </Button>
                    )}
                    <HelpLink article="message-templates" />
                </Empty>
            </CardContent>
        </Card>
    );
}

function TemplateCard({
    tpl,
    words,
    hidden,
    rights,
    current,
    onOpen,
    onDeleted,
}: {
    tpl: Template;
    words: string[];
    /** Where the search matched outside what the card shows. */
    hidden: HiddenPart[];
    rights: TemplateRights;
    /** Its details are open beside the list. */
    current: boolean;
    onOpen: () => void;
    onDeleted: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const sh = shapeOf(tpl);
    const vars =
        sh.headerVars.length + sh.bodyVars.length + sh.urlButtons.length;
    const news = categoryNews(tpl);
    return (
        <Card
            className={cn(
                'flex h-full flex-col gap-3 py-4 transition-shadow',
                current && 'ring-2 ring-primary',
            )}
            data-testid="template"
            aria-current={current || undefined}
        >
            <CardContent className="flex flex-1 flex-col gap-3 px-4">
                <div className="flex items-start justify-between gap-2">
                    <h2 className="min-w-0 font-mono text-sm font-medium">
                        <button
                            type="button"
                            className="block max-w-full truncate rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                            title={tpl.name}
                            onClick={onOpen}
                        >
                            <Highlight text={tpl.name} words={words} />
                        </button>
                    </h2>
                    <TemplateStatusBadge status={tpl.status} />
                </div>
                <div className="flex flex-wrap gap-1">
                    <Badge variant="outline" title={tpl.language}>
                        {templateLanguageName(tpl.language, locale)}
                    </Badge>
                    <Badge variant="outline">
                        {categoryLabel(t, tpl.category)}
                        {news?.kind === 'announced' &&
                            ` → ${categoryLabel(t, news.to)}`}
                    </Badge>
                    {isMediaHeader(sh.header) && (
                        <Badge variant="secondary">
                            <ImageIcon /> {t(`params.media.${sh.header}`)}
                        </Badge>
                    )}
                    {sh.lto && (
                        <Badge variant="secondary">
                            {t('templates.builder.kinds.lto')}
                        </Badge>
                    )}
                    {sh.cards.length > 0 && (
                        <Badge variant="secondary">
                            {t('templates.builder.kinds.carousel')}
                        </Badge>
                    )}
                    {hasQuality(tpl) && tpl.quality_score && (
                        <Badge
                            variant="outline"
                            data-quality={tpl.quality_score.toUpperCase()}
                        >
                            {t('templates.list.qualityLabel')}:{' '}
                            {qualityLabel(t, tpl.quality_score)}
                        </Badge>
                    )}
                    {vars > 0 && (
                        <Badge variant="secondary">
                            <Braces />{' '}
                            {t('campaigns.wizard.variableCount', {
                                count: vars,
                            })}
                        </Badge>
                    )}
                    {(tpl.tags ?? []).map((x) => (
                        <TagChip key={x.id} name={x.name} color={x.color}>
                            {findRanges(x.name, words).length > 0 && (
                                <span
                                    aria-hidden
                                    className={cn(MARK, 'size-1.5')}
                                />
                            )}
                        </TagChip>
                    ))}
                </div>
                {isRejected(tpl) && isRejection(tpl.rejected_reason) && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {t('templates.list.rejected', {
                                reason: rejectionReason(
                                    t,
                                    tpl.rejected_reason!,
                                ),
                            })}
                        </AlertDescription>
                    </Alert>
                )}
                {/* Long messages scroll, so that one does not stretch the
                    cards next to it; a search shows them whole. */}
                <WhatsAppPreview
                    components={tpl.components}
                    category={tpl.category}
                    mediaSrc={sh.exampleMedia}
                    words={words}
                    className={
                        words.length > 0
                            ? undefined
                            : 'max-h-96 overflow-y-auto'
                    }
                />
                {hidden.length > 0 && (
                    <p
                        className="text-xs text-muted-foreground"
                        data-testid="template-found-in"
                    >
                        {t('templates.search.foundIn', {
                            parts: hidden
                                .map((p) => t(`templates.search.parts.${p}`))
                                .join(', '),
                        })}
                    </p>
                )}
                <div className="mt-auto flex items-start gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                        {rights.canCampaign && (
                            <CampaignButton template={tpl} />
                        )}
                        {rights.canCopy && <CopyButton template={tpl} />}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                        <Button
                            id={openerId(tpl.id)}
                            size="icon-sm"
                            variant="ghost"
                            title={t('templates.list.details')}
                            aria-label={`${t('templates.list.details')}: ${tpl.name}`}
                            onClick={onOpen}
                        >
                            <Info />
                        </Button>
                        {rights.manage && (
                            <DeleteTemplate
                                template={tpl}
                                onDeleted={onDeleted}
                            />
                        )}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

/** Pulls templates (and numbers) from Meta for every account. */
export function SyncTemplatesButton({
    accounts,
    canSaveMedia,
}: {
    accounts: Option[];
    /** May also save the templates' images to the library. */
    canSaveMedia: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const { guard } = useReauth();
    const [pending, start] = useTransition();
    const [saveMedia] = useSaveTemplateMedia();
    const importMedia = useTemplateMediaImport();
    const button = (
        <Button
            variant="outline"
            shortcut="s"
            disabled={pending || accounts.length === 0}
            onClick={() =>
                start(async () => {
                    let templates = 0;
                    const synced: string[] = [];
                    for (const a of accounts) {
                        const r = await guard(() => syncAccountAction(a.id));
                        if (!r.ok) {
                            toast.error(`${a.name}: ${r.message}`);
                            continue;
                        }
                        templates += r.data.templates;
                        synced.push(a.id);
                    }
                    toast.success(t('templates.synced', { count: templates }));
                    if (canSaveMedia && saveMedia && synced.length > 0) {
                        await importMedia(synced);
                    }
                    router.refresh();
                })
            }
        >
            {pending ? <Spinner /> : <RefreshCw />}{' '}
            {t('templates.syncFromMeta')}
        </Button>
    );
    if (!canSaveMedia || accounts.length === 0) return button;
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <SaveTemplateMediaChoice disabled={pending} />
            {button}
        </div>
    );
}

// ── Create ────────────────────────────────────────────────────────────────

/** Opens the template builder (/templates/new). */
export function NewTemplateButton() {
    const t = useT();
    const router = useRouter();
    return (
        <Button
            shortcut="n"
            onClick={() => router.push('/templates/new')}
            data-testid="new-template"
        >
            <Plus /> {t('templates.create.open')}
        </Button>
    );
}
