'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    AlertCircle,
    CalendarDays,
    ChevronDown,
    PencilLine,
    RefreshCw,
    Tag as TagIcon,
} from 'lucide-react';
import {
    useDisplayPrefs,
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RangeCalendar } from '@/components/ui/date-picker';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { rejectionReason } from '@/i18n/meta-terms';
import type { MessageKey, Translate } from '@/i18n/translate';
import { categoryNews } from '@/lib/template-detail';
import { templateLanguageName } from '@/lib/template-languages';
import { isRejection, shapeOf } from '@/lib/templates';
import { zonedToUtc } from '@/lib/timezone';
import type { Schemas, Template } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    loadTemplateRecord,
    loadTemplateStats,
    type TemplateRecord,
} from './actions';
import {
    CampaignButton,
    CopyButton,
    DeleteTemplate,
    type TemplateRights,
} from './template-actions';
import { TemplateButtons } from './template-buttons';
import { TemplateDepartments } from './template-departments';
import {
    TemplateStatusBadge,
    categoryLabel,
    hasQuality,
    isRejected,
    qualityLabel,
    statusLabel,
} from './template-labels';
import { TemplateTags } from './template-tags';

/**
 * Everything about one template: beside the list in one column, and on
 * its own page (wide) with the preview next to the rest.
 */
export function TemplateDetail({
    template: tpl,
    rights,
    tags,
    departments,
    wide = false,
    words,
    onChanged,
    onDeleted,
}: {
    template: Template;
    rights: TemplateRights;
    tags: Schemas['TemplateTag'][];
    /** Departments mode: the departments a template can be opened to. */
    departments: Schemas['DepartmentRef'][];
    wide?: boolean;
    /** Folded words of the list's search, highlighted here too. */
    words?: string[];
    onChanged: () => void;
    onDeleted: () => void;
}) {
    const t = useT();
    const { record, failed, retry } = useRecord(tpl);
    const preview = (
        <WhatsAppPreview
            components={tpl.components}
            category={tpl.category}
            mediaSrc={shapeOf(tpl).exampleMedia}
            words={words}
        />
    );
    const main = (
        <>
            <StatusBlock tpl={tpl} />
            <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                    {rights.canCampaign && <CampaignButton template={tpl} />}
                    {rights.create && (
                        <Button asChild size="sm" variant="outline">
                            <Link
                                href={`/templates/${tpl.id}/edit`}
                                data-testid="template-edit"
                            >
                                <PencilLine /> {t('templates.edit.action')}
                            </Link>
                        </Button>
                    )}
                    {rights.canCopy && <CopyButton template={tpl} />}
                </div>
                {rights.manage && (
                    <DeleteTemplate template={tpl} onDeleted={onDeleted} />
                )}
            </div>
            {!wide && preview}
            <Facts tpl={tpl} />
            <Section title={t('templates.tags.label')}>
                <TemplateTags
                    template={tpl}
                    tags={tags}
                    manage={rights.manage}
                    onChanged={onChanged}
                />
            </Section>
            <TemplateButtons
                key={tpl.id}
                template={tpl}
                manage={rights.manage}
                title={t('templates.buttonAutomations.title')}
            />
            <Figures id={tpl.id} />
            <Variables tpl={tpl} />
            {failed ? (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        <p>{failed}</p>
                        <Button size="sm" variant="outline" onClick={retry}>
                            <RefreshCw /> {t('common.retry')}
                        </Button>
                    </AlertDescription>
                </Alert>
            ) : (
                <>
                    <Section title={t('templates.detail.usage')}>
                        {record ? (
                            <Usage usage={record.usage} />
                        ) : (
                            <Skeleton className="h-16 w-full" />
                        )}
                    </Section>
                    <Section title={t('templates.detail.history')}>
                        {record ? (
                            <Timeline entries={record.timeline} />
                        ) : (
                            <Skeleton className="h-24 w-full" />
                        )}
                    </Section>
                </>
            )}
            {departments.length > 0 && (
                <TemplateDepartments
                    key={(tpl.departments ?? []).map((d) => d.id).join()}
                    template={tpl}
                    departments={departments}
                />
            )}
        </>
    );
    if (!wide) return <div className="space-y-5">{main}</div>;
    return (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="order-2 min-w-0 space-y-6 lg:order-1">{main}</div>
            <aside className="order-1 lg:sticky lg:top-4 lg:order-2 lg:self-start">
                <h2 className="mb-2 text-sm font-medium">
                    {t('templates.preview.title')}
                </h2>
                {preview}
            </aside>
        </div>
    );
}

