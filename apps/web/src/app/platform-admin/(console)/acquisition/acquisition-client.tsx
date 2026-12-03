'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MessageKey } from '@/i18n/translate';
import { usePlanKeyName } from '@/components/plan-usage';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDate } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import { useLocale, useT } from '@/i18n/client';
import type { Translate } from '@/i18n/translate';
import { intlLocale } from '@/i18n/config';
import type { Schemas } from '@/lib/types';

type Data = Schemas['PlatformAcquisition'];
type Row = Schemas['PlatformAcquisitionRow'];
type Bucket = Schemas['AcquisitionBucket'];

function usePercent() {
    const fmt = new Intl.NumberFormat(intlLocale(useLocale()), {
        style: 'percent',
        maximumFractionDigits: 1,
    });
    return (part: number, whole: number) =>
        fmt.format(whole ? part / whole : 0);
}

export function AcquisitionClient({
    data,
    plans,
}: {
    data: Data;
    plans: Schemas['PlatformPlan'][];
}) {
    const t = useT();
    const planName = usePlanKeyName(plans);
    const router = useRouter();
    const formatDate = useFormatDate();
    const pct = usePercent();
    const [from, setFrom] = useState(data.from);
    const [to, setTo] = useState(data.to);
    const invalid = !!from && !!to && from > to;
    const tot = data.totals;

    const cards = [
        {
            id: 'signups',
            label: t('acquisition.cards.signups'),
            value: tot.signups,
        },
        {
            id: 'verified',
            label: t('acquisition.cards.verified'),
            value: tot.verified,
            note: t('acquisition.cards.ofSignups', {
                value: pct(tot.verified, tot.signups),
            }),
        },
        {
            id: 'paying',
            label: t('acquisition.cards.paying'),
            value: tot.paying,
            note: t('acquisition.cards.ofSignups', {
                value: pct(tot.paying, tot.signups),
            }),
        },
        {
            id: 'conversion',
            label: t('acquisition.cards.conversion'),
            value: pct(tot.paying, tot.signups),
        },
    ];

    return (
        <div className="grid gap-6">
            <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (invalid) return;
                    router.push(`/acquisition?from=${from}&to=${to}`);
                }}
            >
                <div className="grid gap-1.5">
                    <Label htmlFor="acq-from">{t('acquisition.from')}</Label>
                    <DatePicker
                        id="acq-from"
                        name="from"
                        value={from}
                        onValueChange={setFrom}
                        max={to}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="acq-to">{t('acquisition.to')}</Label>
                    <DatePicker
                        id="acq-to"
                        name="to"
                        value={to}
                        onValueChange={setTo}
                        min={from}
                    />
                </div>
                <Button type="submit" disabled={invalid}>
                    {t('acquisition.apply')}
                </Button>
                {invalid && (
                    <p role="alert" className="text-sm text-destructive">
                        {t('acquisition.invalidRange')}
                    </p>
                )}
            </form>

            {data.truncated && (
                <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
                    {t('acquisition.truncated', { count: data.items.length })}
                </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {cards.map((c) => (
                    <Card key={c.id} data-testid={`acq-card-${c.id}`}>
                        <CardHeader className="pb-1">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                {c.label}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div
                                className="text-3xl font-semibold tabular-nums"
                                data-testid="value"
                            >
                                {c.value}
                            </div>
                            {c.note && (
                                <p className="text-xs text-muted-foreground">
                                    {c.note}
                                </p>
                            )}
                        </CardContent>
                    </Card>
                ))}
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <BucketCard
                    title={t('acquisition.bySource')}
                    rows={data.by_source}
                    testId="acq-by-source"
                />
                <BucketCard
                    title={t('acquisition.byMedium')}
                    rows={data.by_medium}
                    testId="acq-by-medium"
                />
                <BucketCard
                    title={t('acquisition.byCampaign')}
                    rows={data.by_campaign}
                    testId="acq-by-campaign"
                />
            </div>

            <ClientDataTable<Row>
                rows={data.items}
                rowId={(r) => r.tenant_id}
                storageKey="platform-acquisition"
                initialSort="-date"
                pageSize={50}
                rowTestId="acq-row"
                searchText={(r) =>
                    [
                        r.name,
                        r.slug,
                        r.source,
                        r.medium,
                        r.campaign,
                        r.first_touch.landing_page,
                        planName(r.plan_key),
                    ]
                        .filter(Boolean)
                        .join(' ')
                }
                searchPlaceholder={t('table.search')}
                empty={
                    <p className="py-10 text-center text-sm text-muted-foreground">
                        {t('acquisition.empty')}
                    </p>
                }
                noMatch={
                    <p className="p-8 text-center text-sm text-muted-foreground">
                        {t('table.noMatch')}
                    </p>
                }
                columns={[
                    {
                        id: 'date',
                        header: t('acquisition.columns.date'),
                        sortValue: (r) => r.created_at,
                        cell: (r) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {formatDate(r.created_at)}
                            </span>
                        ),
                    },
                    {
                        id: 'company',
                        header: t('acquisition.columns.company'),
                        hideable: false,
                        sortValue: (r) => r.name,
                        cell: (r) => (
                            <Link
                                href={`/tenants/${r.tenant_id}`}
                                className="text-sm font-medium hover:underline"
                            >
                                {r.name}
                                <span className="block text-xs font-normal text-muted-foreground">
                                    {r.slug}
                                </span>
                            </Link>
                        ),
                    },
                    {
                        id: 'source',
                        header: t('acquisition.columns.source'),
                        sortValue: (r) => r.source,
                        cell: (r) =>
                            r.self_signup ? (
                                <span
                                    className="text-sm"
                                    data-testid="acq-source"
                                >
                                    {bucketLabel(t, r.source)}
                                </span>
                            ) : (
                                <Badge variant="outline">
                                    {t('acquisition.admin')}
                                </Badge>
                            ),
                    },
                    {
                        id: 'medium',
                        header: t('acquisition.columns.medium'),
                        sortValue: (r) => r.medium,
                        cell: (r) => (
                            <span className="text-sm">
                                {r.self_signup ? bucketLabel(t, r.medium) : '—'}
                            </span>
                        ),
                    },
                    {
                        id: 'campaign',
                        header: t('acquisition.columns.campaign'),
                        sortValue: (r) => r.campaign,
                        cell: (r) => (
                            <span
                                className="text-sm"
                                data-testid="acq-campaign"
                            >
                                {r.self_signup
                                    ? bucketLabel(t, r.campaign)
                                    : '—'}
                            </span>
                        ),
                    },
                    {
                        id: 'landing',
                        header: t('acquisition.columns.landing'),
                        defaultHidden: true,
                        sortValue: (r) => r.first_touch.landing_page ?? '',
                        cell: (r) => (
                            <span className="font-mono text-xs text-muted-foreground">
                                {r.first_touch.landing_page ?? '—'}
                            </span>
                        ),
                    },
                    {
                        id: 'last',
                        header: t('acquisition.columns.lastTouch'),
                        defaultHidden: true,
                        cell: (r) => (
                            <span className="text-xs text-muted-foreground">
                                {[
                                    r.last_touch.source ??
                                        r.last_touch.referrer,
                                    r.last_touch.medium,
                                    r.last_touch.campaign,
                                ]
                                    .filter(Boolean)
                                    .join(' / ') || '—'}
                            </span>
                        ),
                    },
                    {
                        id: 'plan',
                        header: t('acquisition.columns.plan'),
                        sortValue: (r) => planName(r.plan_key),
                        cell: (r) => (
                            <span className="text-sm">
                                {planName(r.plan_key)}
                                <span className="block text-xs text-muted-foreground">
                                    {t(
                                        `platform.tenants.subscription.${r.subscription_status}` as MessageKey,
                                    )}
                                </span>
                            </span>
                        ),
                    },
                    {
                        id: 'verified',
                        header: t('acquisition.columns.verified'),
                        sortValue: (r) => (r.verified_at ? 1 : 0),
                        cell: (r) =>
                            r.self_signup ? (
                                <Badge
                                    variant={
                                        r.verified_at ? 'secondary' : 'outline'
                                    }
                                >
                                    {r.verified_at
                                        ? t('acquisition.verifiedYes')
                                        : t('acquisition.verifiedNo')}
                                </Badge>
                            ) : (
                                '—'
                            ),
                    },
                    {
                        id: 'paying',
                        header: t('acquisition.columns.paying'),
                        sortValue: (r) => (r.paying ? 1 : 0),
                        cell: (r) => (
                            <Badge
                                variant={r.paying ? 'default' : 'outline'}
                                data-testid="acq-paying"
                            >
                                {r.paying
                                    ? t('acquisition.yes')
                                    : t('acquisition.no')}
                            </Badge>
                        ),
                    },
                ]}
            />
        </div>
    );
}

