'use client';

import { rejectionReason } from '@/i18n/meta-terms';
import { fold } from '@/i18n/text';
import { useEffect, useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useOpenRecordFromQuery } from '@/hooks/use-open-from-query';
import { TemplateDepartments } from './template-departments';
import {
    AlertCircle,
    Braces,
    FileText,
    Image as ImageIcon,
    Info,
    Layers,
    Megaphone,
    PencilLine,
    Plus,
    RefreshCw,
    Search,
    Trash2,
    X,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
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
import { useFormatDateTime } from '@/components/display-preferences';
import { useLocale, useT } from '@/i18n/client';
import { templateLanguageName } from '@/lib/template-languages';
import type { Translate } from '@/i18n/translate';
import {
    TEMPLATE_STATUSES,
    isMediaHeader,
    parseComponents,
    isRejection,
    shapeOf,
    templateKey,
} from '@/lib/templates';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import {
    SaveTemplateMediaChoice,
    useSaveTemplateMedia,
    useTemplateMediaImport,
} from '../library/template-media';
import { syncAccountAction } from '../settings/phone-numbers/actions';
import { STATUS_TONE, TEMPLATE_STATUS_ICON } from '@/lib/status-icons';
import type { Schemas, Template } from '@/lib/types';
import { deleteTemplateAction, loadTemplate } from './actions';
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { HelpLink } from '@/components/help-link';

type Option = { id: string; name: string };

const ALL = 'all';

/** A Meta status in the user's language; unknown values as Meta sends them. */
function statusLabel(t: Translate, s: string): string {
    return (TEMPLATE_STATUSES as readonly string[]).includes(s)
        ? t(`templates.statuses.${s as (typeof TEMPLATE_STATUSES)[number]}`)
        : s.charAt(0) + s.slice(1).toLowerCase();
}

/** A template category as the builder names it: "Marketing". */
function categoryLabel(t: Translate, c: string): string {
    return c in CATEGORIES
        ? t(`templates.categories.${c as Category}`)
        : c.toLowerCase();
}

export function TemplateStatusBadge({ status }: { status: string }) {
    const t = useT();
    const s = status.toUpperCase();
    const bad = s === 'REJECTED' || s === 'DISABLED';
    const Icon = TEMPLATE_STATUS_ICON[s];
    return (
        <Badge variant={bad ? 'destructive' : 'outline'} data-status={s}>
            {Icon && <Icon className={bad ? undefined : STATUS_TONE[s]} />}
            {statusLabel(t, s)}
        </Badge>
    );
}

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
        const q = new URLSearchParams();
        const a = next.account ?? account;
        const s = next.status ?? status;
        if (a && a !== ALL) q.set('account', a);
        if (s && s !== ALL) q.set('status', s);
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
                    onClick={() => router.push(pathname)}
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

export function TemplateList({
    templates,
    manage,
    canCopy,
    canCampaign,
    filtered,
    hasAccounts,
    departments = [],
}: {
    templates: Template[];
    manage: boolean;
    /** The builder can be opened (it needs the WhatsApp accounts). */
    canCopy: boolean;
    canCampaign: boolean;
    filtered: boolean;
    hasAccounts: boolean;
    /** Departments mode: the departments a template can be opened to
     * (empty: no department assignment). */
    departments?: Schemas['DepartmentRef'][];
}) {
    const t = useT();
    const [q, setQ] = useState('');
    const locale = useLocale();
    const [cat, setCat] = useState('all');
    const [lang, setLang] = useState('all');
    const [head, setHead] = useState('all');
    const [open, setOpen] = useState<Template | null>(null);
    // ?id= (search results) opens the template's details, also one the
    // filters leave out.
    useOpenRecordFromQuery(
        (id) => templates.find((x) => x.id === id),
        setOpen,
        loadTemplate,
    );
    const category = (c: string) => categoryLabel(t, c);
    const languages = [...new Set(templates.map((x) => x.language))].sort();
    const shown = templates.filter((x) => {
        const sh = shapeOf(x);
        if (q && !fold(`${x.name} ${x.language}`).includes(fold(q.trim())))
            return false;
        if (cat !== 'all' && x.category.toUpperCase() !== cat) return false;
        if (lang !== 'all' && x.language !== lang) return false;
        if (
            head !== 'all' &&
            (head === 'media' ? !isMediaHeader(sh.header) : sh.header !== head)
        )
            return false;
        return true;
    });

    usePendingRefresh(
        templates.some((x) => x.status.toUpperCase() === 'PENDING'),
    );

    if (templates.length === 0) {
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
                                    {t(
                                        'overview.home.start.steps.number.action',
                                    )}
                                </Link>
                            </Button>
                        )}
                        <HelpLink article="message-templates" />
                    </Empty>
                </CardContent>
            </Card>
        );
    }
    const select = (
        label: string,
        value: string,
        onChange: (v: string) => void,
        options: [string, string][],
    ) => (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger className="w-auto min-w-40" aria-label={label}>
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
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        aria-label={t('templates.list.search')}
                        placeholder={t('templates.list.search')}
                        className="pl-8"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                    />
                </div>
                {select(t('templates.list.category'), cat, setCat, [
                    ['all', t('templates.list.allCategories')],
                    ...(Object.keys(CATEGORIES) as Category[]).map(
                        (c) =>
                            [c, t(`templates.categories.${c}`)] as [
                                string,
                                string,
                            ],
                    ),
                ])}
                {languages.length > 1 &&
                    select(t('templates.list.language'), lang, setLang, [
                        ['all', t('templates.list.allLanguages')],
                        ...languages.map(
                            (l) =>
                                [l, templateLanguageName(l, locale)] as [
                                    string,
                                    string,
                                ],
                        ),
                    ])}
                {select(t('templates.list.headerType'), head, setHead, [
                    ['all', t('templates.list.allHeaders')],
                    ['none', t('templates.create.headerKinds.NONE')],
                    ['text', t('templates.create.headerKinds.TEXT')],
                    ['media', t('templates.list.mediaHeader')],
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
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            setQ('');
                            setCat('all');
                            setLang('all');
                            setHead('all');
                        }}
                    >
                        <X /> {t('templates.filters.clear')}
                    </Button>
                </Empty>
            ) : (
                <ul
                    className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3"
                    aria-label={t('templates.list.label')}
                >
                    {shown.map((tpl) => {
                        const sh = shapeOf(tpl);
                        const vars =
                            sh.headerVars.length +
                            sh.bodyVars.length +
                            sh.urlButtons.length;
                        return (
                            <li key={tpl.id} className="min-w-0">
                                <Card
                                    className="flex h-full flex-col gap-3 py-4"
                                    data-testid="template"
                                >
                                    <CardContent className="flex flex-1 flex-col gap-3 px-4">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <h2 className="truncate font-mono text-sm font-medium">
                                                    {tpl.name}
                                                </h2>
                                                <div className="mt-1 flex flex-wrap gap-1">
                                                    <Badge
                                                        variant="outline"
                                                        title={tpl.language}
                                                    >
                                                        {templateLanguageName(
                                                            tpl.language,
                                                            locale,
                                                        )}
                                                    </Badge>
                                                    <Badge variant="outline">
                                                        {category(tpl.category)}
                                                    </Badge>
                                                    {isMediaHeader(
                                                        sh.header,
                                                    ) && (
                                                        <Badge variant="secondary">
                                                            <ImageIcon />{' '}
                                                            {t(
                                                                `params.media.${sh.header}`,
                                                            )}
                                                        </Badge>
                                                    )}
                                                    {sh.lto && (
                                                        <Badge variant="secondary">
                                                            {t(
                                                                'templates.builder.kinds.lto',
                                                            )}
                                                        </Badge>
                                                    )}
                                                    {sh.cards.length > 0 && (
                                                        <Badge variant="secondary">
                                                            {t(
                                                                'templates.builder.kinds.carousel',
                                                            )}
                                                        </Badge>
                                                    )}
                                                    {hasQuality(tpl) &&
                                                        tpl.quality_score && (
                                                            <Badge
                                                                variant="outline"
                                                                data-quality={tpl.quality_score.toUpperCase()}
                                                            >
                                                                {t(
                                                                    'templates.list.qualityLabel',
                                                                )}
                                                                :{' '}
                                                                {tpl.quality_score.toUpperCase() in
                                                                QUALITIES
                                                                    ? t(
                                                                          `templates.list.qualities.${tpl.quality_score.toUpperCase() as keyof typeof QUALITIES}`,
                                                                      )
                                                                    : tpl.quality_score.toLowerCase()}
                                                            </Badge>
                                                        )}
                                                    {vars > 0 && (
                                                        <Badge variant="secondary">
                                                            <Braces />{' '}
                                                            {t(
                                                                'campaigns.wizard.variableCount',
                                                                { count: vars },
                                                            )}
                                                        </Badge>
                                                    )}
                                                </div>
                                            </div>
                                            <TemplateStatusBadge
                                                status={tpl.status}
                                            />
                                        </div>
                                        {isRejected(tpl) &&
                                            isRejection(
                                                tpl.rejected_reason,
                                            ) && (
                                                <Alert variant="destructive">
                                                    <AlertCircle />
                                                    <AlertDescription>
                                                        {t(
                                                            'templates.list.rejected',
                                                            {
                                                                reason: rejectionReason(
                                                                    t,
                                                                    tpl.rejected_reason!,
                                                                ),
                                                            },
                                                        )}
                                                    </AlertDescription>
                                                </Alert>
                                            )}
                                        <WhatsAppPreview
                                            components={tpl.components}
                                            category={tpl.category}
                                            mediaSrc={sh.exampleMedia}
                                            className="flex-1"
                                        />
                                        <div className="flex flex-wrap items-center gap-2">
                                            {canCampaign &&
                                                tpl.status.toUpperCase() ===
                                                    'APPROVED' && (
                                                    <Button asChild size="sm">
                                                        <Link
                                                            href={`/campaigns/new?template=${encodeURIComponent(templateKey(tpl))}`}
                                                        >
                                                            <Megaphone />{' '}
                                                            {t(
                                                                'templates.list.useInCampaign',
                                                            )}
                                                        </Link>
                                                    </Button>
                                                )}
                                            {canCopy && isRejected(tpl) && (
                                                <CopyButton template={tpl} />
                                            )}
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setOpen(tpl)}
                                            >
                                                <Info />{' '}
                                                {t('templates.list.details')}
                                            </Button>
                                            {manage && (
                                                <span className="ml-auto">
                                                    <DeleteTemplate
                                                        template={tpl}
                                                    />
                                                </span>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            </li>
                        );
                    })}
                </ul>
            )}
            <TemplateDetails
                template={open}
                onClose={() => setOpen(null)}
                canCopy={canCopy}
                departments={departments}
            />
        </div>
    );
}

