'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download } from 'lucide-react';
import { useMoney } from '@/components/billing';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { Stat } from '../../billing-ui';
import { RangeBar, RankCard, useNum } from '../google-ui';

type Data = Schemas['PlatformGoogleConversions'];

export function ConversionsClient({
    data,
    last,
}: {
    data: Data;
    last: string;
}) {
    const t = useT();
    const num = useNum();
    const money = useMoney();
    const router = useRouter();
    const range = `from=${data.from}&to=${data.to}`;
    return (
        <div className="grid gap-6">
            <RangeBar
                path="/google/conversions"
                params={{ touch: data.touch }}
                from={data.from}
                to={data.to}
                last={last}
            >
                <Segmented
                    aria-label={t('google.conversions.touch.label')}
                    value={data.touch}
                    onValueChange={(v) =>
                        router.push(`/google/conversions?touch=${v}&${range}`)
                    }
                    options={(['last', 'first'] as const).map((v) => ({
                        value: v,
                        label: t(`google.conversions.touch.${v}`),
                    }))}
                />
            </RangeBar>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <Stat
                    label={t('google.conversions.signups')}
                    value={num(data.totals.signups)}
                    testId="conversions-signups"
                />
                <Stat
                    label={t('google.conversions.payments')}
                    value={num(data.totals.first_payments)}
                    testId="conversions-payments"
                />
                <div className="col-span-2 lg:col-span-1">
                    <Stat
                        label={t('google.conversions.value')}
                        value={money(data.totals.value)}
                        testId="conversions-value"
                    />
                </div>
            </div>
            <RankCard
                title={t('google.conversions.campaigns')}
                nameHeader={t('google.conversions.campaign')}
                rows={data.items}
                name={(r) => `${r.campaign} · ${r.source} / ${r.medium}`}
                label={(r) => (
                    <span className="grid">
                        <span className="truncate">
                            {r.campaign === '(none)'
                                ? t('google.conversions.noCampaign')
                                : r.campaign}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                            {r.source} / {r.medium}
                        </span>
                    </span>
                )}
                columns={[
                    {
                        id: 'signups',
                        header: t('google.conversions.signups'),
                        value: (r) => num(r.signups),
                    },
                    {
                        id: 'payments',
                        header: t('google.conversions.payments'),
                        value: (r) => num(r.first_payments),
                    },
                    {
                        id: 'value',
                        header: t('google.conversions.value'),
                        value: (r) => money(r.value),
                        wide: true,
                        className: 'w-36',
                    },
                ]}
                empty={t('google.conversions.empty')}
                note={t('google.conversions.note')}
                testId="google-conversions"
            />
            <div className="grid items-start gap-6 xl:grid-cols-2">
                <Card data-testid="google-ads-export">
                    <CardHeader>
                        <CardTitle className="text-sm">
                            {t('google.conversions.ads.title')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-4 text-sm">
                        <p className="text-muted-foreground">
                            {t('google.conversions.ads.description')}
                        </p>
                        <ul className="grid gap-3">
                            {data.exports.map((e) => (
                                <li
                                    key={e.kind}
                                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-3"
                                >
                                    <span className="grid gap-0.5">
                                        <span className="font-medium">
                                            {t(
                                                `google.conversions.ads.${e.kind}`,
                                                { count: num(e.rows) },
                                            )}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            {t('google.conversions.ads.name', {
                                                name: e.name,
                                            })}
                                        </span>
                                    </span>
                                    <Button
                                        asChild={e.rows > 0}
                                        variant="outline"
                                        size="sm"
                                        disabled={e.rows === 0}
                                    >
                                        {e.rows > 0 ? (
                                            <a
                                                href={`/bff/google/conversions?kind=${e.kind}&${range}`}
                                                download
                                                data-testid={`export-${e.kind}`}
                                            >
                                                <Download aria-hidden />
                                                {t(
                                                    'google.conversions.ads.download',
                                                )}
                                            </a>
                                        ) : (
                                            <>
                                                <Download aria-hidden />
                                                {t(
                                                    'google.conversions.ads.download',
                                                )}
                                            </>
                                        )}
                                    </Button>
                                </li>
                            ))}
                        </ul>
                        <p className="text-xs text-muted-foreground">
                            {t('google.conversions.ads.hint')}
                        </p>
                    </CardContent>
                </Card>
                <Card data-testid="google-signup-event">
                    <CardHeader>
                        <CardTitle className="text-sm">
                            {t('google.conversions.analytics.title')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3 text-sm">
                        <p>
                            {data.analytics_enabled
                                ? t('google.conversions.analytics.sent', {
                                      count: num(data.analytics_sent),
                                      total: num(data.totals.signups),
                                  })
                                : t('google.conversions.analytics.off')}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {t('google.conversions.analytics.hint')}
                        </p>
                        {!data.analytics_enabled && (
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="justify-self-start"
                            >
                                <Link href="/settings/google">
                                    {t('google.common.settings')}
                                </Link>
                            </Button>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