/** The report's own buckets in the panel's language; others are as reported. */
function bucketLabel(t: Translate, key: string): string {
    switch (key) {
        case '(admin)':
            return t('acquisition.admin');
        case '(direct)':
            return t('acquisition.direct');
        case '(none)':
            return t('acquisition.none');
    }
    return key;
}

function BucketCard({
    title,
    rows,
    testId,
}: {
    title: string;
    rows: Bucket[];
    testId: string;
}) {
    const t = useT();
    const pct = usePercent();
    return (
        <Card data-testid={testId}>
            <CardHeader className="pb-2">
                <CardTitle className="text-base">{title}</CardTitle>
            </CardHeader>
            <CardContent>
                {rows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">—</p>
                ) : (
                    <table className="w-full text-sm">
                        <thead className="text-xs text-muted-foreground">
                            <tr>
                                <th className="pb-1 text-left font-medium">
                                    {t('acquisition.bucket.key')}
                                </th>
                                <th className="pb-1 text-right font-medium">
                                    {t('acquisition.bucket.signups')}
                                </th>
                                <th className="pb-1 text-right font-medium">
                                    {t('acquisition.bucket.paying')}
                                </th>
                                <th className="pb-1 text-right font-medium">
                                    {t('acquisition.bucket.rate')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.slice(0, 10).map((b) => (
                                <tr key={b.key} className="border-t">
                                    <td
                                        className="max-w-40 truncate py-1.5"
                                        title={bucketLabel(t, b.key)}
                                    >
                                        {bucketLabel(t, b.key)}
                                    </td>
                                    <td className="py-1.5 text-right tabular-nums">
                                        {b.signups}
                                    </td>
                                    <td className="py-1.5 text-right tabular-nums">
                                        {b.paying}
                                    </td>
                                    <td className="py-1.5 text-right tabular-nums">
                                        {pct(b.paying, b.signups)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </CardContent>
        </Card>
    );
}