const isRejected = (x: Template) => x.status.toUpperCase() === 'REJECTED';

/** A rejected template is never sent, so its quality says nothing. */
const hasQuality = (x: Template) =>
    !isRejected(x) &&
    !!x.quality_score &&
    x.quality_score.toUpperCase() !== 'UNKNOWN';

/** A rejected template cannot be changed: a corrected copy is submitted. */
function CopyButton({ template }: { template: Template }) {
    const t = useT();
    return (
        <Button asChild size="sm">
            <Link href={`/templates/new?copy=${template.id}`}>
                <PencilLine /> {t('templates.list.copy')}
            </Link>
        </Button>
    );
}

function TemplateDetails({
    template,
    onClose,
    canCopy,
    departments,
}: {
    template: Template | null;
    onClose: () => void;
    canCopy: boolean;
    departments: Schemas['DepartmentRef'][];
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const tpl = template;
    const sh = tpl ? shapeOf(tpl) : null;
    const p = tpl ? parseComponents(tpl.components) : null;
    const quality = (q: string) =>
        q in QUALITIES
            ? t(`templates.list.qualities.${q as keyof typeof QUALITIES}`)
            : q.toLowerCase();
    return (
        // Over the page: beside it, two columns of cards have no room.
        <Sheet modal open={!!tpl} onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
                {tpl && sh && p && (
                    <>
                        <SheetHeader>
                            <SheetTitle className="font-mono">
                                {tpl.name}
                            </SheetTitle>
                            <SheetDescription>
                                {tpl.language} ·{' '}
                                {categoryLabel(t, tpl.category)}
                                {tpl.account_name
                                    ? ` · ${tpl.account_name}`
                                    : ''}
                            </SheetDescription>
                        </SheetHeader>
                        <div className="space-y-5 px-4 pb-6">
                            <WhatsAppPreview
                                components={tpl.components}
                                category={tpl.category}
                                mediaSrc={sh.exampleMedia}
                            />
                            <dl className="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1.5 text-sm">
                                <dt className="text-muted-foreground">
                                    {t('templates.list.status')}
                                </dt>
                                <dd>
                                    <TemplateStatusBadge status={tpl.status} />
                                </dd>
                                <dt className="text-muted-foreground">
                                    {t('templates.list.headerType')}
                                </dt>
                                <dd>
                                    {t(
                                        `templates.builder.headerKinds.${sh.header.toUpperCase() as 'NONE'}`,
                                    )}
                                </dd>
                                <dt className="text-muted-foreground">
                                    {t('templates.list.parameterFormat')}
                                </dt>
                                <dd>
                                    {sh.named
                                        ? t('templates.list.named')
                                        : t('templates.list.positional')}
                                </dd>
                                {hasQuality(tpl) && tpl.quality_score && (
                                    <>
                                        <dt className="text-muted-foreground">
                                            {t('templates.list.qualityLabel')}
                                        </dt>
                                        <dd>
                                            {quality(
                                                tpl.quality_score.toUpperCase(),
                                            )}
                                        </dd>
                                    </>
                                )}
                                <dt className="text-muted-foreground">
                                    {t('templates.list.syncedLabel')}
                                </dt>
                                <dd>{formatDateTime(tpl.synced_at)}</dd>
                            </dl>
                            {(sh.headerVars.length > 0 ||
                                sh.bodyVars.length > 0 ||
                                sh.urlButtons.length > 0) && (
                                <section className="space-y-2">
                                    <h3 className="text-sm font-medium">
                                        {t('templates.list.variables')}
                                    </h3>
                                    <ul className="space-y-1 text-sm">
                                        {[
                                            ...sh.headerVars.map((v) => [
                                                `header:${v}`,
                                                t('params.header', { name: v }),
                                            ]),
                                            ...sh.bodyVars.map((v) => [
                                                `body:${v}`,
                                                t('params.body', { name: v }),
                                            ]),
                                            ...sh.urlButtons.map((i) => [
                                                `button:${i}`,
                                                t('params.button', {
                                                    n: i + 1,
                                                }),
                                            ]),
                                        ].map(([k, label]) => (
                                            <li
                                                key={k}
                                                className="flex justify-between gap-3 rounded-md bg-muted/40 px-2 py-1"
                                            >
                                                <span>{label}</span>
                                                <span className="truncate text-muted-foreground">
                                                    {sh.examples[k!] ?? '—'}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            )}
                            {isRejected(tpl) &&
                                isRejection(tpl.rejected_reason) && (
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
                            {canCopy && isRejected(tpl) && (
                                <CopyButton template={tpl} />
                            )}
                        </div>
                        {departments.length > 0 && (
                            <div className="px-4 pb-4">
                                <TemplateDepartments
                                    key={tpl.id}
                                    template={tpl}
                                    departments={departments}
                                />
                            </div>
                        )}
                    </>
                )}
            </SheetContent>
        </Sheet>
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

function DeleteTemplate({ template }: { template: Template }) {
    const t = useT();
    const names = { name: template.name, language: template.language };
    const { guard } = useReauth();
    const [open, setOpen] = useState(false);
    const [pending, startTransition] = useTransition();
    return (
        <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger asChild>
                <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('templates.delete.label', names)}
                >
                    <Trash2 />
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {t('templates.delete.title', names)}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {t('templates.delete.description')}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>
                        {t('common.cancel')}
                    </AlertDialogCancel>
                    <AlertDialogAction
                        variant="destructive"
                        disabled={pending}
                        onClick={(e) => {
                            e.preventDefault();
                            startTransition(async () => {
                                if (
                                    notify(
                                        await guard(() =>
                                            deleteTemplateAction(template.id),
                                        ),
                                    )
                                ) {
                                    setOpen(false);
                                }
                            });
                        }}
                    >
                        {pending && <Spinner />} {t('common.delete')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

// ── Create ────────────────────────────────────────────────────────────────

const CATEGORIES = { MARKETING: 1, UTILITY: 1, AUTHENTICATION: 1 } as const;
type Category = keyof typeof CATEGORIES;

const QUALITIES = {
    HIGH: 1,
    MEDIUM: 1,
    LOW: 1,
    GREEN: 1,
    YELLOW: 1,
    RED: 1,
} as const;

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
