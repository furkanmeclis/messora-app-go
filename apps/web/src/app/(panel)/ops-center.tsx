'use client';

import { groupMetaEvents } from '@/i18n/meta-texts.gen';
import { storedError } from '@/i18n/stored-errors';
import Link from 'next/link';
import { useTransition } from 'react';
import { AlertTriangle, Megaphone, Newspaper, PauseCircle } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { controlCampaignAction } from './campaigns/actions';
import { ResumeDialog } from './campaigns/[id]/engine';
import {
    CampaignProgress,
    CampaignStatusBadge,
    resendsWaiting,
    formatDuration,
    formatRate,
    isPaused,
    pauseReasonLabel,
    priorityLabel,
} from './campaigns/campaign-ui';
import type { OpsOverview } from './ops-actions';

// The two cards under the home's figures (home-client.tsx owns the state
// and the live updates): campaigns sending now, and Meta's news.

type OpsCampaign = Schemas['OpsCampaign'];

export type CampaignPerms = { pause: boolean; start: boolean };

function money(locale: string, micros: number, currency: string): string {
    const v = micros / 1_000_000;
    const fmt = (o: Intl.NumberFormatOptions = {}) =>
        new Intl.NumberFormat(locale, {
            maximumFractionDigits: 2,
            ...o,
        }).format(v);
    try {
        return currency ? fmt({ style: 'currency', currency }) : fmt();
    } catch {
        return `${fmt()} ${currency}`;
    }
}

function CardShell({
    id,
    icon: Icon,
    title,
    action,
    children,
    testId,
}: {
    id: string;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    action?: React.ReactNode;
    children: React.ReactNode;
    testId: string;
}) {
    return (
        <section
            aria-labelledby={id}
            className="flex min-w-0 flex-col overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
            data-testid={testId}
        >
            <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
                <h2
                    id={id}
                    className="flex min-w-0 items-center gap-2 font-medium"
                >
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{title}</span>
                </h2>
                {action}
            </div>
            {children}
        </section>
    );
}

function PauseButton({ id, onDone }: { id: string; onDone: () => void }) {
    const t = useT();
    const [pending, start] = useTransition();
    return (
        <Button
            size="sm"
            variant="outline"
            disabled={pending}
            data-testid="ops-pause"
            onClick={() =>
                start(async () => {
                    if (notify(await controlCampaignAction(id, 'pause'))) {
                        onDone();
                    }
                })
            }
        >
            <PauseCircle /> {t('overview.ops.campaigns.pause')}
        </Button>
    );
}

