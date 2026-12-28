'use client';

import {
    Fragment,
    useEffect,
    useId,
    useMemo,
    useState,
    useTransition,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, GitCompareArrows, Plus, Search, X } from 'lucide-react';
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import {
    useDisplayPrefs,
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    ChartContainer,
    ChartLegend,
    ChartLegendContent,
    ChartTooltip,
    ChartTooltipContent,
    type ChartConfig,
} from '@/components/ui/chart';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { useNumbers, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    audienceName,
    chanceNote,
    chanceText,
    COMPARE_MAX,
    compareNotes,
    comparePath,
    compareRequest,
    differenceValue,
    duration,
    figureRows,
    messagesOf,
    rateOf,
    replyCurve,
    WINDOWS,
    type CompareColumn,
    type CompareFormat,
    type Comparison,
    type Selection,
    type Window,
} from '@/lib/compare';
import { formatTime } from '@/lib/format';
import { shapeOf, valuesFromParams } from '@/lib/templates';
import { zonedToUtc } from '@/lib/timezone';
import type { Template } from '@/lib/types';
import { cn } from '@/lib/utils';
import { PageHeading } from '../../panel-header';
import { TagChip } from '../../contacts/tag-chip';
import { Panel } from '../[id]/analysis-parts';
import { findCampaignsAction, type CampaignLabel } from '../compare-actions';
import { LabelPicker } from '../labels';
import { ExportMenu } from './export-menu';

/** One colour per column, the same as in the PDF; lines differ in their dashes
 * too. */
const SERIES = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--warning)',
    'var(--chart-3)',
    'oklch(0.62 0.24 305)',
    'var(--chart-5)',
    'oklch(0.62 0.22 350)',
    'var(--muted-foreground)',
];
const seriesColor = (i: number) => SERIES[i % SERIES.length]!;

const DASHES = [
    undefined,
    '7 3',
    '2 3',
    '10 3 2 3',
    '14 4',
    '4 4',
    '8 3 2 3 2 3',
    '1 3',
];

/** The rate behind a row of the key figures, where chance was weighed. */
const RATE_OF: Record<string, string> = {
    delivered: 'delivery',
    read: 'read',
    replied: 'reply',
    positive: 'positive',
    opted_out: 'opt_out',
};

function useCompareFormat(): CompareFormat {
    const t = useT();
    const { number, percent, amount } = useNumbers();
    const formatDate = useFormatDate();
    const prefs = useDisplayPrefs();
    return useMemo(() => {
        const x = (key: string, vars?: Record<string, string | number>) =>
            t(`compare.x.${key}` as MessageKey, vars);
        return {
            x,
            has: (key) => x(key) !== `compare.x.${key}`,
            number,
            percent: (v) => (v == null ? '—' : percent(v)),
            amount: (v, currency) => (v == null ? '—' : amount(v, currency)),
            date: (day) => formatDate(`${day}T12:00:00Z`),
            // The API already gives the member's own clock.
            time: (hhmm) =>
                formatTime(`2026-01-01T${hhmm}:00Z`, {
                    ...prefs,
                    timeZone: 'UTC',
                }),
        };
    }, [t, number, percent, amount, formatDate, prefs]);
}

type Found = { id: string; name: string; started_at?: string | null };

