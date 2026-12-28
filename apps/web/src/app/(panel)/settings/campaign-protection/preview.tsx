'use client';

import Link from 'next/link';
import {
    CircleCheck,
    OctagonAlert,
    TriangleAlert,
    type LucideIcon,
} from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useNumbers, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { pct, ruleText } from '../../campaigns/protection-text';

export type Preview = Schemas['CampaignProtectionPreview'];

/** What the settings on screen would have done to the latest campaigns. */
export function PreviewCard({
    preview,
    stale,
    error,
    pending,
    onRun,
}: {
    preview?: Preview;
    /** The settings changed after this preview. */
    stale: boolean;
    error: string | null;
    pending: boolean;
    onRun: () => void;
}) {
    const t = useT();
    return (
        <Card data-testid="protection-preview">
            <CardHeader>
                <CardTitle>{t('analytics.settings.preview.title')}</CardTitle>
                <CardDescription>
                    {t('analytics.settings.preview.hint')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={pending}
                        onClick={onRun}
                        data-testid="protection-preview-run"
                    >
                        {pending && <Spinner />}
                        {t('analytics.settings.preview.run')}
                    </Button>
                    {stale && (
                        <p className="text-sm text-muted-foreground">
                            {t('analytics.settings.preview.changed')}
                        </p>
                    )}
                </div>
                {error && (
                    <Alert variant="destructive">
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}
                {preview &&
                    (preview.campaigns.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('analytics.settings.preview.empty')}
                        </p>
                    ) : (
                        <ul
                            className={cn(
                                'divide-y rounded-xl border',
                                (stale || pending) && 'opacity-60',
                            )}
                        >
                            {preview.campaigns.map((c) => (
                                <PreviewRow key={c.campaign_id} c={c} />
                            ))}
                        </ul>
                    ))}
            </CardContent>
        </Card>
    );
}

function PreviewRow({ c }: { c: Preview['campaigns'][number] }) {
    const t = useT();
    const numbers = useNumbers();
    const formatDateTime = useFormatDateTime();
    const outcome = c.would_stop ? 'stop' : c.would_warn ? 'warn' : 'none';
    const [Icon, tone, label]: [LucideIcon, string, string] = {
        stop: [
            OctagonAlert,
            c.severity === 'warning' ? 'text-warning' : 'text-destructive',
            t('analytics.settings.preview.wouldStop'),
        ] as [LucideIcon, string, string],
        warn: [
            TriangleAlert,
            'text-warning',
            t('analytics.settings.preview.wouldWarn'),
        ] as [LucideIcon, string, string],
        none: [
            CircleCheck,
            'text-success',
            t('analytics.settings.preview.wouldNot'),
        ] as [LucideIcon, string, string],
    }[outcome];
    return (
        <li
            className="space-y-1 p-3 text-sm"
            data-testid="protection-preview-row"
            data-outcome={outcome}
        >
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <Link
                    href={`/campaigns/${c.campaign_id}`}
                    className="min-w-0 font-medium break-words hover:underline"
                >
                    {c.name}
                </Link>
                <span className="flex items-center gap-1.5 font-medium">
                    <Icon aria-hidden className={cn('size-4 shrink-0', tone)} />
                    {label}
                </span>
            </div>
            {c.would_stop && (
                <p>
                    {ruleText(t, numbers, { ...c.detail, rule: c.rule })}{' '}
                    {c.stop_at &&
                        t('analytics.settings.preview.stopAt', {
                            attempts: numbers.number(c.after_attempts),
                            date: formatDateTime(c.stop_at),
                        })}
                </p>
            )}
            <p className="text-xs text-muted-foreground">
                {t('analytics.settings.preview.peaks', {
                    deferred: pct(numbers, c.peak_deferred_pct),
                    optOut: pct(numbers, c.peak_opt_out_pct),
                })}
                {c.real_stops > 0 && (
                    <>
                        {' · '}
                        {t('analytics.settings.preview.real', {
                            count: c.real_stops,
                        })}
                    </>
                )}
                {c.partial && <> · {t('analytics.settings.preview.partial')}</>}
            </p>
        </li>
    );
}