/** One campaign: name, state, progress, pace, and pause or resume. */
function CampaignRow({
    c,
    perms,
    timezone,
    onChanged,
}: {
    c: OpsCampaign;
    perms: CampaignPerms;
    timezone: string;
    onChanged: () => void;
}) {
    const t = useT();
    const uiLocale = useLocale();
    const numbers = useNumbers();
    const locale = intlLocale(uiLocale);
    const formatDateTime = useFormatDateTime();
    const note =
        c.paused_reason && isPaused(c.status)
            ? pauseReasonLabel(t, c.paused_reason)
            : c.status === 'scheduled' && c.scheduled_at
              ? t('overview.ops.campaigns.scheduledFor', {
                    at: formatDateTime(c.scheduled_at),
                })
              : null;
    const resends = resendsWaiting(c);
    const pace = [
        c.send_rate && !resends ? formatRate(t, numbers, c.send_rate) : null,
        c.eta_seconds != null && !resends
            ? t('overview.home.cards.left', {
                  time: formatDuration(t, c.eta_seconds),
              })
            : null,
        c.cost_micros > 0 ? money(locale, c.cost_micros, c.currency) : null,
    ].filter(Boolean);
    return (
        <li className="space-y-2 px-4 py-3" data-testid="ops-campaign-row">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <div className="min-w-0 flex-1 basis-40">
                    <Link
                        href={`/campaigns/${c.id}`}
                        className="block truncate font-medium hover:underline"
                    >
                        {c.name}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                        {[
                            c.display_phone_number,
                            priorityLabel(t, c.priority),
                            note,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </div>
                <CampaignStatusBadge status={c.status} resendsOnly={resends} />
            </div>
            <CampaignProgress
                counts={c.counts}
                total={c.total_recipients}
                compact
                nextRetryAt={c.progress?.next_retry_at}
                label={c.name}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
                    {pace.length > 0 && (
                        <span data-testid="ops-rate">{pace.join(' · ')}</span>
                    )}
                    {c.spam_errors > 0 ||
                    c.paused_reason === 'spam_protection' ? (
                        <Badge variant="destructive" data-testid="ops-spam">
                            <AlertTriangle />
                            {t('overview.ops.campaigns.spam', {
                                count: c.spam_errors,
                            })}
                        </Badge>
                    ) : c.last_error ? (
                        <span className="text-destructive">
                            {storedError(uiLocale, c.last_error)}
                        </span>
                    ) : null}
                </div>
                <div className="flex gap-2">
                    {perms.pause &&
                        (c.status === 'running' ||
                            c.status === 'scheduled') && (
                            <PauseButton id={c.id} onDone={onChanged} />
                        )}
                    {perms.start && isPaused(c.status) && (
                        <ResumeDialog
                            campaign={c}
                            timezone={timezone}
                            onResumed={onChanged}
                        />
                    )}
                </div>
            </div>
        </li>
    );
}

/** "Sending now": running, paused and scheduled campaigns, live. */
export function SendingNowCard({
    section,
    perms,
    timezone,
    onChanged,
}: {
    section: NonNullable<OpsOverview['campaigns']>;
    perms: CampaignPerms;
    timezone: string;
    onChanged: () => void;
}) {
    const t = useT();
    return (
        <CardShell
            id="home-sending"
            icon={Megaphone}
            title={t('overview.home.cards.sending')}
            testId="home-sending"
            action={
                <Button asChild size="sm" variant="ghost">
                    <Link href="/campaigns">
                        {t('overview.ops.campaigns.all')}
                    </Link>
                </Button>
            }
        >
            {section.active.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                    {t('overview.ops.campaigns.empty')}
                </p>
            ) : (
                <ul className="divide-y">
                    {section.active.map((c) => (
                        <CampaignRow
                            key={c.id}
                            c={c}
                            perms={perms}
                            timezone={timezone}
                            onChanged={onChanged}
                        />
                    ))}
                </ul>
            )}
        </CardShell>
    );
}

/**
 * "News from Meta": what Meta reported in the last 7 days that is good news
 * or for information (an approved template, a raised limit). Its problems
 * are rows of the list above.
 */
export function MetaNewsCard({
    alerts,
}: {
    alerts: NonNullable<OpsOverview['alerts']>;
}) {
    const t = useT();
    const uiLocale = useLocale();
    const formatDateTime = useFormatDateTime();
    const news = groupMetaEvents(uiLocale, alerts.events).filter(
        (g) => g.text.tone === 'info' || g.text.tone === 'success',
    );
    return (
        <CardShell
            id="home-news"
            icon={Newspaper}
            title={t('overview.home.cards.news')}
            testId="ops-meta-news"
        >
            {news.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                    {t('overview.home.cards.newsEmpty')}
                </p>
            ) : (
                <ul className="divide-y">
                    {news.map((g) => (
                        <li key={g.key} className="flex gap-3 px-4 py-3">
                            <span
                                aria-hidden
                                className={cn(
                                    'mt-2 size-2 shrink-0 rounded-full',
                                    g.text.tone === 'success'
                                        ? 'bg-success'
                                        : 'bg-primary/60',
                                )}
                            />
                            <div className="min-w-0">
                                <p className="break-words">{g.text.title}</p>
                                <p className="text-xs break-words text-muted-foreground">
                                    {[
                                        g.text.body,
                                        g.source,
                                        g.count > 1 &&
                                            t('overview.home.cards.times', {
                                                count: g.count,
                                            }),
                                        formatDateTime(g.at),
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </p>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </CardShell>
    );
}