export function CompareView({
    selection,
    labels,
    names,
    result,
    problem,
    timezone,
}: {
    selection: Selection;
    labels: CampaignLabel[];
    names: Record<string, string>;
    result: Comparison | null;
    problem: string;
    timezone: string;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    // What was just chosen shows at once; the address follows, and it wins
    // when it changes on its own (the back button).
    const [sel, setSel] = useState(selection);
    const [from, setFrom] = useState(selection);
    if (from !== selection) {
        setFrom(selection);
        setSel(selection);
    }
    const [known, setKnown] = useState(names);
    const nameOf = (id: string) => names[id] ?? known[id] ?? '…';
    const change = (next: Selection) => {
        setSel(next);
        start(() => router.replace(comparePath(next), { scroll: false }));
    };
    const chosen =
        sel.kind === 'labels'
            ? sel.ids.flatMap((id) => labels.find((l) => l.id === id) ?? [])
            : sel.ids.map((id) => ({ id, name: nameOf(id), color: '' }));
    const remove = (id: string) =>
        change({ ...sel, ids: sel.ids.filter((x) => x !== id) });
    return (
        <>
            <PageHeading
                title={t('compare.x.compare_title')}
                description={t('compare.description')}
                actions={
                    result && result.campaigns.length > 0 ? (
                        <ExportMenu
                            label={t('compare.export')}
                            timezone={timezone}
                            disabled={pending}
                            request={compareRequest(selection, (at) =>
                                zonedToUtc(at, timezone),
                            )}
                        />
                    ) : undefined
                }
            />
            <section
                aria-label={t('compare.kind')}
                className="space-y-4 rounded-xl border bg-card p-4"
            >
                <div className="flex flex-wrap items-center gap-3">
                    <Segmented
                        aria-label={t('compare.kind')}
                        value={sel.kind}
                        onValueChange={(kind) =>
                            change({
                                kind,
                                ids: [],
                                within: [],
                                from: '',
                                to: '',
                                window: sel.window,
                            })
                        }
                        options={[
                            { value: 'labels', label: t('compare.byLabels') },
                            {
                                value: 'campaigns',
                                label: t('compare.byCampaigns'),
                            },
                        ]}
                    />
                    <Segmented
                        aria-label={t('compare.x.window')}
                        value={String(sel.window)}
                        onValueChange={(w) =>
                            change({ ...sel, window: Number(w) as Window })
                        }
                        options={WINDOWS.map((w) => ({
                            value: String(w),
                            label: t(`compare.s${w}`),
                            testId: `window-${w}`,
                        }))}
                    />
                    {pending && <Spinner />}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {chosen.map((c, i) => (
                        <span
                            key={c.id}
                            className="inline-flex max-w-72 items-center gap-1.5 rounded-lg border py-1 pr-1 pl-2.5 text-sm"
                            data-testid="compare-chosen"
                        >
                            <Swatch i={i} />
                            <span className="truncate">{c.name}</span>
                            <button
                                type="button"
                                className="rounded-md p-0.5 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                                aria-label={t('departments.removeNamed', {
                                    name: c.name,
                                })}
                                onClick={() => remove(c.id)}
                            >
                                <X className="size-3.5" />
                            </button>
                        </span>
                    ))}
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button
                                size="sm"
                                variant="outline"
                                data-testid="compare-add"
                            >
                                <Plus />{' '}
                                {t(
                                    sel.kind === 'labels'
                                        ? 'compare.chooseLabels'
                                        : 'compare.chooseCampaigns',
                                )}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-88">
                            {sel.kind === 'labels' ? (
                                <LabelPicker
                                    autoFocus
                                    labels={labels}
                                    value={sel.ids}
                                    max={COMPARE_MAX}
                                    canCreate={false}
                                    onChange={(ids) => change({ ...sel, ids })}
                                />
                            ) : (
                                <CampaignPicker
                                    value={sel.ids}
                                    onChange={(ids, found) => {
                                        if (found)
                                            setKnown((k) => ({
                                                ...k,
                                                [found.id]: found.name,
                                            }));
                                        change({ ...sel, ids });
                                    }}
                                />
                            )}
                            <p className="mt-2 text-xs text-muted-foreground">
                                {t('compare.chosen', { count: sel.ids.length })}
                            </p>
                        </PopoverContent>
                    </Popover>
                </div>
                {sel.kind === 'labels' && (
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="cmp-from">
                                {t('compare.from')}
                            </Label>
                            <DatePicker
                                id="cmp-from"
                                className="w-44"
                                value={sel.from}
                                max={sel.to || undefined}
                                onValueChange={(v) =>
                                    change({ ...sel, from: v })
                                }
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="cmp-to">{t('compare.to')}</Label>
                            <DatePicker
                                id="cmp-to"
                                className="w-44"
                                value={sel.to}
                                min={sel.from || undefined}
                                onValueChange={(v) => change({ ...sel, to: v })}
                            />
                        </div>
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    data-testid="compare-within"
                                >
                                    {t('compare.chooseWithin')}
                                    {sel.within.length > 0 && (
                                        <Badge variant="secondary">
                                            {sel.within.length}
                                        </Badge>
                                    )}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent align="start">
                                <LabelPicker
                                    autoFocus
                                    labels={labels.filter(
                                        (l) => !sel.ids.includes(l.id),
                                    )}
                                    value={sel.within}
                                    max={COMPARE_MAX}
                                    canCreate={false}
                                    onChange={(within) =>
                                        change({ ...sel, within })
                                    }
                                />
                            </PopoverContent>
                        </Popover>
                        {labels
                            .filter((l) => sel.within.includes(l.id))
                            .map((l) => (
                                <TagChip
                                    key={l.id}
                                    name={l.name}
                                    color={l.color}
                                />
                            ))}
                    </div>
                )}
                <p className="text-xs text-muted-foreground">
                    {t(sel.window ? 'compare.windowHint' : 'compare.x.w0')}
                </p>
            </section>

            {problem ? (
                <Alert variant="destructive">
                    <AlertDescription>{problem}</AlertDescription>
                </Alert>
            ) : result && result.campaigns.length > 0 ? (
                <div
                    className={cn(
                        'space-y-4 transition-opacity',
                        pending && 'opacity-60',
                    )}
                    aria-busy={pending}
                >
                    <Results c={result} />
                </div>
            ) : (
                <Empty className="rounded-xl border border-dashed py-12">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <GitCompareArrows />
                        </EmptyMedia>
                        <EmptyTitle>
                            {result
                                ? t('compare.emptyResult')
                                : sel.ids.length === 1
                                  ? t('compare.oneMore')
                                  : t('compare.startTitle')}
                        </EmptyTitle>
                        {!result && (
                            <EmptyDescription>
                                {t('compare.startText')}
                            </EmptyDescription>
                        )}
                    </EmptyHeader>
                </Empty>
            )}
        </>
    );
}

