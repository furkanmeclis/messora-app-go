'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Bug } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useT, useNumbers } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { updateMobileIssueAction } from '../../../../mobile-app-actions';
import { Facts } from '../../../admin-table';
import { AdminDetailPage, FactsCard } from '../../../detail-page';
import { ToneBadge } from '../../../ops-ui';

type Issue = Schemas['MobileErrorIssueDetail'];
type Event = Schemas['MobileErrorEvent'];

export function IssueDetail({
    issue: g,
    title,
    description,
    back,
}: {
    issue: Issue;
    title: string;
    description?: string;
    back: { href: string; label: string };
}) {
    const t = useT();
    const { number } = useNumbers();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [pending, start] = useTransition();
    const [selected, setSelected] = useState(0);
    const set = (status: Schemas['ErrorGroupStatus']) =>
        start(async () => {
            if (notify(await updateMobileIssueAction(g.id, status)))
                router.refresh();
        });
    const event: Event | undefined = g.events[selected];
    const facts: { label: string; value: React.ReactNode }[] = [
        {
            label: t('mobileApp.errors.columns.kind'),
            value: t(`mobileApp.errors.kinds.${g.kind}`),
        },
        {
            label: t('mobileApp.errors.columns.platforms'),
            value: g.platforms
                .map((p) => t(`mobileApp.platform.${p}`))
                .join(', '),
        },
        { label: t('mobileApp.errors.columns.count'), value: number(g.count) },
        {
            label: t('mobileApp.errors.columns.installs'),
            value: number(g.installs),
        },
        {
            label: t('mobileApp.errors.detail.firstSeen'),
            value: `${fmt(g.first_seen)} · ${g.first_version}`,
        },
        {
            label: t('mobileApp.errors.detail.lastSeen'),
            value: `${fmt(g.last_seen)} · ${g.last_version}`,
        },
    ];
    if (g.status === 'resolved' && g.resolved_in_version)
        facts.push({
            label: t('mobileApp.errors.detail.resolvedIn'),
            value: g.resolved_at
                ? `${g.resolved_in_version} · ${fmt(g.resolved_at)}`
                : g.resolved_in_version,
        });
    return (
        <AdminDetailPage
            back={back}
            icon={<Bug />}
            title={title}
            description={description}
            status={
                <ToneBadge level={g.status} data-testid="mobile-issue-status">
                    {t(`ops.errors.status.${g.status}`)}
                </ToneBadge>
            }
            actions={
                <>
                    {g.status !== 'resolved' && (
                        <Button
                            disabled={pending}
                            onClick={() => set('resolved')}
                        >
                            {t('ops.errors.detail.resolve')}
                        </Button>
                    )}
                    {g.status !== 'ignored' && (
                        <Button
                            variant="outline"
                            disabled={pending}
                            onClick={() => set('ignored')}
                        >
                            {t('ops.errors.detail.ignore')}
                        </Button>
                    )}
                    {g.status !== 'open' && (
                        <Button
                            variant="outline"
                            disabled={pending}
                            onClick={() => set('open')}
                        >
                            {t('ops.errors.detail.reopen')}
                        </Button>
                    )}
                </>
            }
            facts={
                <FactsCard>
                    <Facts items={facts} />
                    {g.status === 'resolved' && (
                        <p className="text-xs text-muted-foreground">
                            {t('mobileApp.errors.detail.regressionHint')}
                        </p>
                    )}
                </FactsCard>
            }
        >
            <div className="grid gap-6" data-testid="mobile-issue">
                <Card>
                    <CardHeader>
                        <CardTitle className="font-mono text-sm break-all">
                            {g.name}
                            {g.message ? ': ' + g.message : ''}
                        </CardTitle>
                    </CardHeader>
                </Card>

                {event && <EventCard event={event} />}

                <div className="grid gap-6 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle>
                                {t('mobileApp.errors.detail.versions')}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table data-testid="mobile-issue-versions">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>
                                            {t(
                                                'mobileApp.errors.detail.version',
                                            )}
                                        </TableHead>
                                        <TableHead className="text-right">
                                            {t(
                                                'mobileApp.errors.columns.count',
                                            )}
                                        </TableHead>
                                        <TableHead>
                                            {t(
                                                'mobileApp.errors.columns.lastSeen',
                                            )}
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {g.versions.map((v) => (
                                        <TableRow key={v.platform + v.version}>
                                            <TableCell className="font-mono text-xs">
                                                {t(
                                                    `mobileApp.platform.${v.platform}`,
                                                )}{' '}
                                                {v.version}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {number(v.count)}
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap">
                                                {fmt(v.last_seen)}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>
                                {t('mobileApp.errors.detail.reports')}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <ul className="grid gap-1 text-sm">
                                {g.events.map((e, i) => (
                                    <li key={e.id}>
                                        <button
                                            type="button"
                                            onClick={() => setSelected(i)}
                                            className={
                                                'flex w-full flex-wrap justify-between gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted ' +
                                                (i === selected
                                                    ? 'bg-muted'
                                                    : '')
                                            }
                                        >
                                            <span className="font-mono text-xs">
                                                {t(
                                                    `mobileApp.platform.${e.platform}`,
                                                )}{' '}
                                                {e.app_version}
                                                {e.build_number
                                                    ? ` (${e.build_number})`
                                                    : ''}
                                                {e.device_model
                                                    ? ` · ${e.device_model}`
                                                    : ''}
                                            </span>
                                            <span className="text-xs whitespace-nowrap text-muted-foreground">
                                                {fmt(e.occurred_at)}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AdminDetailPage>
    );
}

function EventCard({ event: e }: { event: Event }) {
    const t = useT();
    const fmt = useFormatDateTime();
    const [raw, setRaw] = useState(false);
    // MetricKit (iOS) gives the end of its reporting period, not the time.
    const period = e.platform === 'ios' && e.kind === 'native_crash';
    const facts: [string, string][] = [
        [
            period
                ? t('mobileApp.errors.detail.reportPeriodEnd')
                : t('mobileApp.errors.detail.occurredAt'),
            fmt(e.occurred_at),
        ],
        [
            t('mobileApp.errors.detail.version'),
            `${e.app_version}${e.build_number ? ` (${e.build_number})` : ''}`,
        ],
        [t('mobileApp.errors.detail.update'), e.update_id || '—'],
        [
            t('mobileApp.errors.detail.device'),
            [e.device_model, e.os_version].filter(Boolean).join(' · ') || '—',
        ],
        [t('mobileApp.errors.detail.locale'), e.locale || '—'],
        [t('mobileApp.errors.detail.screen'), e.screen || '—'],
        [
            t('mobileApp.errors.detail.signedIn'),
            e.signed_in ? t('common.yes') : t('common.no'),
        ],
    ];
    const stack = raw && e.raw_stack ? e.raw_stack : e.stack;
    return (
        <>
            <Card data-testid="mobile-issue-event">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2">
                        {t('mobileApp.errors.detail.stack')}
                        <Badge variant="outline">
                            {e.symbolicated
                                ? t('mobileApp.errors.detail.symbolicated')
                                : t('mobileApp.errors.detail.notSymbolicated')}
                        </Badge>
                    </CardTitle>
                    {e.raw_stack && (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setRaw((r) => !r)}
                        >
                            {raw
                                ? e.symbolicated
                                    ? t(
                                          'mobileApp.errors.detail.showSymbolicated',
                                      )
                                    : t('mobileApp.errors.detail.showReadable')
                                : t('mobileApp.errors.detail.showRaw')}
                        </Button>
                    )}
                </CardHeader>
                <CardContent className="grid gap-4">
                    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
                        {facts.map(([k, v]) => (
                            <div key={k} className="contents">
                                <dt className="text-muted-foreground">{k}</dt>
                                <dd className="font-mono text-xs break-all">
                                    {v}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    {period && (
                        <p className="text-xs text-muted-foreground">
                            {t('mobileApp.errors.detail.reportPeriodHint')}
                        </p>
                    )}
                    {(e.crashed_thread === 'empty' ||
                        e.crashed_thread === 'missing') && (
                        <p
                            className="text-sm"
                            data-testid="mobile-issue-crashed-thread"
                        >
                            {e.crashed_thread === 'empty'
                                ? t(
                                      'mobileApp.errors.detail.crashedThreadEmpty',
                                  )
                                : t(
                                      'mobileApp.errors.detail.crashedThreadMissing',
                                  )}
                        </p>
                    )}
                    {stack ? (
                        <pre
                            data-testid="mobile-issue-stack"
                            className="max-h-[60vh] overflow-auto rounded-lg bg-muted p-4 font-mono text-xs leading-relaxed whitespace-pre"
                        >
                            {stack}
                        </pre>
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            {t('ops.errors.detail.noStack')}
                        </p>
                    )}
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>
                        {t('mobileApp.errors.detail.breadcrumbs')}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {e.breadcrumbs.length ? (
                        <ol className="grid list-decimal gap-1 pl-6 font-mono text-xs">
                            {e.breadcrumbs.map((b, i) => (
                                <li key={i}>{b}</li>
                            ))}
                        </ol>
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            {t('mobileApp.errors.detail.noBreadcrumbs')}
                        </p>
                    )}
                </CardContent>
            </Card>
        </>
    );
}
