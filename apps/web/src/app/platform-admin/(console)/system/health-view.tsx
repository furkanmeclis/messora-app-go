'use client';

import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useNumbers, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import { LevelBadge, ToneBadge } from '../ops-ui';

type Health = Schemas['PlatformSystemHealth'];

const ORDER = [
    'postgres',
    'schema',
    'redis',
    'worker',
    'scheduler',
    'centrifugo',
    'storage',
    'smtp',
];

/** A short line from a check's detail (numbers and words only). */
function summary(detail: unknown): string {
    if (detail == null) return '';
    if (typeof detail !== 'object') return String(detail);
    const list = Array.isArray(detail) ? detail[0] : detail;
    if (!list || typeof list !== 'object') return '';
    return Object.entries(list as Record<string, unknown>)
        .filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v))
        .slice(0, 4)
        .map(([k, v]) => `${k.replaceAll('_', ' ')}: ${String(v)}`)
        .join(' · ');
}

export function SystemHealthView({ health: h }: { health: Health }) {
    const t = useT();
    const { number } = useNumbers();
    const fmt = useFormatDateTime();
    const names = Object.keys(h.components).sort(
        (a, b) =>
            (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99) ||
            a.localeCompare(b),
    );
    const skipped = h.probes.filter((p) => p.level === 'skip').length;
    const known = (k: string) => ORDER.includes(k);
    return (
        <div className="grid gap-6" data-testid="system-health">
            <div className="flex flex-wrap items-center gap-3">
                <ToneBadge
                    level={h.healthy ? 'ok' : 'fail'}
                    data-testid="health-overall"
                >
                    {h.healthy
                        ? t('ops.health.healthy')
                        : t('ops.health.attention')}
                </ToneBadge>
                {skipped > 0 && (
                    <ToneBadge level="warn" data-testid="health-skipped">
                        {t('ops.health.skipped', { count: skipped })}
                    </ToneBadge>
                )}
                <span className="text-sm text-muted-foreground">
                    {t('ops.health.checkedAt', { time: fmt(h.checked_at) })}
                </span>
            </div>

            <section className="grid gap-3">
                <h2 className="font-medium">
                    {t('ops.health.componentsTitle')}
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {names.map((k) => {
                        const c = h.components[k] ?? { status: 'fail' };
                        const ok = c.status === 'ok';
                        return (
                            <Card
                                key={k}
                                data-testid={`health-component-${k}`}
                                data-status={c.status}
                            >
                                <CardHeader className="flex flex-row items-start justify-between gap-2">
                                    <CardTitle className="text-base">
                                        {known(k)
                                            ? t(
                                                  `ops.health.componentNames.${k}` as MessageKey,
                                              )
                                            : k}
                                    </CardTitle>
                                    <ToneBadge level={ok ? 'ok' : 'fail'}>
                                        {ok
                                            ? t('ops.health.ok')
                                            : t('ops.health.fail')}
                                    </ToneBadge>
                                </CardHeader>
                                <CardContent>
                                    <p
                                        className={
                                            ok
                                                ? 'text-sm break-words text-muted-foreground'
                                                : 'text-sm break-words text-destructive'
                                        }
                                    >
                                        {c.error || summary(c.detail) || '—'}
                                    </p>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('ops.health.queuesTitle')}</CardTitle>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    {(
                                        [
                                            'name',
                                            'pending',
                                            'active',
                                            'scheduled',
                                            'retry',
                                            'archived',
                                            'latency',
                                        ] as const
                                    ).map((c) => (
                                        <TableHead key={c}>
                                            {t(`ops.health.queue.${c}`)}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {h.queues.map((q) => (
                                    <TableRow
                                        key={q.name}
                                        data-testid={`health-queue-${q.name}`}
                                    >
                                        <TableCell className="font-mono">
                                            {q.name}
                                            {q.paused && (
                                                <Badge
                                                    variant="outline"
                                                    className="ml-2"
                                                >
                                                    {t(
                                                        'ops.health.queue.paused',
                                                    )}
                                                </Badge>
                                            )}
                                        </TableCell>
                                        <TableCell>{q.pending}</TableCell>
                                        <TableCell>{q.active}</TableCell>
                                        <TableCell>{q.scheduled}</TableCell>
                                        <TableCell>{q.retry}</TableCell>
                                        <TableCell
                                            className={
                                                q.archived > 0
                                                    ? 'text-destructive'
                                                    : undefined
                                            }
                                        >
                                            {q.archived}
                                        </TableCell>
                                        <TableCell>
                                            {t('common.duration.seconds', {
                                                n: number(q.latency_seconds, 1),
                                            })}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
                <div className="grid content-start gap-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('ops.health.failedTitle')}</CardTitle>
                            <CardDescription data-testid="health-failed-total">
                                {h.failed_jobs.total > 0
                                    ? t('ops.health.failedTotal', {
                                          count: h.failed_jobs.total,
                                      })
                                    : t('ops.health.failedNone')}
                            </CardDescription>
                        </CardHeader>
                        {h.failed_jobs.total > 0 && (
                            <CardContent className="flex flex-wrap gap-2">
                                {Object.entries(h.failed_jobs.by_queue)
                                    .filter(([, n]) => n > 0)
                                    .map(([q, n]) => (
                                        <Badge key={q} variant="outline">
                                            <span className="font-mono">
                                                {q}
                                            </span>
                                            {n}
                                        </Badge>
                                    ))}
                            </CardContent>
                        )}
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>
                                {t('ops.health.versionsTitle')}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                                <dt className="text-muted-foreground">
                                    {t('ops.health.versions.app')}
                                </dt>
                                <dd className="font-mono">{h.versions.app}</dd>
                                {h.versions.schema_current != null && (
                                    <>
                                        <dt className="text-muted-foreground">
                                            {t('ops.health.versions.schema')}
                                        </dt>
                                        <dd className="font-mono">
                                            {h.versions.schema_current}
                                            {h.versions.schema_target != null &&
                                                h.versions.schema_target !==
                                                    h.versions.schema_current &&
                                                ` → ${h.versions.schema_target}`}
                                        </dd>
                                    </>
                                )}
                                {(
                                    ['postgres', 'redis', 'centrifugo'] as const
                                ).map(
                                    (k) =>
                                        h.versions[k] && (
                                            <Version
                                                key={k}
                                                label={t(
                                                    `ops.health.versions.${k}`,
                                                )}
                                                value={h.versions[k]}
                                            />
                                        ),
                                )}
                            </dl>
                        </CardContent>
                    </Card>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-3">
                        {t('ops.health.publicTitle')}
                        <LevelBadge level={h.status.status} />
                    </CardTitle>
                    <CardDescription>
                        {t('ops.health.publicDescription')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-3">
                    {h.status.components.map((c) => (
                        <div
                            key={c.key}
                            className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                            data-testid={`public-component-${c.key}`}
                        >
                            {t(`ops.components.${c.key}`)}
                            <LevelBadge level={c.status} />
                        </div>
                    ))}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{t('ops.health.probesTitle')}</CardTitle>
                    <CardDescription>
                        {t('ops.health.probesDescription')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                    {h.probes.length === 0 ? (
                        <p
                            className="text-sm text-muted-foreground"
                            data-testid="probes-empty"
                        >
                            {t('ops.health.probesEmpty')}
                        </p>
                    ) : (
                        <Table data-testid="probes">
                            <TableHeader>
                                <TableRow>
                                    {(
                                        [
                                            'key',
                                            'level',
                                            'raw',
                                            'streak',
                                            'latency',
                                            'checked',
                                            'detail',
                                        ] as const
                                    ).map((c) => (
                                        <TableHead key={c}>
                                            {t(`ops.health.probe.${c}`)}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {h.probes.map((p) => (
                                    <TableRow key={p.key}>
                                        <TableCell className="font-mono">
                                            {p.key}
                                        </TableCell>
                                        <TableCell>
                                            <ToneBadge level={p.level}>
                                                {t(
                                                    `ops.health.probeLevel.${p.level}`,
                                                )}
                                            </ToneBadge>
                                        </TableCell>
                                        <TableCell>
                                            {t(
                                                `ops.health.probeLevel.${p.raw_level}`,
                                            )}
                                        </TableCell>
                                        <TableCell>{p.streak}</TableCell>
                                        <TableCell>
                                            {p.latency_ms != null
                                                ? `${p.latency_ms} ms`
                                                : '—'}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap">
                                            {p.last_checked_at
                                                ? fmt(p.last_checked_at)
                                                : '—'}
                                        </TableCell>
                                        <TableCell className="max-w-md text-sm break-words text-muted-foreground">
                                            {p.detail || '—'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

function Version({ label, value }: { label: string; value?: string }) {
    return (
        <>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-mono">{value}</dd>
        </>
    );
}
