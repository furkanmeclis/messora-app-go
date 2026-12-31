'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, MessageSquareHeart, RotateCcw } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { PreviewableAttachments } from '@/components/support/attachment-preview';
import { TrendFigure } from '@/components/trend-figure';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useNumbers, useT } from '@/i18n/client';
import { isLocale, localeNames } from '@/i18n/config';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { updateFeedbackResponseAction } from '../../../support-actions';
import { DetailSheet, EmptyState, Facts } from '../../admin-table';
import { DailyChart } from '../../daily-chart';
import { moduleName, questionText } from '@/lib/feedback-modules';

type Item = Schemas['PlatformFeedbackResponse'];
type Stats = Schemas['PlatformFeedbackStats'];

/** Averages of the 1–10 scores: all, per feature and per week. */
export function FeedbackStats({ stats }: { stats: Stats }) {
    const t = useT();
    const { number } = useNumbers();
    if (stats.responses === 0) return null;
    const score = (v: number | null) => (v === null ? '—' : number(v, 1));
    return (
        <div className="grid gap-4" data-testid="feedback-stats">
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
                <TrendFigure
                    id="average"
                    tone="neutral"
                    label={t('feedback.admin.answers.average')}
                    value={`${score(stats.average)} / 10`}
                />
                <TrendFigure
                    id="responses"
                    tone="neutral"
                    label={t('feedback.admin.answers.count')}
                    value={number(stats.responses)}
                />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
                <section className="min-w-0 rounded-xl border bg-card p-4">
                    <h2 className="mb-3 text-sm font-semibold">
                        {t('feedback.admin.answers.perModule')}
                    </h2>
                    <table className="w-full text-sm">
                        <thead className="text-xs text-muted-foreground">
                            <tr>
                                <th className="pb-1 text-left font-medium">
                                    {t('feedback.admin.answers.feature')}
                                </th>
                                <th className="pb-1 text-right font-medium">
                                    {t('feedback.admin.answers.average')}
                                </th>
                                <th className="pb-1 text-right font-medium">
                                    {t('feedback.admin.answers.count')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {stats.modules.map((m) => (
                                <tr key={m.module ?? ''} className="border-t">
                                    <td className="py-1.5">
                                        {moduleName(t, m.module)}
                                    </td>
                                    <td className="py-1.5 text-right font-medium tabular-nums">
                                        {score(m.average)}
                                    </td>
                                    <td className="py-1.5 text-right tabular-nums">
                                        {number(m.responses)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
                <section className="min-w-0 rounded-xl border bg-card p-4">
                    <h2 className="mb-3 text-sm font-semibold">
                        {t('feedback.admin.answers.perWeek')}
                    </h2>
                    <DailyChart
                        testId="feedback-weeks"
                        series={[
                            {
                                id: 'average',
                                label: t('feedback.admin.answers.average'),
                            },
                        ]}
                        extra={{
                            id: 'responses',
                            label: t('feedback.admin.answers.count'),
                            format: (v) => number(v),
                        }}
                        points={stats.weeks.map((w) => ({
                            date: w.week,
                            average: w.average ?? 0,
                            responses: w.responses,
                        }))}
                        format={(v) => (v === 0 ? '—' : number(v, 1))}
                        empty={t('feedback.admin.answers.empty')}
                    />
                </section>
            </div>
        </div>
    );
}

function ScoreBadge({ score }: { score: number | null }) {
    if (score === null) return <span className="text-muted-foreground">—</span>;
    return (
        <Badge
            variant="outline"
            className={cn(
                'tabular-nums',
                score < 6
                    ? 'border-destructive/40 bg-destructive/10 text-destructive'
                    : score > 8 &&
                          'border-success/40 bg-success/10 text-success',
            )}
        >
            {score} / 10
        </Badge>
    );
}

/** The answers, each with its questions as they were asked. */
export function AnswersTable({ items }: { items: Item[] }) {
    const t = useT();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [open, setOpen] = useState<Item | null>(null);
    const [tags, setTags] = useState('');
    const [pending, start] = useTransition();
    const show = (i: Item) => {
        setTags(i.tags.join(', '));
        setOpen(i);
    };
    const update = (i: Item, body: Schemas['PlatformFeedbackPatch']) =>
        start(async () => {
            if (notify(await updateFeedbackResponseAction(i.id, body))) {
                setOpen(null);
                router.refresh();
            }
        });
    const about = (i: Item) =>
        i.kind === 'opt_out'
            ? t('feedback.admin.answers.kind.opt_out')
            : moduleName(t, i.module);
    const files = (i: Item) =>
        i.attachments.length > 0 && (
            <PreviewableAttachments
                files={i.attachments}
                href={(id) => `/bff/support/attachments/${id}`}
            />
        );
    return (
        <>
            <ClientDataTable
                rows={items}
                rowId={(x) => x.id}
                storageKey="platform-feedback-answers"
                initialSort="-created"
                rowTestId="feedback-answer-row"
                searchText={(x) =>
                    `${x.answers.map((a) => a.answer).join(' ')} ${x.tenant.name} ${x.tags.join(' ')}`
                }
                searchPlaceholder={t('table.search')}
                onRowClick={show}
                empty={
                    <EmptyState
                        icon={<MessageSquareHeart />}
                        title={t('feedback.admin.answers.empty')}
                    />
                }
                rowActions={(x) =>
                    x.status === 'new' && (
                        <Button
                            size="sm"
                            disabled={pending}
                            onClick={() => update(x, { status: 'reviewed' })}
                        >
                            <Check />
                            {t('support.admin.feedback.markReviewed')}
                        </Button>
                    )
                }
                columns={[
                    {
                        id: 'score',
                        header: t('feedback.admin.answers.score'),
                        sortValue: (x) => x.score,
                        cell: (x) => <ScoreBadge score={x.score} />,
                    },
                    {
                        id: 'module',
                        header: t('feedback.admin.answers.feature'),
                        sortValue: about,
                        cell: (x) => (
                            <div className="grid gap-0.5">
                                <span>{about(x)}</span>
                                {x.unused && (
                                    <span className="text-xs text-muted-foreground">
                                        {t('feedback.admin.answers.unused')}
                                    </span>
                                )}
                            </div>
                        ),
                    },
                    {
                        id: 'answer',
                        header: t('feedback.admin.answers.answer'),
                        hideable: false,
                        cell: (x) => (
                            <div className="grid max-w-md gap-1">
                                <p className="line-clamp-3 text-sm whitespace-pre-line">
                                    {x.answers
                                        .map((a) => a.answer)
                                        .join('\n') ||
                                        t('feedback.admin.answers.noText')}
                                </p>
                                {files(x)}
                            </div>
                        ),
                    },
                    {
                        id: 'company',
                        header: t('support.admin.feedback.columns.company'),
                        sortValue: (x) => x.tenant.name,
                        cell: (x) => (
                            <div>
                                <Link
                                    href={`/tenants/${x.tenant.id}`}
                                    className="hover:underline"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    {x.tenant.name}
                                </Link>
                                <div className="text-xs text-muted-foreground">
                                    {x.created_by.name}
                                </div>
                            </div>
                        ),
                    },
                    {
                        id: 'tags',
                        header: t('support.admin.feedback.columns.tags'),
                        cell: (x) => (
                            <div className="flex flex-wrap gap-1">
                                {x.tags.map((tag) => (
                                    <Badge key={tag} variant="secondary">
                                        {tag}
                                    </Badge>
                                ))}
                            </div>
                        ),
                    },
                    {
                        id: 'locale',
                        header: t('feedback.admin.answers.language'),
                        defaultHidden: true,
                        cell: (x) =>
                            isLocale(x.locale)
                                ? localeNames[x.locale]
                                : x.locale,
                    },
                    {
                        id: 'status',
                        header: t('support.admin.feedback.columns.status'),
                        sortValue: (x) => x.status,
                        cell: (x) => (
                            <Badge
                                variant="outline"
                                className={
                                    x.status === 'new'
                                        ? 'border-warning/40 bg-warning/10 text-warning'
                                        : 'border-success/40 bg-success/10 text-success'
                                }
                            >
                                {t(`support.admin.feedback.status.${x.status}`)}
                            </Badge>
                        ),
                    },
                    {
                        id: 'created',
                        header: t('support.admin.feedback.columns.created'),
                        sortValue: (x) => new Date(x.created_at),
                        cell: (x) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {fmt(x.created_at)}
                            </span>
                        ),
                    },
                ]}
            />
            <DetailSheet
                open={open !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={open && `${about(open)} · ${open.tenant.name}`}
                description={open ? fmt(open.created_at) : undefined}
                footer={
                    open && (
                        <Button
                            variant={
                                open.status === 'new' ? 'default' : 'outline'
                            }
                            disabled={pending}
                            onClick={() =>
                                update(open, {
                                    status:
                                        open.status === 'new'
                                            ? 'reviewed'
                                            : 'new',
                                })
                            }
                        >
                            {open.status === 'new' ? <Check /> : <RotateCcw />}
                            {t(
                                open.status === 'new'
                                    ? 'support.admin.feedback.markReviewed'
                                    : 'support.admin.feedback.markNew',
                            )}
                        </Button>
                    )
                }
            >
                {open && (
                    <>
                        <dl className="grid gap-3 text-sm">
                            {open.answers.map((a) => (
                                <div key={a.key} className="grid gap-1">
                                    <dt className="text-muted-foreground">
                                        {questionText(
                                            t,
                                            a.question,
                                            open.module,
                                        )}
                                    </dt>
                                    <dd className="break-words whitespace-pre-line">
                                        {a.answer}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        {files(open)}
                        <div className="grid gap-2">
                            <Label htmlFor="answer-tags">
                                {t('support.admin.feedback.tags')}
                            </Label>
                            <div className="flex gap-2">
                                <Input
                                    id="answer-tags"
                                    value={tags}
                                    onChange={(e) => setTags(e.target.value)}
                                    placeholder={t(
                                        'support.admin.feedback.tagsHint',
                                    )}
                                />
                                <Button
                                    variant="outline"
                                    disabled={pending}
                                    onClick={() =>
                                        update(open, {
                                            tags: tags
                                                .split(',')
                                                .map((x) => x.trim())
                                                .filter(Boolean),
                                        })
                                    }
                                >
                                    {t('feedback.admin.answers.saveTags')}
                                </Button>
                            </div>
                        </div>
                        <Facts
                            items={[
                                {
                                    label: t('feedback.admin.answers.score'),
                                    value: <ScoreBadge score={open.score} />,
                                },
                                {
                                    label: t('feedback.admin.answers.form'),
                                    value: t(
                                        `feedback.admin.answers.kind.${open.kind}`,
                                    ),
                                },
                                {
                                    label: t(
                                        'support.admin.feedback.columns.person',
                                    ),
                                    value: open.created_by.name,
                                },
                                {
                                    label: t('feedback.admin.answers.language'),
                                    value: isLocale(open.locale)
                                        ? localeNames[open.locale]
                                        : open.locale,
                                },
                                {
                                    label: t('feedback.admin.answers.source'),
                                    value: t(
                                        `feedback.admin.answers.${open.source}`,
                                    ),
                                },
                            ]}
                        />
                    </>
                )}
            </DetailSheet>
        </>
    );
}