/** Loads where the template is used and its history, again after changes. */
function useRecord(tpl: Template) {
    const [record, setRecord] = useState<TemplateRecord | null>(null);
    const [failed, setFailed] = useState('');
    const [again, setAgain] = useState(0);
    const id = tpl.id;
    const version = [
        tpl.status,
        tpl.status_at,
        tpl.quality_at,
        tpl.category,
        tpl.announced_category,
        tpl.submitted_at,
    ].join();
    useEffect(() => {
        let gone = false;
        void loadTemplateRecord(id).then((r) => {
            if (gone) return;
            if (r.ok) {
                setRecord(r.data);
                setFailed('');
            } else setFailed(r.message);
        });
        return () => {
            gone = true;
        };
    }, [id, version, again]);
    const retry = useCallback(() => setAgain((n) => n + 1), []);
    return { record, failed, retry };
}

function Section({
    title,
    hint,
    children,
    action,
    testId,
}: {
    title: string;
    hint?: string;
    children: ReactNode;
    action?: ReactNode;
    testId?: string;
}) {
    return (
        <section className="space-y-2" data-testid={testId}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium">{title}</h3>
                {action}
            </div>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            {children}
        </section>
    );
}

const codeText = (code: string) => code.toLowerCase().replaceAll('_', ' ');

