'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AttentionList } from '@/components/attention-list';
import {
    RESYNCED,
    useRealtimeChannel,
    useRealtimeEvents,
    useRealtimeState,
    type RealtimeEvent,
} from '@/components/realtime';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { useLocale, useT } from '@/i18n/client';
import { readPeriod, writePeriod } from '@/lib/dashboard';
import {
    homeRows,
    longDate,
    summaryClause,
    waitingCount,
    type HomeContext,
} from '@/lib/home';
import type { FirstStepsState } from '@/lib/first-steps';
import { utcToZoned } from '@/lib/timezone';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { FirstSteps } from './first-steps';
import {
    CampaignsCard,
    FigureStrip,
    NumbersCard,
    PeopleCard,
    PeriodBar,
    PeriodLine,
    TrendCard,
} from './home-dashboard';
import {
    loadOpsAction,
    type OpsOverview,
    type OpsSection,
} from './ops-actions';
import { MetaNewsCard, SendingNowCard, type CampaignPerms } from './ops-center';
import { useSectorDismissed } from './sector-row';

type OpsCampaign = Schemas['OpsCampaign'];

const SECTIONS: OpsSection[] = [
    'campaigns',
    'conversations',
    'automations',
    'alerts',
    'pulse',
];

const STATE_LABEL = {
    connecting: 'overview.live.connecting',
    disconnected: 'overview.live.disconnected',
} as const;

/**
 * The current time, starting from the server's so both render the same
 * waiting times, then ticking every 30 s.
 */
function useNow(start: number): number {
    const [now, setNow] = useState(start);
    useEffect(() => {
        const tick = () => setNow(Date.now());
        const first = setTimeout(tick, 0);
        const id = setInterval(tick, 30_000);
        return () => {
            clearTimeout(first);
            clearInterval(id);
        };
    }, []);
    return now;
}

/**
 * Applies a campaign event (campaign.updated / campaign.progress) to the
 * list; returns whether the section must be read again (a new campaign or
 * a change of state, which moves the counts by state).
 */
function applyCampaign(
    list: OpsCampaign[],
    e: RealtimeEvent,
): { list: OpsCampaign[]; refetch: boolean } {
    const id = typeof e.campaign_id === 'string' ? e.campaign_id : '';
    const i = list.findIndex((c) => c.id === id);
    if (i < 0) return { list, refetch: true };
    const prev = list[i]!;
    const status = (e.status as OpsCampaign['status']) ?? prev.status;
    const next: OpsCampaign = {
        ...prev,
        status,
        counts: (e.counts as Record<string, number>) ?? prev.counts,
        send_rate: (e.rate as number | undefined) ?? prev.send_rate,
        eta_seconds:
            status === 'running'
                ? ((e.eta_seconds as number | undefined) ?? prev.eta_seconds)
                : null,
        paused_reason: (e.paused_reason as string | undefined) ?? null,
        resume_at: (e.resume_at as string | undefined) ?? null,
    };
    const counts = next.counts;
    next.cost_micros = counts.a_cost_micros ?? prev.cost_micros;
    next.spam_errors =
        (counts.a_err_131048 ?? 0) +
        (counts.a_err_131049 ?? 0) +
        (counts.a_err_131050 ?? 0);
    const out = list.slice();
    out[i] = next;
    return { list: out, refetch: status !== prev.status };
}

export type HomeProps = {
    initial: OpsOverview;
    /** The server's clock when it rendered (the first waiting times). */
    renderedAt: number;
    timezone: string;
    tenantId: string;
    /** "Good morning, Ari", by the user's local hour. */
    greeting: string;
    mfaEnabled: boolean;
    /** For the owner while the trial runs. */
    trialEndsAt: string | null;
    setupCompleted: boolean | null;
    /** The first steps of a new company; null when there are none left. */
    start: FirstStepsState | null;
    /** No templates yet and the user may create them. */
    sectorEligible: boolean;
    can: HomeContext['can'];
    perms: CampaignPerms;
    /** Which figures the user may read. */
    figures: { conversations: boolean; campaigns: boolean };
};

/**
 * The workspace home: a heading that says how many things wait, the figures
 * of a period the user picks (kept in the address) against the one before,
 * what waits, then campaigns sending now and Meta's news. The figures load
 * card by card (home-dashboard.tsx). The rest starts from the server's overview and stays current without
 * polling: campaign events update rows in place, inbox events and the
 * ops.updated hints on system:ops re-read only the section that changed
 * (grouped within a second), and a re-sync re-reads all.
 */