function Swatch({ i, className }: { i: number; className?: string }) {
    return (
        <span
            aria-hidden
            style={{ backgroundColor: seriesColor(i) }}
            className={cn('size-2.5 shrink-0 rounded-full', className)}
        />
    );
}

function CampaignPicker({
    value,
    onChange,
}: {
    value: string[];
    onChange: (ids: string[], added?: Found) => void;
}) {
    const t = useT();
    const formatDate = useFormatDate();
    const [text, setText] = useState('');
    const [found, setFound] = useState<Found[] | null>(null);
    useEffect(() => {
        let stale = false;
        const id = setTimeout(
            async () => {
                const r = await findCampaignsAction(text);
                if (!stale && notify(r)) setFound(r.data);
            },
            text ? 250 : 0,
        );
        return () => {
            stale = true;
            clearTimeout(id);
        };
    }, [text]);
    const full = value.length >= COMPARE_MAX;
    return (
        <div className="space-y-2">
            <div className="relative">
                <Search
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                    autoFocus
                    className="pl-8"
                    value={text}
                    maxLength={100}
                    placeholder={t('compare.searchCampaigns')}
                    aria-label={t('compare.searchCampaigns')}
                    onChange={(e) => setText(e.target.value)}
                />
            </div>
            {found === null ? (
                <Spinner />
            ) : found.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('compare.noCampaigns')}
                </p>
            ) : (
                <div className="max-h-64 overflow-y-auto">
                    {found.map((c) => {
                        const on = value.includes(c.id);
                        return (
                            <label
                                key={c.id}
                                className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 text-sm hover:bg-muted"
                            >
                                <Checkbox
                                    checked={on}
                                    disabled={full && !on}
                                    onCheckedChange={() =>
                                        on
                                            ? onChange(
                                                  value.filter(
                                                      (x) => x !== c.id,
                                                  ),
                                              )
                                            : onChange([...value, c.id], c)
                                    }
                                />
                                <span className="min-w-0 flex-1 truncate">
                                    {c.name}
                                </span>
                                <span className="shrink-0 text-xs text-muted-foreground">
                                    {formatDate(c.started_at)}
                                </span>
                            </label>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function Results({ c }: { c: Comparison }) {
    const f = useCompareFormat();
    const { x } = f;
    const notes = compareNotes(c, f);
    return (
        <>
            <Columns c={c} f={f} />
            <Chances c={c} f={f} />
            <FiguresTable c={c} f={f} />
            <Curve c={c} f={f} />
            <Differences c={c} f={f} />
            <Failures c={c} f={f} />
            <Messages c={c} f={f} />
            <Panel title={x('notes')}>
                <ul
                    className="list-disc space-y-1 pl-5 text-sm text-muted-foreground"
                    data-testid="compare-notes"
                >
                    {notes.map((n) => (
                        <li key={n}>{n}</li>
                    ))}
                </ul>
            </Panel>
        </>
    );
}

/** What stands behind each side; a label's campaigns open below. */
function Columns({ c, f }: { c: Comparison; f: CompareFormat }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const [open, setOpen] = useState('');
    const id = useId();
    const shown = c.columns.find((k) => k.id === open);
    return (
        <section className="space-y-3" aria-label={f.x('selection')}>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {c.columns.map((k, i) => {
                    const one =
                        c.kind === 'campaigns'
                            ? c.campaigns.find((y) => y.id === k.id)
                            : undefined;
                    const reply = rateOf(k.figures, 'reply');
                    return (
                        <li
                            key={k.id}
                            className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4"
                            data-testid="compare-column"
                        >
                            <div className="min-w-0">
                                {k.group && (
                                    <p className="text-xs text-muted-foreground">
                                        {k.group}
                                    </p>
                                )}
                                <h2 className="line-clamp-2 font-semibold break-words">
                                    <Swatch
                                        i={i}
                                        className="mr-2 inline-block align-baseline"
                                    />
                                    {one ? (
                                        <Link
                                            href={`/campaigns/${k.id}`}
                                            className="hover:underline"
                                        >
                                            {k.name}
                                        </Link>
                                    ) : (
                                        k.name
                                    )}
                                </h2>
                            </div>
                            <p className="text-2xl font-semibold tabular-nums">
                                {f.percent(reply.value)}{' '}
                                <span className="text-xs font-normal text-muted-foreground">
                                    {f.x('rate_reply')} (
                                    {t('compare.of', {
                                        count: f.number(reply.count),
                                        total: f.number(reply.of),
                                    })}
                                    )
                                </span>
                            </p>
                            {one ? (
                                <CampaignFacts k={one} f={f} />
                            ) : (
                                <>
                                    <p className="text-sm text-muted-foreground">
                                        {t('compare.behind', {
                                            campaigns: f.number(
                                                k.campaign_ids.length,
                                            ),
                                            people: f.number(
                                                k.figures.audience,
                                            ),
                                        })}
                                        {k.waiting_ids.length > 0 && (
                                            <span className="block">
                                                {t('compare.waitingShort', {
                                                    count: f.number(
                                                        k.waiting_ids.length,
                                                    ),
                                                })}
                                            </span>
                                        )}
                                    </p>
                                    {k.campaign_ids.length +
                                        k.waiting_ids.length >
                                        0 && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="mt-auto -ml-2 self-start"
                                            aria-expanded={open === k.id}
                                            aria-controls={id}
                                            onClick={() =>
                                                setOpen(
                                                    open === k.id ? '' : k.id,
                                                )
                                            }
                                        >
                                            <ChevronDown
                                                className={cn(
                                                    'transition-transform',
                                                    open === k.id &&
                                                        'rotate-180',
                                                )}
                                            />
                                            {t(
                                                open === k.id
                                                    ? 'compare.hideCampaigns'
                                                    : 'compare.showCampaigns',
                                            )}
                                        </Button>
                                    )}
                                </>
                            )}
                        </li>
                    );
                })}
            </ul>
            <div id={id}>
                {shown && (
                    <Panel title={`${shown.name}: ${f.x('campaigns')}`}>
                        <Table data-testid="behind-table">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{f.x('campaign')}</TableHead>
                                    <TableHead>{f.x('started')}</TableHead>
                                    <TableHead>{f.x('template')}</TableHead>
                                    <TableHead>{f.x('target')}</TableHead>
                                    {(
                                        [
                                            'audience',
                                            'rate_delivery',
                                            'rate_read',
                                            'rate_reply',
                                        ] as const
                                    ).map((h) => (
                                        <TableHead
                                            key={h}
                                            className="text-right"
                                        >
                                            {f.x(h)}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {[
                                    ...shown.campaign_ids,
                                    ...shown.waiting_ids,
                                ].map((cid) => {
                                    const k = c.campaigns.find(
                                        (y) => y.id === cid,
                                    );
                                    if (!k) return null;
                                    return (
                                        <TableRow key={cid}>
                                            <TableCell className="min-w-40">
                                                <Link
                                                    href={`/campaigns/${cid}`}
                                                    className="font-medium hover:underline"
                                                >
                                                    {k.name}
                                                </Link>
                                                {!k.window_reached && (
                                                    <Badge
                                                        variant="outline"
                                                        className="ml-2"
                                                    >
                                                        {t(
                                                            'compare.notCounted',
                                                        )}
                                                    </Badge>
                                                )}
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap">
                                                {formatDateTime(k.started_at)}
                                            </TableCell>
                                            <TableCell className="font-mono text-xs">
                                                {k.template.name}
                                            </TableCell>
                                            <TableCell>
                                                {audienceName(
                                                    k.audience.kind,
                                                    k.audience.name,
                                                    f,
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                {f.number(k.figures.audience)}
                                            </TableCell>
                                            {(
                                                [
                                                    'delivery',
                                                    'read',
                                                    'reply',
                                                ] as const
                                            ).map((r) => {
                                                const v = rateOf(k.figures, r);
                                                return (
                                                    <TableCell
                                                        key={r}
                                                        className="text-right tabular-nums"
                                                    >
                                                        {f.percent(v.value)}
                                                        <span className="block text-xs text-muted-foreground">
                                                            {f.number(v.count)}{' '}
                                                            / {f.number(v.of)}
                                                        </span>
                                                    </TableCell>
                                                );
                                            })}
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </Panel>
                )}
            </div>
        </section>
    );
}

function CampaignFacts({
    k,
    f,
}: {
    k: Comparison['campaigns'][number];
    f: CompareFormat;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const facts = [
        ['started', formatDateTime(k.started_at)],
        ['diff_duration', duration(f.x, f.number, k.duration_seconds / 60)],
        ['target', audienceName(k.audience.kind, k.audience.name, f)],
        ['phone_number', k.phone_number || '—'],
    ] as const;
    return (
        <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                {facts.map(([key, v]) => (
                    <Fragment key={key}>
                        <dt className="text-muted-foreground">{f.x(key)}</dt>
                        <dd className="min-w-0 break-words">{v}</dd>
                    </Fragment>
                ))}
            </dl>
            <span className="flex flex-wrap gap-1">
                {!k.window_reached && (
                    <Badge variant="outline">{t('compare.notCounted')}</Badge>
                )}
                {k.labels.map((l) => (
                    <TagChip key={l.id} name={l.name} color={l.color} />
                ))}
            </span>
        </>
    );
}

function Chances({ c, f }: { c: Comparison; f: CompareFormat }) {
    if (c.chances.length === 0) return null;
    const lines = c.chances
        .map((v) => ({ v, text: chanceText(c, v.metric, f.x) }))
        .filter((l) => l.text);
    return (
        <Panel title={f.x('chance_title')} hint={chanceNote(c, f.x)}>
            {lines.length > 0 && (
                <dl
                    className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]"
                    data-testid="chance-lines"
                >
                    {lines.map(({ v, text }) => {
                        const i = c.columns.findIndex((k) => k.id === v.leader);
                        return (
                            <Fragment key={v.metric}>
                                <dt className="font-medium">
                                    {f.x(`rate_${v.metric}`)}
                                </dt>
                                <dd
                                    className={cn(
                                        'flex items-baseline gap-2',
                                        v.verdict !== 'likely' &&
                                            'text-muted-foreground',
                                    )}
                                >
                                    {i >= 0 && <Swatch i={i} />}
                                    <span>{text}</span>
                                </dd>
                            </Fragment>
                        );
                    })}
                </dl>
            )}
        </Panel>
    );
}

function ColumnHeads({ columns }: { columns: CompareColumn[] }) {
    return columns.map((k, i) => (
        <TableHead key={k.id} scope="col" className="min-w-36 align-bottom">
            <span className="flex items-center gap-1.5 whitespace-normal">
                <Swatch i={i} />
                <span className="line-clamp-2">{k.name}</span>
            </span>
        </TableHead>
    ));
}

const STICKY =
    'sticky left-0 z-10 min-w-36 bg-card text-left font-medium whitespace-normal';

function FiguresTable({ c, f }: { c: Comparison; f: CompareFormat }) {
    const rows = figureRows(
        c.columns.map((k) => k.figures),
        f,
    );
    return (
        <Panel
            title={f.x('key_figures')}
            hint={`${f.x('window')}: ${f.x(`w${c.window_hours}`)}. ${f.x('bars_hint')}`}
        >
            <Table data-testid="compare-figures">
                <TableHeader>
                    <TableRow>
                        <TableHead className={STICKY} />
                        <ColumnHeads columns={c.columns} />
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((r) => {
                        const metric = RATE_OF[r.id];
                        const v = c.chances.find((y) => y.metric === metric);
                        return (
                            <TableRow key={r.id} data-row={r.id}>
                                <th scope="row" className={cn(STICKY, 'p-2')}>
                                    {r.label}
                                </th>
                                {r.cells.map((cell, i) => (
                                    <TableCell
                                        key={c.columns[i]!.id}
                                        className="tabular-nums"
                                    >
                                        <span
                                            className={cn(
                                                'font-medium',
                                                v?.verdict === 'likely' &&
                                                    v.leader ===
                                                        c.columns[i]!.id &&
                                                    'font-bold underline decoration-2 underline-offset-4',
                                            )}
                                        >
                                            {cell.main}
                                        </span>
                                        {cell.sub && (
                                            <span className="ml-1.5 text-xs text-muted-foreground">
                                                {cell.sub}
                                            </span>
                                        )}
                                        {r.shares && (
                                            <span
                                                aria-hidden
                                                className="mt-1 block h-1.5 max-w-40 overflow-hidden rounded-full bg-muted"
                                            >
                                                <span
                                                    className="block h-full rounded-full"
                                                    style={{
                                                        width: `${(r.shares[i] ?? 0) * 100}%`,
                                                        backgroundColor:
                                                            seriesColor(i),
                                                    }}
                                                />
                                            </span>
                                        )}
                                    </TableCell>
                                ))}
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </Panel>
    );
}

function TooltipLine({
    i,
    columns,
    value,
}: {
    i: number;
    columns: CompareColumn[];
    value: string;
}) {
    return (
        <span className="flex w-full items-center gap-2">
            <Swatch i={i} />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {columns[i]?.name}
            </span>
            <span className="font-medium tabular-nums">{value}</span>
        </span>
    );
}

function Curve({ c, f }: { c: Comparison; f: CompareFormat }) {
    const t = useT();
    const points = useMemo(() => replyCurve(c.columns), [c.columns]);
    const config: ChartConfig = Object.fromEntries(
        c.columns.map((k, i) => [
            `s${i}`,
            { label: k.name, color: seriesColor(i) },
        ]),
    );
    const data = points.map((p) => ({
        hour: p.hour,
        ...Object.fromEntries(c.columns.map((k, i) => [`s${i}`, p[k.id]])),
    }));
    // The table keeps to hours that say something: each of the first day,
    // then one a day.
    const told = points.filter(
        (p, i) =>
            i > 0 &&
            (p.hour <= 24 || p.hour % 24 === 0 || i === points.length - 1),
    );
    const hour = (n: number) => f.x('u_hour', { n: f.number(n) });
    return (
        <Panel title={f.x('reply_curve')} hint={f.x('hour_after')}>
            {points.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('compare.noReplies')}
                </p>
            ) : (
                <>
                    <ChartContainer
                        config={config}
                        className="aspect-auto h-64 w-full"
                        role="img"
                        aria-label={f.x('reply_curve')}
                    >
                        <LineChart
                            data={data}
                            margin={{ left: 0, right: 12 }}
                            accessibilityLayer={false}
                        >
                            <CartesianGrid vertical={false} />
                            <XAxis
                                dataKey="hour"
                                type="number"
                                domain={['dataMin', 'dataMax']}
                                tickFormatter={hour}
                                tickLine={false}
                                axisLine={false}
                                allowDecimals={false}
                                minTickGap={24}
                            />
                            <YAxis
                                tickFormatter={(v: number) => f.percent(v)}
                                tickLine={false}
                                axisLine={false}
                                width={52}
                            />
                            <ChartTooltip
                                content={
                                    <ChartTooltipContent
                                        indicator="dot"
                                        labelFormatter={(_, items) =>
                                            hour(
                                                Number(items[0]?.payload?.hour),
                                            )
                                        }
                                        formatter={(v, _name, item) => (
                                            <TooltipLine
                                                i={Number(
                                                    String(item.dataKey).slice(
                                                        1,
                                                    ),
                                                )}
                                                columns={c.columns}
                                                value={f.percent(Number(v))}
                                            />
                                        )}
                                    />
                                }
                            />
                            {c.columns.map((k, i) => (
                                <Line
                                    key={k.id}
                                    dataKey={`s${i}`}
                                    type="monotone"
                                    stroke={`var(--color-s${i})`}
                                    strokeWidth={2.5}
                                    strokeDasharray={DASHES[i]}
                                    dot={false}
                                />
                            ))}
                            <ChartLegend
                                content={
                                    <ChartLegendContent className="flex-wrap" />
                                }
                            />
                        </LineChart>
                    </ChartContainer>
                    <details className="text-xs">
                        <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">
                            {t('compare.chartTable')}
                        </summary>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className={STICKY}>
                                        {f.x('hour_after')}
                                    </TableHead>
                                    <ColumnHeads columns={c.columns} />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {told.map((p) => (
                                    <TableRow key={p.hour}>
                                        <th
                                            scope="row"
                                            className={cn(STICKY, 'p-2')}
                                        >
                                            {hour(p.hour)}
                                        </th>
                                        {c.columns.map((k) => (
                                            <TableCell
                                                key={k.id}
                                                className="tabular-nums"
                                            >
                                                {f.percent(p[k.id])}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </details>
                </>
            )}
        </Panel>
    );
}

function Differences({ c, f }: { c: Comparison; f: CompareFormat }) {
    if (c.columns.length < 2) return null;
    const label = (kind: string) =>
        f.has(`diff_${kind}`) ? f.x(`diff_${kind}`) : f.x('other');
    return (
        <Panel title={f.x('diff_title')}>
            {c.differences.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {f.x('diff_none')}
                </p>
            ) : (
                <Table data-testid="compare-differences">
                    <TableHeader>
                        <TableRow>
                            <TableHead className={STICKY} />
                            <ColumnHeads columns={c.columns} />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {c.differences.map((d) => (
                            <TableRow key={d.kind}>
                                <th scope="row" className={cn(STICKY, 'p-2')}>
                                    {label(d.kind)}
                                </th>
                                {c.columns.map((k, i) => (
                                    <TableCell
                                        key={k.id}
                                        className="align-top whitespace-normal"
                                    >
                                        {(d.values[i] ?? [])
                                            .map((v) =>
                                                differenceValue(d.kind, v, f),
                                            )
                                            .join(', ') || '—'}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </Panel>
    );
}

function Failures({ c, f }: { c: Comparison; f: CompareFormat }) {
    const t = useT();
    const reasons = new Map<string, { label: string; counts: number[] }>();
    c.columns.forEach((k, i) => {
        for (const r of k.figures.failures) {
            const key = `${r.class}:${r.code}`;
            const known = f.has(`f_${r.class}`);
            const row = reasons.get(key) ?? {
                label: `${known ? f.x(`f_${r.class}`) : f.x('other')}${r.code ? ` (${r.code})` : ''}`,
                counts: c.columns.map(() => 0),
            };
            row.counts[i]! += r.count;
            reasons.set(key, row);
        }
    });
    const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
    const rows = [...reasons].sort(
        ([, a], [, b]) => sum(b.counts) - sum(a.counts),
    );
    return (
        <Panel title={f.x('failures')}>
            {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('compare.noFailures')}
                </p>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className={STICKY}>
                                {f.x('reason')}
                            </TableHead>
                            <ColumnHeads columns={c.columns} />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map(([key, r]) => (
                            <TableRow key={key}>
                                <th scope="row" className={cn(STICKY, 'p-2')}>
                                    {r.label}
                                </th>
                                {r.counts.map((n, i) => (
                                    <TableCell
                                        key={c.columns[i]!.id}
                                        className="tabular-nums"
                                    >
                                        {f.number(n)}
                                        {n > 0 && (
                                            <span className="ml-1.5 text-xs text-muted-foreground">
                                                {f.percent(
                                                    n /
                                                        c.columns[i]!.figures
                                                            .failed,
                                                )}
                                            </span>
                                        )}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </Panel>
    );
}

function Messages({ c, f }: { c: Comparison; f: CompareFormat }) {
    const messages = useMemo(() => messagesOf(c), [c]);
    return (
        <Panel title={f.x('messages')}>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {messages.map(({ template: m, names }, i) => {
                    const shape = shapeOf({
                        name: m.name,
                        language: m.language,
                        category: m.category,
                        components: m.components,
                    } as unknown as Template);
                    const params = valuesFromParams(m.params, shape);
                    const vars = [
                        ...Object.entries(params.header),
                        ...Object.entries(params.body),
                    ].filter(([, v]) => v);
                    const category = `c_${m.category.toLowerCase()}`;
                    return (
                        <article
                            key={i}
                            className="min-w-0 space-y-2"
                            data-testid="compare-message"
                        >
                            <p className="line-clamp-2 text-sm font-medium">
                                {names.join(', ')}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                <span className="font-mono">{m.name}</span> (
                                {m.language})
                                {m.category &&
                                    ` · ${f.has(category) ? f.x(category) : m.category}`}
                                {' · '}
                                {f.x('h_label')}:{' '}
                                {f.has(`h_${m.header}`)
                                    ? f.x(`h_${m.header}`)
                                    : m.header}
                            </p>
                            {m.missing ? (
                                <p className="text-sm text-muted-foreground">
                                    {f.x('template_missing')}
                                </p>
                            ) : (
                                <WhatsAppPreview
                                    components={m.components}
                                    params={params}
                                    category={m.category}
                                    mediaSrc={
                                        params.mediaPreview ??
                                        params.media?.link ??
                                        shape.exampleMedia
                                    }
                                    mediaName={params.media?.filename}
                                    coupon={params.coupon || undefined}
                                />
                            )}
                            {vars.length > 0 && (
                                <p className="text-xs break-words text-muted-foreground">
                                    {f.x('variables')}:{' '}
                                    {vars
                                        .map(([k, v]) => `{{${k}}} = ${v}`)
                                        .join(', ')}
                                </p>
                            )}
                        </article>
                    );
                })}
            </div>
        </Panel>
    );
}