/** The status, and in plain words what follows from it. */
function StatusBlock({ tpl }: { tpl: Template }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const s = tpl.status.toUpperCase();
    const hint = ['APPROVED', 'PENDING', 'REJECTED', 'PAUSED', 'DISABLED'];
    const pause = ['FIRST_PAUSE', 'SECOND_PAUSE', 'RATE_LIMITING_PAUSE'];
    const news = categoryNews(tpl);
    const reason =
        isRejected(tpl) && isRejection(tpl.rejected_reason)
            ? t('templates.list.rejected', {
                  reason: rejectionReason(t, tpl.rejected_reason),
              })
            : '';
    // Meta's own words come in its language: they add to ours.
    const said = isRejected(tpl) ? tpl.rejection_detail : tpl.status_detail;
    const lines = [
        reason,
        s !== 'REJECTED' && s !== 'PENDING' && tpl.status_title
            ? pause.includes(tpl.status_title)
                ? t(`templates.detail.pauses.${tpl.status_title}` as MessageKey)
                : codeText(tpl.status_title)
            : '',
        tpl.disable_at && s !== 'DISABLED'
            ? t('templates.detail.disableAt', {
                  time: formatDateTime(tpl.disable_at),
              })
            : '',
        said ? t('templates.detail.metaSays', { text: said }) : '',
        isRejected(tpl) && tpl.rejection_recommendation
            ? t('templates.detail.recommends', {
                  text: tpl.rejection_recommendation,
              })
            : '',
    ].filter(Boolean);
    const quality = tpl.quality_score?.toUpperCase() ?? '';
    return (
        <div className="space-y-3">
            <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                    <TemplateStatusBadge status={tpl.status} />
                    {tpl.status_at && (
                        <span className="text-xs text-muted-foreground">
                            {t('templates.detail.since', {
                                time: formatDateTime(tpl.status_at),
                            })}
                        </span>
                    )}
                </div>
                {hint.includes(s) && (
                    <p className="text-sm text-muted-foreground">
                        {t(`templates.detail.statusHints.${s}` as MessageKey)}
                    </p>
                )}
            </div>
            {lines.length > 0 && (
                <Alert
                    variant={
                        s === 'REJECTED' || s === 'DISABLED'
                            ? 'destructive'
                            : 'default'
                    }
                    data-testid="template-status-detail"
                >
                    <AlertCircle />
                    <AlertDescription className="space-y-1 wrap-anywhere [&_p:not(:last-child)]:mb-0">
                        {lines.map((x) => (
                            <p key={x}>{x}</p>
                        ))}
                    </AlertDescription>
                </Alert>
            )}
            {news && (
                <Alert data-testid="template-category-news">
                    <TagIcon />
                    <AlertDescription className="space-y-1 [&_p:not(:last-child)]:mb-0">
                        <p className="font-medium text-foreground">
                            {t(
                                news.kind === 'changed'
                                    ? 'templates.detail.categoryChanged'
                                    : news.at
                                      ? 'templates.detail.categoryAnnounced'
                                      : 'templates.detail.categoryAnnouncedSoon',
                                {
                                    from: categoryLabel(t, news.from),
                                    to: categoryLabel(t, news.to),
                                    time: formatDateTime(news.at),
                                },
                            )}
                        </p>
                        {news.dearer && (
                            <p>{t('templates.detail.marketingPrice')}</p>
                        )}
                    </AlertDescription>
                </Alert>
            )}
            {hasQuality(tpl) && (
                <div className="space-y-1 text-sm" data-testid="quality">
                    <p>
                        <span className="text-muted-foreground">
                            {t('templates.list.qualityLabel')}:
                        </span>{' '}
                        <span className="font-medium">
                            {qualityLabel(t, quality)}
                        </span>
                        {tpl.quality_at && (
                            <span className="ml-2 text-xs text-muted-foreground">
                                {t('templates.detail.since', {
                                    time: formatDateTime(tpl.quality_at),
                                })}
                            </span>
                        )}
                    </p>
                    {['GREEN', 'YELLOW', 'RED'].includes(quality) && (
                        <p className="text-muted-foreground">
                            {t(
                                `templates.detail.qualityHints.${quality}` as MessageKey,
                            )}
                        </p>
                    )}
                    {(tpl.quality_reasons ?? []).length > 0 && (
                        <p className="text-muted-foreground">
                            {t('templates.detail.qualityReasons', {
                                reasons: tpl
                                    .quality_reasons!.map(codeText)
                                    .join(', '),
                            })}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}

function Facts({ tpl }: { tpl: Template }) {
    const t = useT();
    const locale = useLocale();
    const formatDateTime = useFormatDateTime();
    const sh = shapeOf(tpl);
    const rows: [string, ReactNode][] = [
        [
            t('templates.list.language'),
            `${templateLanguageName(tpl.language, locale)} (${tpl.language})`,
        ],
        [
            t('templates.list.category'),
            categoryLabel(t, tpl.category) +
                (tpl.sub_category ? ` · ${codeText(tpl.sub_category)}` : ''),
        ],
        [
            t('templates.list.headerType'),
            t(
                `templates.builder.headerKinds.${sh.header.toUpperCase() as 'NONE'}`,
            ),
        ],
        [
            t('templates.list.parameterFormat'),
            sh.named
                ? t('templates.list.named')
                : t('templates.list.positional'),
        ],
    ];
    if (tpl.account_name)
        rows.unshift([t('templates.detail.account'), tpl.account_name]);
    if (tpl.submitted_by)
        rows.push([t('templates.detail.submittedBy'), tpl.submitted_by.name]);
    if (tpl.submitted_at)
        rows.push([
            t('templates.detail.submittedAt'),
            formatDateTime(tpl.submitted_at),
        ]);
    if (tpl.meta_updated_at)
        rows.push([
            t('templates.detail.metaUpdated'),
            formatDateTime(tpl.meta_updated_at),
        ]);
    if (tpl.synced_at)
        rows.push([
            t('templates.list.syncedLabel'),
            formatDateTime(tpl.synced_at),
        ]);
    return (
        <dl className="grid grid-cols-[minmax(7rem,auto)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
            {rows.map(([k, v]) => (
                <div key={k} className="contents">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="wrap-anywhere">{v}</dd>
                </div>
            ))}
        </dl>
    );
}

function Variables({ tpl }: { tpl: Template }) {
    const t = useT();
    const sh = shapeOf(tpl);
    const rows = [
        ...sh.headerVars.map((v) => [
            `header:${v}`,
            t('params.header', { name: v }),
        ]),
        ...sh.bodyVars.map((v) => [`body:${v}`, t('params.body', { name: v })]),
        ...sh.urlButtons.map((i) => [
            `button:${i}`,
            t('params.button', { n: i + 1 }),
        ]),
    ];
    if (rows.length === 0) return null;
    return (
        <Section title={t('templates.list.variables')}>
            <ul className="space-y-1 text-sm">
                {rows.map(([k, label]) => (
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
        </Section>
    );
}

// ── Figures ───────────────────────────────────────────────────────────────

const PERIODS = [7, 30, 90, 365] as const;
type Period = { days: number } | { from: string; to: string };
const DAY = 86_400_000;

/** The instants of a period; the last chosen day counts whole. */
function bounds(p: Period, timeZone: string, now: number): [string, string] {
    if ('days' in p)
        return [
            new Date(now - p.days * DAY).toISOString(),
            new Date(now).toISOString(),
        ];
    const from = zonedToUtc(`${p.from}T00:00`, timeZone) ?? new Date(p.from);
    const end = zonedToUtc(`${p.to}T23:59`, timeZone) ?? new Date(p.to);
    return [
        from.toISOString(),
        new Date(Math.min(end.getTime() + 60_000, now)).toISOString(),
    ];
}

function Figures({ id }: { id: string }) {
    const t = useT();
    const { number, percent } = useNumbers();
    const formatDate = useFormatDate();
    const { timeZone } = useDisplayPrefs();
    const [period, setPeriod] = useState<Period>({ days: 30 });
    const [open, setOpen] = useState(false);
    const [now] = useState(() => Date.now());
    const [state, setState] = useState<{
        period: Period;
        stats?: Schemas['TemplateStats'];
        error?: string;
    } | null>(null);
    useEffect(() => {
        let gone = false;
        const [from, to] = bounds(period, timeZone, Date.now());
        void loadTemplateStats(id, from, to).then((r) => {
            if (gone) return;
            setState(
                r.ok ? { period, stats: r.data } : { period, error: r.message },
            );
        });
        return () => {
            gone = true;
        };
    }, [id, period, timeZone]);
    const day = (offset: number) =>
        new Intl.DateTimeFormat('en-CA', { timeZone }).format(
            new Date(now - offset * DAY),
        );
    const label =
        'days' in period
            ? t('templates.detail.days', { count: period.days })
            : `${formatDate(`${period.from}T12:00:00Z`)} – ${formatDate(`${period.to}T12:00:00Z`)}`;
    const s = state?.stats;
    const share = (n: number, of: number) => (of > 0 ? percent(n / of) : '');
    const cells: [string, number, string][] = s
        ? [
              [t('templates.detail.sent'), s.sent, ''],
              [
                  t('templates.detail.delivered'),
                  s.delivered,
                  share(s.delivered, s.sent),
              ],
              [t('templates.detail.read'), s.read, share(s.read, s.delivered)],
              [
                  t('templates.detail.replied'),
                  s.replied,
                  share(s.replied, s.delivered),
              ],
              [t('templates.detail.failed'), s.failed, ''],
          ]
        : [];
    return (
        <Section
            title={t('templates.detail.figures')}
            hint={t('templates.detail.figuresHint')}
            testId="template-figures"
            action={
                <Popover open={open} onOpenChange={setOpen}>
                    <PopoverTrigger asChild>
                        <Button
                            size="sm"
                            variant="outline"
                            aria-label={`${t('templates.detail.period')}: ${label}`}
                        >
                            <CalendarDays /> {label}
                            <ChevronDown className="text-muted-foreground" />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent
                        align="end"
                        collisionPadding={8}
                        className="w-auto space-y-3"
                    >
                        <div className="grid grid-cols-2 gap-1">
                            {PERIODS.map((d) => (
                                <Button
                                    key={d}
                                    size="sm"
                                    variant="ghost"
                                    aria-pressed={
                                        'days' in period && period.days === d
                                    }
                                    className="justify-start aria-pressed:bg-primary/10 aria-pressed:text-primary"
                                    onClick={() => {
                                        setPeriod({ days: d });
                                        setOpen(false);
                                    }}
                                >
                                    {t('templates.detail.days', { count: d })}
                                </Button>
                            ))}
                        </div>
                        {open && (
                            <div className="border-t pt-3">
                                <p className="mb-2 text-xs text-muted-foreground">
                                    {t('templates.detail.custom')}
                                </p>
                                <RangeCalendar
                                    from={
                                        'days' in period
                                            ? day(period.days)
                                            : period.from
                                    }
                                    to={'days' in period ? day(0) : period.to}
                                    max={day(0)}
                                    onChange={(from, to) => {
                                        setPeriod({ from, to });
                                        setOpen(false);
                                    }}
                                />
                            </div>
                        )}
                    </PopoverContent>
                </Popover>
            }
        >
            {state?.error ? (
                <p role="alert" className="text-sm text-destructive">
                    {state.error}
                </p>
            ) : s ? (
                <dl
                    className={cn(
                        'grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2',
                        state?.period !== period && 'opacity-60',
                    )}
                    aria-busy={state?.period !== period}
                >
                    {cells.map(([k, n, of]) => (
                        <div key={k} className="rounded-lg border px-3 py-2">
                            <dt className="text-xs text-muted-foreground">
                                {k}
                            </dt>
                            <dd className="flex items-baseline gap-1.5 font-semibold tabular-nums">
                                {number(n)}
                                {of && (
                                    <span className="text-xs font-normal text-muted-foreground">
                                        {of}
                                    </span>
                                )}
                            </dd>
                        </div>
                    ))}
                </dl>
            ) : (
                <Skeleton className="h-28 w-full" />
            )}
        </Section>
    );
}

// ── Usage ─────────────────────────────────────────────────────────────────

const SHOWN = 8;

function Usage({ usage: u }: { usage: Schemas['TemplateUsage'] }) {
    const t = useT();
    const campaignStatus = (s: string | undefined) =>
        s ? t(`campaigns.statuses.${s}` as MessageKey) : '';
    const onOff = (x: Schemas['TemplateUse']) =>
        x.active === undefined
            ? ''
            : t(
                  x.active
                      ? 'templates.detail.active'
                      : 'templates.detail.inactive',
              );
    type Group = {
        title: string;
        items: Schemas['TemplateUse'][];
        total: number;
        href: (id: string) => string;
        note: (x: Schemas['TemplateUse']) => string;
    };
    const all: Group[] = [
        {
            title: t('templates.detail.campaigns'),
            items: u.campaigns,
            total: Number(u.campaign_count),
            href: (id) => `/campaigns/${id}`,
            note: (x) => campaignStatus(x.status),
        },
        {
            title: t('templates.detail.automations'),
            items: u.automations,
            total: u.automation_count,
            href: (id) => `/automations/${id}`,
            note: onOff,
        },
        {
            title: t('templates.detail.offers'),
            items: u.offers,
            total: u.offers.length,
            href: (id) => `/templates/offers?id=${id}`,
            note: () => '',
        },
    ];
    const groups = all.filter((g) => g.total > 0);
    if (groups.length === 0 && !u.customer_messages)
        return (
            <p className="text-sm text-muted-foreground">
                {t('templates.detail.unused')}
            </p>
        );
    return (
        <div className="space-y-3 text-sm" data-testid="template-usage">
            {groups.map((g) => (
                <div key={g.title}>
                    <p className="text-xs text-muted-foreground">
                        {g.title} ({g.total})
                    </p>
                    <ul>
                        {g.items.slice(0, SHOWN).map((x) => (
                            <li
                                key={x.id}
                                className="flex items-center justify-between gap-2 py-0.5"
                            >
                                <Link
                                    href={g.href(x.id)}
                                    className="min-w-0 truncate underline-offset-4 hover:underline"
                                >
                                    {x.name}
                                </Link>
                                {g.note(x) && (
                                    <Badge variant="outline">{g.note(x)}</Badge>
                                )}
                            </li>
                        ))}
                    </ul>
                    {g.total > Math.min(SHOWN, g.items.length) && (
                        <p className="text-xs text-muted-foreground">
                            {t('templates.detail.more', {
                                count:
                                    g.total - Math.min(SHOWN, g.items.length),
                            })}
                        </p>
                    )}
                </div>
            ))}
            {u.customer_messages && (
                <p className="text-muted-foreground">
                    {t('templates.detail.customerMessages')}
                </p>
            )}
        </div>
    );
}

// ── History ───────────────────────────────────────────────────────────────

const PARTS = ['header', 'body', 'footer', 'buttons', 'category'] as const;

/** One entry of the history as a sentence; also for types of later. */
function eventText(
    t: Translate,
    e: Schemas['TemplateTimelineEntry'],
    time: (iso: string | undefined) => string,
): string {
    const change = (
        label: (t: Translate, v: string) => string,
        both: MessageKey,
        one: MessageKey,
    ) =>
        e.from
            ? t(both, { from: label(t, e.from), to: label(t, e.to ?? '') })
            : t(one, { to: label(t, e.to ?? '') });
    switch (e.type) {
        case 'submitted':
            return t('templates.detail.events.submitted');
        case 'status':
            return change(
                statusLabel,
                'templates.detail.events.status',
                'templates.detail.events.statusTo',
            );
        case 'quality':
            return change(
                qualityLabel,
                'templates.detail.events.quality',
                'templates.detail.events.qualityTo',
            );
        case 'category':
        case 'category_announced': {
            const names = {
                from: categoryLabel(t, e.from ?? ''),
                to: categoryLabel(t, e.to ?? ''),
                time: time(e.effective_at),
            };
            return t(
                e.type === 'category'
                    ? 'templates.detail.events.category'
                    : e.effective_at
                      ? 'templates.detail.events.announcedAt'
                      : 'templates.detail.events.announced',
                names,
            );
        }
        case 'edited': {
            const parts = [
                ...new Set(
                    (e.changed ?? []).map((c) =>
                        t(
                            `templates.detail.parts.${(PARTS as readonly string[]).includes(c) ? (c as (typeof PARTS)[number]) : 'other'}`,
                        ),
                    ),
                ),
            ];
            return parts.length > 0
                ? t('templates.detail.events.editedParts', {
                      parts: parts.join(', '),
                  })
                : t('templates.detail.events.edited');
        }
        default:
            return t('templates.detail.events.other');
    }
}

function Timeline({
    entries,
}: {
    entries: Schemas['TemplateTimelineEntry'][];
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    if (entries.length === 0)
        return (
            <p className="text-sm text-muted-foreground">
                {t('templates.detail.noHistory')}
            </p>
        );
    return (
        <ol
            className="space-y-3 border-l pl-4 text-sm"
            data-testid="template-timeline"
        >
            {entries.map((e, i) => (
                <li key={`${e.at}-${e.type}-${i}`} className="relative">
                    <span
                        aria-hidden
                        className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-primary ring-4 ring-card"
                    />
                    <p>{eventText(t, e, formatDateTime)}</p>
                    {e.type === 'status' && isRejection(e.reason) && (
                        <p className="text-muted-foreground">
                            {rejectionText(t, e.reason!)}
                        </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                        {formatDateTime(e.at)}
                        {e.by &&
                            ` · ${t('templates.detail.by', { name: e.by.name })}`}
                    </p>
                </li>
            ))}
        </ol>
    );
}

function rejectionText(t: Translate, code: string): string {
    const said = rejectionReason(t, code);
    return said === code ? codeText(code) : said;
}

/** The detail on its own page (/templates/<id>). */
export function TemplatePageDetail(
    props: Omit<
        Parameters<typeof TemplateDetail>[0],
        'wide' | 'onChanged' | 'onDeleted' | 'words'
    >,
) {
    const router = useRouter();
    return (
        <TemplateDetail
            {...props}
            wide
            onChanged={() => router.refresh()}
            onDeleted={() => router.push('/templates')}
        />
    );
}