export function HomeClient(props: HomeProps) {
    const { timezone } = props;
    const t = useT();
    const locale = useLocale();
    const state = useRealtimeState();
    const now = useNow(props.renderedAt);
    const [data, setData] = useState<OpsOverview>(props.initial);
    const [failed, setFailed] = useState<string | null>(null);
    const [sectorDismissed, dismissSector] = useSectorDismissed(props.tenantId);
    useRealtimeChannel('system:ops');

    // Sections waiting to be read again, and a timer grouping bursts.
    const pending = useRef(new Set<OpsSection>());
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const lastPulse = useRef(0);
    const [revision, setRevision] = useState(0);
    const flush = useCallback(async () => {
        const sections = [...pending.current];
        pending.current.clear();
        if (!sections.length) return;
        const r = await loadOpsAction(sections, timezone);
        if (!r.ok) {
            setFailed(r.message);
            return;
        }
        setFailed(null);
        setData((d) => {
            const next = { ...d, generated_at: r.data.generated_at };
            for (const s of sections) {
                (next as Record<string, unknown>)[s] = r.data[s];
            }
            return next;
        });
    }, [timezone]);
    const refetch = useCallback(
        (...sections: OpsSection[]) => {
            for (const s of sections) pending.current.add(s);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => void flush(), 800);
        },
        [flush],
    );
    useEffect(() => () => clearTimeout(timer.current), []);

    const router = useRouter();
    useRealtimeEvents((channel, e) => {
        // The first message: the steps and the figures change together.
        if (props.start?.empty && e.type === 'message.created')
            router.refresh();
        if (e.type === RESYNCED) {
            lastPulse.current = Date.now();
            setRevision((n) => n + 1);
            // pulse too: it is left out while there is nothing to measure.
            refetch(
                ...SECTIONS.filter(
                    (s) => s === 'pulse' || data[s] !== undefined,
                ),
            );
            return;
        }
        if (e.type === 'ops.updated') {
            const s = e.section as OpsSection;
            if (SECTIONS.includes(s) && data[s] !== undefined) refetch(s);
            return;
        }
        if (
            (e.type === 'campaign.updated' || e.type === 'campaign.progress') &&
            channel === 'campaign:all' &&
            data.campaigns
        ) {
            // Applied to the latest state: events of one burst all land.
            setData((d) => {
                if (!d.campaigns) return d;
                const { list } = applyCampaign(d.campaigns.active, e);
                return list === d.campaigns.active
                    ? d
                    : { ...d, campaigns: { ...d.campaigns, active: list } };
            });
            if (applyCampaign(data.campaigns.active, e).refetch) {
                refetch('campaigns');
            }
            return;
        }
        const inbox =
            channel.startsWith('inbox:') || channel.startsWith('personal:');
        if (
            inbox &&
            data.conversations &&
            (e.type === 'conversation.updated' ||
                e.type === 'conversation.handoff' ||
                e.type === 'message.created' ||
                e.type === 'notification.created')
        ) {
            const sections: OpsSection[] = ['conversations'];
            // The figures move slowly: at most once a minute.
            if (
                e.type === 'message.created' &&
                Date.now() - lastPulse.current > 60_000
            ) {
                lastPulse.current = Date.now();
                sections.push('pulse');
                setRevision((n) => n + 1);
            }
            refetch(...sections);
        }
    });

    // Nothing to measure yet: the first steps stand in for the figures.
    const fresh = props.start?.empty === true;
    const showSector = !props.start && props.sectorEligible && !sectorDismissed;
    const rows = useMemo(
        () =>
            homeRows(
                data,
                {
                    // The first steps say what comes next; the rest can wait.
                    mfaEnabled: props.mfaEnabled || fresh,
                    setupCompleted: props.start ? null : props.setupCompleted,
                    showSector,
                    now,
                    can: props.can,
                },
                t,
                locale,
            ),
        [
            data,
            props.mfaEnabled,
            props.setupCompleted,
            props.start,
            fresh,
            showSector,
            now,
            props.can,
            t,
            locale,
        ],
    );
    const waiting = waitingCount(rows);
    const trialEnds = props.trialEndsAt;
    const summary = summaryClause(data, t, now);
    const params = useSearchParams();
    const today = utcToZoned(new Date(now), timezone).slice(0, 10);
    const period = readPeriod(new URLSearchParams(params), today);
    const query = {
        period,
        timezone,
        // A period that is over does not change any more.
        revision: period.to === today ? revision : 0,
    };
    const conversations = props.figures.conversations && !fresh;
    const campaigns = props.figures.campaigns && !fresh;
    const empty =
        !data.campaigns &&
        !data.conversations &&
        !data.automations &&
        !data.alerts;

    return (
        <div className="@container space-y-4" data-testid="ops-center">
            <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-1">
                <div className="min-w-0 flex-1 basis-72">
                    <h1
                        className="text-2xl font-semibold tracking-tight break-words"
                        data-testid="home-heading"
                    >
                        {waiting > 0
                            ? t('overview.home.heading.waiting', {
                                  greeting: props.greeting,
                                  count: waiting,
                              })
                            : props.start
                              ? props.greeting
                              : t('overview.home.heading.calm', {
                                    greeting: props.greeting,
                                })}
                    </h1>
                    {trialEnds && (
                        <p
                            className="mt-1 text-muted-foreground"
                            data-testid="home-trial"
                        >
                            {t('overview.home.start.trial', {
                                date: longDate(trialEnds, locale),
                            })}{' '}
                            <Link
                                href="/settings/plan"
                                className="text-primary underline underline-offset-2"
                            >
                                {t('overview.home.start.trialLink')}
                            </Link>
                        </p>
                    )}
                    {summary && (
                        <p
                            className="mt-1 text-muted-foreground"
                            data-testid="home-summary"
                        >
                            <Link
                                href={summary.href}
                                className="underline-offset-2 hover:text-foreground hover:underline"
                            >
                                {summary.text}
                            </Link>
                        </p>
                    )}
                    {(conversations || campaigns) && (
                        <PeriodLine period={period} />
                    )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    {state !== 'connected' && (
                        <Badge
                            variant={
                                state === 'disconnected'
                                    ? 'destructive'
                                    : 'secondary'
                            }
                            aria-live="polite"
                            data-testid="realtime-state"
                        >
                            {t(STATE_LABEL[state])}
                        </Badge>
                    )}
                    {(conversations || campaigns) && (
                        <PeriodBar
                            period={period}
                            today={today}
                            onChange={(p) => {
                                const q = writePeriod(
                                    new URLSearchParams(params),
                                    p,
                                ).toString();
                                window.history.replaceState(
                                    null,
                                    '',
                                    q ? `?${q}` : window.location.pathname,
                                );
                            }}
                        />
                    )}
                </div>
            </header>

            {failed && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {t('overview.ops.loadFailed', { message: failed })}
                    </AlertDescription>
                </Alert>
            )}

            {props.start && (
                <FirstSteps state={props.start} tenantId={props.tenantId} />
            )}

            {(conversations || campaigns) && <FigureStrip {...query} />}

            {(!fresh || rows.length > 0) && (
                <div className="grid gap-4 @3xl:grid-cols-2 @5xl:grid-cols-3 [&>*]:min-w-0">
                    {conversations && (
                        <TrendCard {...query} className="@3xl:col-span-2" />
                    )}
                    <div
                        className={cn(
                            'order-first grid',
                            conversations
                                ? '@3xl:order-none @3xl:col-span-2 @5xl:col-span-1'
                                : '@3xl:col-span-2 @5xl:col-span-3',
                        )}
                    >
                        <AttentionList
                            card
                            rows={rows}
                            title={t('overview.home.list.title')}
                            emptyTitle={t('overview.home.list.emptyTitle')}
                            emptyBody={
                                empty
                                    ? t('overview.ops.nothingToShow')
                                    : t('overview.home.list.emptyBody')
                            }
                            dismiss={{
                                keys: ['sector'],
                                label: t('overview.home.list.dismiss'),
                                onDismiss: dismissSector,
                            }}
                        />
                    </div>
                    {conversations && <NumbersCard {...query} />}
                    {conversations && <PeopleCard {...query} />}
                    {campaigns && <CampaignsCard {...query} />}
                </div>
            )}

            {!fresh && (data.campaigns || data.alerts) && (
                <div className="grid gap-4 @3xl:grid-cols-2 [&>*]:min-w-0">
                    {data.campaigns && (
                        <SendingNowCard
                            section={data.campaigns}
                            perms={props.perms}
                            timezone={timezone}
                            onChanged={() => refetch('campaigns')}
                        />
                    )}
                    {data.alerts && <MetaNewsCard alerts={data.alerts} />}
                </div>
            )}
        </div>
    );
}
