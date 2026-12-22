'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AttentionList } from '@/components/attention-list';
import {
    RESYNCED,
    useRealtimeChannel,
    useRealtimeEvents,
    useRealtimeState,
    type RealtimeEvent,
} from '@/components/realtime';
import { TrendFigure } from '@/components/trend-figure';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import {
    figureView,
    homeFigures,
    homeRows,
    summaryClause,
    waitingCount,
    type HomeContext,
} from '@/lib/home';
import type { Schemas } from '@/lib/types';
import { formatDuration } from './campaigns/campaign-ui';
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
    connected: 'overview.live.connected',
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
    /** Today, written out ("Tuesday 22 December"). */
    date: string;
    mfaEnabled: boolean;
    setupCompleted: boolean | null;
    /** No templates yet and the user may create them. */
    sectorEligible: boolean;
    can: HomeContext['can'];
    perms: CampaignPerms;
};

/**
 * The workspace home: a heading that says how many things wait, the ranked
 * list of them, four trend figures, then campaigns sending now and Meta's
 * news. It starts from the server's overview and stays current without
 * polling: campaign events update rows in place, inbox events and the
 * ops.updated hints on system:ops re-read only the section that changed
 * (grouped within a second), and a re-sync re-reads all.
 */
export function HomeClient(props: HomeProps) {
    const { timezone } = props;
    const t = useT();
    const locale = useLocale();
    const numbers = useNumbers();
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

    useRealtimeEvents((channel, e) => {
        if (e.type === RESYNCED) {
            lastPulse.current = Date.now();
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
            // The weekly figures move slowly: at most once a minute.
            if (
                e.type === 'message.created' &&
                Date.now() - lastPulse.current > 60_000
            ) {
                lastPulse.current = Date.now();
                sections.push('pulse');
            }
            refetch(...sections);
        }
    });

    const showSector = props.sectorEligible && !sectorDismissed;
    const rows = useMemo(
        () =>
            homeRows(
                data,
                {
                    mfaEnabled: props.mfaEnabled,
                    setupCompleted: props.setupCompleted,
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
            showSector,
            now,
            props.can,
            t,
            locale,
        ],
    );
    const waiting = waitingCount(rows);
    const summary = summaryClause(data, t, now);
    const figures = homeFigures(data.pulse);
    const empty =
        !data.campaigns &&
        !data.conversations &&
        !data.automations &&
        !data.alerts;

    return (
        <div className="space-y-8" data-testid="ops-center">
            <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1 basis-72">
                    <p className="text-sm text-muted-foreground">
                        {props.date}
                    </p>
                    <h1
                        className="mt-1 text-2xl font-semibold tracking-tight break-words"
                        data-testid="home-heading"
                    >
                        {waiting > 0
                            ? t('overview.home.heading.waiting', {
                                  greeting: props.greeting,
                                  count: waiting,
                              })
                            : t('overview.home.heading.calm', {
                                  greeting: props.greeting,
                              })}
                    </h1>
                    {summary && (
                        <p
                            className="mt-1 text-muted-foreground"
                            data-testid="home-summary"
                        >
                            {summary}
                        </p>
                    )}
                </div>
                <Badge
                    variant={
                        state === 'disconnected' ? 'destructive' : 'secondary'
                    }
                    aria-live="polite"
                    data-testid="realtime-state"
                >
                    {t(STATE_LABEL[state])}
                </Badge>
            </header>

            {failed && (
                <Alert variant="destructive">
                    <AlertDescription>
                        {t('overview.ops.loadFailed', { message: failed })}
                    </AlertDescription>
                </Alert>
            )}

            <AttentionList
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

            {figures.length > 0 && (
                <section aria-labelledby="home-figures" className="space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <h2 id="home-figures" className="font-medium">
                            {t('overview.home.figures.title')}
                        </h2>
                        <span className="text-xs text-muted-foreground">
                            {t('overview.home.figures.compare')}
                        </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {figures.map((f) => (
                            <TrendFigure
                                key={f.key}
                                id={f.key}
                                label={t(`overview.home.figures.${f.key}`)}
                                {...figureView(f, t, numbers, (sec) =>
                                    formatDuration(t, sec),
                                )}
                            />
                        ))}
                    </div>
                </section>
            )}

            {(data.campaigns || data.alerts) && (
                <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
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
