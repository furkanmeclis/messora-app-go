'use client';

import { intlLocale } from '@/i18n/config';
import { storedError } from '@/i18n/stored-errors';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    AlertTriangle,
    ArrowLeft,
    CalendarClock,
    CalendarX,
    HelpCircle,
    Pause,
    Pencil,
    Play,
    Square,
    Trash2,
} from 'lucide-react';
import { newIdempotencyKey, notify } from '@/components/notify';
import { useRealtimeEvents, useRealtimeState } from '@/components/realtime';
import { useReauth } from '@/components/reauth';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useFormatDateTime } from '@/components/display-preferences';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import type { Translate } from '@/i18n/translate';
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { suggestedStart } from '@/lib/campaign-start';
import { formatInZone } from '@/lib/timezone';
import { shapeOf, valuesFromParams } from '@/lib/templates';
import type {
    ActionResult,
    Campaign,
    CampaignEventItem,
    Schemas,
    Template,
} from '@/lib/types';
import {
    controlCampaignAction,
    deleteCampaignAction,
    loadCampaignButtons,
    startCampaignAction,
} from '../actions';
import {
    audienceLabel,
    CampaignProgress,
    CampaignStatusBadge,
    resendsWaiting,
    summarize,
    isPaused,
    pauseReasonLabel,
} from '../campaign-ui';
import type { CampaignPause } from '../actions';
import type { CampaignLabel } from '../compare-actions';
import { CampaignLabels } from '../labels';
import {
    EngineSummary,
    EndNotice,
    PauseHistory,
    PauseNotice,
    ResumeDialog,
} from './engine';
import { CampaignTest } from '../campaign-test';
import { ResendPlanCard } from '../resend-plan';
import { categoryRefusal, type CategoryRefusal } from '@/lib/campaign-category';
import { CategoryConfirm } from '../category';
import { forecastCategory, StartFacts, useForecast } from '../forecast';
import { ApiCreatedBadge, SuggestedStart } from '../suggested-start';
import type { CampaignHealth } from '../analytics-actions';
import { CampaignAnalysis } from './analysis';
import { toneOf } from './analysis-parts';
import {
    ButtonQuestion,
    ButtonResults,
    needsAnswer,
    useButtons,
} from '../buttons';
import { DeferredWarning } from './health';
import { RecipientsPanel } from './recipients-panel';

type Perms = { edit: boolean; start: boolean; pause: boolean; del: boolean };

export function CampaignDashboard({
    template,
    campaign,
    events,
    sender,
    timezone,
    perms,
    pauses,
    labels,
    names,
    offer,
    buttons,
}: {
    /** The template's buttons, with the taps so far. */
    buttons?: Schemas['CampaignButtons'];
    /** The workspace's campaign labels to choose from. */
    labels: CampaignLabel[];
    /** Names of the audience's segment, group, tag or campaign by id. */
    names: Record<string, string>;
    /** The linked offer's title. */
    offer?: string;
    /** The message of a campaign that has not started. */
    template?: Template;
    campaign: Campaign;
    pauses: CampaignPause[];
    events: CampaignEventItem[];
    sender?: string;
    timezone: string;
    perms: Perms;
}) {
    const t = useT();
    const uiLocale = useLocale();
    const formatDateTime = useFormatDateTime();
    const router = useRouter();
    const rt = useRealtimeState();
    // Counts and status straight from realtime events, until the next
    // server render brings the full campaign again.
    const [live, setLive] = useState<Partial<
        Pick<
            Campaign,
            | 'status'
            | 'counts'
            | 'progress'
            | 'send_rate'
            | 'eta_seconds'
            | 'paused_reason'
            | 'resume_at'
        >
    > | null>(null);
    const [prev, setPrev] = useState(campaign);
    if (prev !== campaign) {
        setPrev(campaign);
        setLive(null);
    }
    const c = { ...campaign, ...(live ?? {}) };
    const [health, setHealth] = useState<CampaignHealth | null>(null);
    // Counts the requests to list the people who did not get it.
    const [notSent, setNotSent] = useState(0);
    const [show, setShow] = useState('never_sent');
    const showRecipients = (status: string) => {
        setShow(status);
        setNotSent((n) => n + 1);
        document
            .getElementById('campaign-recipients')
            ?.scrollIntoView({ behavior: 'smooth' });
    };
    const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
        undefined,
    );
    useEffect(() => () => clearTimeout(refreshTimer.current), []);

    // campaign.updated (state changes) and campaign.progress (live counters,
    // rate and ETA, at most every two seconds) are published to campaign:all
    // and campaign:<id> with the same payload; the panel already listens on
    // campaign:all.
    useRealtimeEvents((channel, e) => {
        if (
            (e.type !== 'campaign.updated' && e.type !== 'campaign.progress') ||
            e.campaign_id !== campaign.id ||
            (channel !== 'campaign:all' &&
                channel !== `campaign:${campaign.id}`)
        ) {
            return;
        }
        const status =
            typeof e.status === 'string'
                ? (e.status as Campaign['status'])
                : c.status;
        const counts =
            e.counts && typeof e.counts === 'object'
                ? (e.counts as Record<string, number>)
                : c.counts;
        const num = (v: unknown) => (typeof v === 'number' ? v : null);
        const str = (v: unknown) => (typeof v === 'string' ? v : null);
        setLive({
            status,
            counts,
            progress:
                e.progress && typeof e.progress === 'object'
                    ? (e.progress as Campaign['progress'])
                    : c.progress,
            send_rate: num(e.rate) ?? c.send_rate,
            eta_seconds: num(e.eta_seconds),
            paused_reason: str(e.paused_reason),
            resume_at: str(e.resume_at),
        });
        // A new state means new log entries and timestamps: re-read them.
        if (status !== c.status) {
            clearTimeout(refreshTimer.current);
            refreshTimer.current = setTimeout(() => router.refresh(), 300);
        }
    });

    const s = summarize(c.counts, c.total_recipients);
    const notStarted = c.status === 'draft' || c.status === 'scheduled';
    const suggested = suggestedStart(c);

    return (
        <div className="space-y-6">
            <div>
                <Link
                    href="/campaigns"
                    className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="size-4" /> {t('nav.campaigns')}
                </Link>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl font-semibold tracking-tight">
                            {c.name}
                        </h1>
                        <CampaignStatusBadge
                            status={c.status}
                            resendsOnly={resendsWaiting(c)}
                        />
                        <ApiCreatedBadge campaign={c} withKey />
                    </div>
                    <p className="text-sm text-muted-foreground">
                        <span className="font-mono">
                            {c.template_name} ({c.template_language})
                        </span>
                        {' · '}
                        {audienceLabel(t, c.audience, names)}
                        {offer &&
                            ` · ${t('campaigns.dashboard.offer', { title: offer })}`}
                        {sender
                            ? ` · ${t('campaigns.dashboard.from', { sender })}`
                            : ''}
                    </p>
                    <CampaignLabels
                        campaignId={c.id}
                        own={c.labels}
                        labels={labels}
                        canEdit={perms.edit}
                    />
                </div>
                <Controls campaign={c} perms={perms} timezone={timezone} />
            </div>

            {suggested && (
                <SuggestedStart suggested={suggested} timezone={timezone} />
            )}
            <PauseNotice campaign={c} pauses={pauses} health={health} />
            {health && ['running', 'paused_limit'].includes(c.status) && (
                <DeferredWarning health={health} />
            )}
            <EndNotice
                campaign={c}
                onShow={() => showRecipients('never_sent')}
            />
            <ResendPlanCard
                campaign={c}
                timezone={timezone}
                canChange={perms.start}
            />

            {c.last_error && (
                <Alert variant="destructive">
                    <AlertTriangle />
                    <AlertTitle>
                        {isPaused(c.status)
                            ? t('campaigns.dashboard.pausedAutomatically')
                            : t('campaigns.dashboard.lastError')}
                    </AlertTitle>
                    <AlertDescription>
                        {storedError(uiLocale, c.last_error)}
                    </AlertDescription>
                </Alert>
            )}

            <Card>
                <CardHeader>
                    <CardTitle>{t('campaigns.dashboard.progress')}</CardTitle>
                    <CardDescription>
                        {c.status === 'scheduled' && c.scheduled_at
                            ? t('campaigns.dashboard.startsAt', {
                                  date: formatInZone(
                                      c.scheduled_at,
                                      timezone,
                                      intlLocale(uiLocale),
                                  ),
                              })
                            : notStarted
                              ? t('campaigns.dashboard.collectedOnStart')
                              : c.finished_at
                                ? t('campaigns.dashboard.finishedAt', {
                                      date: formatDateTime(c.finished_at),
                                  })
                                : c.started_at
                                  ? t('campaigns.dashboard.startedAt', {
                                        date: formatDateTime(c.started_at),
                                    })
                                  : t('campaigns.dashboard.collecting')}
                        {/* The connection, only where figures move. */}
                        {(c.status === 'running' ||
                            c.status === 'preparing') && (
                            <span data-testid="realtime-state">
                                {' · '}
                                {rt === 'connected'
                                    ? t('campaigns.dashboard.live')
                                    : rt === 'connecting'
                                      ? t('campaigns.dashboard.connecting')
                                      : t('campaigns.dashboard.offline')}
                            </span>
                        )}
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {notStarted ? (
                        <>
                            <EngineSummary
                                campaign={c}
                                canChange={perms.start}
                            />
                            <PlannedMessage
                                campaign={c}
                                template={template}
                                canTest={perms.start}
                            />
                        </>
                    ) : (
                        <>
                            <EngineSummary
                                campaign={c}
                                canChange={perms.start}
                            />
                            <CampaignProgress
                                counts={c.counts}
                                total={c.total_recipients}
                                nextRetryAt={c.progress?.next_retry_at}
                                label={t(
                                    'campaigns.dashboard.campaignProgress',
                                )}
                            />
                            <dl
                                className="flex flex-wrap gap-px overflow-hidden rounded-xl border bg-border"
                                data-testid="campaign-counts"
                            >
                                <Stat id="recipients" value={s.recipients} />
                                <Stat id="skipped" value={s.skipped} />
                                <Stat id="waiting" value={s.waiting} />
                                <Stat id="sent" value={s.sent} />
                                <Stat id="delivered" value={s.delivered} />
                                <Stat id="read" value={s.read} />
                                <Stat id="failed" value={s.failed} tone="bad" />
                                {/* States that need no place while nobody is in
                            them. */}
                                <Stat
                                    optional
                                    id="sending"
                                    value={s.inFlight}
                                    help={t('campaigns.dashboard.sendingHelp')}
                                />
                                <Stat
                                    optional
                                    id="unknown"
                                    value={s.unknown}
                                    tone="warn"
                                    help={t('campaigns.dashboard.unknownHelp')}
                                />
                                <Stat
                                    optional
                                    id="held"
                                    value={s.held}
                                    help={t('campaigns.dashboard.heldHelp')}
                                />
                                <Stat
                                    optional
                                    id="deferred"
                                    value={s.deferred}
                                    tone="warn"
                                    help={t('campaigns.dashboard.deferredHelp')}
                                />
                                <Stat
                                    optional
                                    id="cancelled"
                                    value={s.cancelled}
                                />
                            </dl>
                        </>
                    )}
                    <p className="text-xs text-muted-foreground">
                        {s.failed > 0 &&
                            `${t('campaigns.dashboard.sentNote')} `}
                        {t('campaigns.list.created', {
                            date: formatDateTime(c.created_at),
                        })}
                        {c.window_size > 0 &&
                            ` · ${t('campaigns.dashboard.window', { size: c.window_size })}`}
                    </p>
                </CardContent>
            </Card>

            {!notStarted && (
                <CampaignAnalysis
                    campaign={c}
                    counts={c.counts}
                    perms={{ edit: perms.edit, start: perms.start }}
                    onHealth={setHealth}
                />
            )}

            {!notStarted && buttons && <ButtonResults data={buttons} />}

            {!notStarted && (
                <section
                    className="min-w-0 space-y-3"
                    aria-labelledby="campaign-recipients"
                >
                    <div className="flex flex-wrap items-end justify-between gap-2">
                        <div>
                            <h2
                                id="campaign-recipients"
                                className="text-lg font-semibold tracking-tight"
                            >
                                {t('campaigns.dashboard.recipients')}
                            </h2>
                            <p className="text-sm text-muted-foreground">
                                {t('campaigns.dashboard.recipientsHint')}
                            </p>
                        </div>
                        {perms.edit && c.finished_at && s.read > s.replied && (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => showRecipients('read_no_reply')}
                            >
                                {t('campaigns.dashboard.noReply')}
                            </Button>
                        )}
                    </div>
                    <RecipientsPanel
                        key={notSent}
                        campaign={c}
                        canEdit={perms.edit}
                        initialStatuses={notSent ? [show] : undefined}
                    />
                </section>
            )}

            <Card>
                <CardHeader>
                    <CardTitle>{t('campaigns.dashboard.eventLog')}</CardTitle>
                </CardHeader>
                <CardContent>
                    <EventLog events={events} />
                </CardContent>
            </Card>
            {!notStarted && <PauseHistory pauses={pauses} />}
        </div>
    );
}

/** The analysis center's colours; what waits has the colour of waiting. */
const statColor = (id: string) =>
    toneOf(
        id === 'recipients'
            ? 'audience'
            : id === 'held' || id === 'deferred'
              ? 'unknown'
              : id,
    ).color;

function Stat({
    id,
    value,
    tone,
    help,
    optional = false,
}: {
    /** Hidden while nobody is in this state. */
    optional?: boolean;
    id:
        | 'recipients'
        | 'skipped'
        | 'waiting'
        | 'sending'
        | 'sent'
        | 'delivered'
        | 'read'
        | 'failed'
        | 'unknown'
        | 'held'
        | 'deferred'
        | 'cancelled';
    value: number;
    tone?: 'bad' | 'warn';
    help?: string;
}) {
    const t = useT();
    const { number: fmt } = useNumbers();
    const label = t(`campaigns.counts.${id}`);
    if (optional && value === 0) return null;
    return (
        <div
            className="grow basis-36 bg-card px-3 py-2.5"
            data-testid={`count-${id}`}
        >
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: statColor(id) }}
                />
                {label}
                {help && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <button
                                type="button"
                                className="rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                aria-label={t(
                                    'campaigns.dashboard.whatDoesMean',
                                    {
                                        label,
                                    },
                                )}
                            >
                                <HelpCircle className="size-3.5" />
                            </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                            {help}
                        </TooltipContent>
                    </Tooltip>
                )}
            </dt>
            <dd
                className={`text-xl font-semibold tabular-nums ${
                    value > 0 && tone === 'bad'
                        ? 'text-destructive'
                        : value > 0 && tone === 'warn'
                          ? 'text-amber-600 dark:text-amber-400'
                          : ''
                }`}
            >
                {fmt(value)}
            </dd>
        </div>
    );
}

// ── Controls ───────────────────────────────────────────────────────────────

function ConfirmButton({
    label,
    icon,
    title,
    description,
    confirm,
    destructive,
    variant = 'outline',
    children,
    blocked = false,
    run,
}: {
    /** Something in the dialog has to be answered first. */
    blocked?: boolean;
    /** Shown under the description while the dialog is open. */
    children?: React.ReactNode;
    label: string;
    icon: React.ReactNode;
    title: string;
    description: string;
    confirm: string;
    destructive?: boolean;
    variant?: 'default' | 'outline';
    run: () => Promise<ActionResult<unknown>>;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [pending, startTransition] = useTransition();
    return (
        <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger asChild>
                <Button
                    variant={variant}
                    className={destructive ? 'text-destructive' : undefined}
                >
                    {icon} {label}
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{title}</AlertDialogTitle>
                    <AlertDialogDescription>
                        {description}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {children}
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>
                        {t('campaigns.dashboard.keepAsIs')}
                    </AlertDialogCancel>
                    <AlertDialogAction
                        variant={destructive ? 'destructive' : 'default'}
                        disabled={pending || blocked}
                        onClick={(e) => {
                            e.preventDefault();
                            startTransition(async () => {
                                if (notify(await run())) setOpen(false);
                            });
                        }}
                    >
                        {pending && <Spinner />} {confirm}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

function Controls({
    campaign: c,
    perms,
    timezone,
}: {
    campaign: Campaign;
    perms: Perms;
    timezone: string;
}) {
    const t = useT();
    const router = useRouter();
    const { guard } = useReauth();
    const editable = c.status === 'draft' || c.status === 'scheduled';
    // With a suggested time ahead, scheduling is the first choice.
    const planned = suggestedStart(c)?.passed === false && perms.edit;
    const active = c.status === 'running' || c.status === 'preparing';
    const paused = isPaused(c.status);
    const deletable = !['running', 'preparing'].includes(c.status) && !paused;
    const control = (op: 'pause' | 'cancel' | 'unschedule') => async () => {
        const r = await guard(() => controlCampaignAction(c.id, op));
        if (r.ok) router.refresh();
        return r;
    };
    return (
        <div className="flex flex-wrap gap-2">
            {editable && perms.edit && (
                <Button variant="outline" asChild>
                    <Link href={`/campaigns/${c.id}/edit`}>
                        <Pencil /> {t('common.edit')}
                    </Link>
                </Button>
            )}
            {editable && perms.start && (
                <StartNow campaign={c} planned={planned} />
            )}
            {editable && perms.edit && perms.start && (
                <Button variant={planned ? 'default' : 'outline'} asChild>
                    <Link href={`/campaigns/${c.id}/edit?step=review`}>
                        <CalendarClock />{' '}
                        {t(
                            c.status === 'scheduled'
                                ? 'campaigns.dashboard.changeTime'
                                : 'campaigns.wizard.schedule',
                        )}
                    </Link>
                </Button>
            )}
            {c.status === 'scheduled' && perms.pause && (
                <ConfirmButton
                    label={t('campaigns.dashboard.unschedule')}
                    icon={<CalendarX />}
                    title={t('campaigns.dashboard.unscheduleTitle')}
                    description={t('campaigns.dashboard.unscheduleDescription')}
                    confirm={t('campaigns.dashboard.unschedule')}
                    run={control('unschedule')}
                />
            )}
            {(active || c.status === 'paused_limit') && perms.pause && (
                <ConfirmButton
                    label={t('campaigns.dashboard.pause')}
                    icon={<Pause />}
                    title={t('campaigns.dashboard.pauseTitle')}
                    description={t('campaigns.dashboard.pauseDescription')}
                    confirm={t('campaigns.dashboard.pause')}
                    run={control('pause')}
                />
            )}
            {c.status === 'paused' &&
                c.paused_reason === 'channel_disconnected' &&
                perms.pause && (
                    <ConfirmButton
                        label={t('campaigns.engine.keepPaused')}
                        icon={<Pause />}
                        title={t('campaigns.engine.keepPausedTitle')}
                        description={t('campaigns.engine.keepPausedBody')}
                        confirm={t('campaigns.engine.keepPaused')}
                        run={control('pause')}
                    />
                )}
            {paused && perms.start && (
                <ResumeDialog campaign={c} timezone={timezone} />
            )}
            {(active || paused || c.status === 'scheduled') && perms.pause && (
                <ConfirmButton
                    destructive
                    label={t('campaigns.dashboard.cancelConfirm')}
                    icon={<Square />}
                    title={t('campaigns.dashboard.cancelTitle')}
                    description={t('campaigns.dashboard.cancelDescription')}
                    confirm={t('campaigns.dashboard.cancelConfirm')}
                    run={control('cancel')}
                />
            )}
            {deletable && perms.del && (
                <ConfirmButton
                    destructive
                    label={t('common.delete')}
                    icon={<Trash2 />}
                    title={t('campaigns.dashboard.deleteTitle')}
                    description={t('campaigns.dashboard.deleteDescription')}
                    confirm={t('common.delete')}
                    run={async () => {
                        const r = await guard(() => deleteCampaignAction(c.id));
                        if (r.ok) router.push('/campaigns');
                        return r;
                    }}
                />
            )}
        </div>
    );
}

/** Starts now; asks again when Meta moved the template meanwhile. */
function StartNow({
    campaign: c,
    planned,
}: {
    campaign: Campaign;
    planned: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const { guard } = useReauth();
    // The category the dialog showed the cost for.
    const seen = useRef<string | undefined>(undefined);
    const [change, setChange] = useState<CategoryRefusal | null>(null);
    const [pending, startTransition] = useTransition();
    // The answer about the template's buttons; a planned campaign has it.
    const [run, setRun] = useState<boolean | null>(null);
    const [waiting, setWaiting] = useState(false);
    const start = async (category: string | undefined) => {
        const r = await guard(() =>
            startCampaignAction(
                c.id,
                null,
                newIdempotencyKey(),
                c.updated_at,
                category,
                run,
            ),
        );
        setChange(categoryRefusal(r));
        if (r.ok || r.code === 'CAMPAIGN_CHANGED') router.refresh();
        return r;
    };
    return (
        <>
            <ConfirmButton
                // A planned campaign starts by itself.
                variant={
                    c.status === 'scheduled' || planned ? 'outline' : 'default'
                }
                label={t('campaigns.dashboard.startNow')}
                icon={<Play />}
                title={t('campaigns.dashboard.startTitle')}
                description={t('campaigns.dashboard.startDescription')}
                confirm={t('campaigns.dashboard.startNow')}
                blocked={waiting}
                run={() => start(seen.current)}
            >
                <StartForecast
                    campaign={c}
                    onCategory={(category) => {
                        seen.current = category;
                    }}
                />
                <StartButtons
                    campaign={c}
                    value={run}
                    onChange={setRun}
                    onWaiting={setWaiting}
                />
            </ConfirmButton>
            <CategoryConfirm
                refusal={change}
                pending={pending}
                onConfirm={(category) =>
                    startTransition(async () => {
                        notify(await start(category));
                    })
                }
                onClose={() => setChange(null)}
            />
        </>
    );
}

/** The question about the template's buttons, read when the dialog opens. */
function StartButtons({
    campaign: c,
    value,
    onChange,
    onWaiting,
}: {
    campaign: Campaign;
    value: boolean | null;
    onChange: (run: boolean) => void;
    /** Whether starting waits for the answer. */
    onWaiting: (waiting: boolean) => void;
}) {
    const loaded = useButtons(c.id, () => loadCampaignButtons(c.id));
    const kept = loaded?.ok && loaded.data.frozen;
    const waiting = !kept && needsAnswer(loaded, value);
    useEffect(() => onWaiting(waiting));
    return (
        <ButtonQuestion
            loaded={loaded}
            value={kept ? loaded.data.run : value}
            onChange={kept ? undefined : onChange}
        />
    );
}

/** Recipients and cost of starting now, counted when the dialog opens. */
/** What will be sent, to about how many, while nothing has been sent. */
function PlannedMessage({
    campaign: c,
    template,
    canTest,
}: {
    campaign: Campaign;
    template?: Template;
    canTest: boolean;
}) {
    const shape = template ? shapeOf(template) : null;
    const params = shape ? valuesFromParams(c.template_params, shape) : null;
    return (
        <div className="grid items-start gap-6 md:grid-cols-2">
            {template && params && (
                <WhatsAppPreview
                    components={template.components}
                    params={params}
                    category={template.category}
                    mediaSrc={params.media?.link ?? shape?.exampleMedia}
                    mediaName={params.media?.filename}
                    coupon={params.coupon || undefined}
                />
            )}
            <div className="space-y-4">
                <StartForecast campaign={c} />
                {canTest && (
                    <CampaignTest
                        campaignId={c.id}
                        input={() => ({
                            phone_number_id: c.phone_number_id,
                            template_name: c.template_name,
                            template_language: c.template_language,
                        })}
                        stored
                        sender={c.phone_number_id}
                    />
                )}
            </div>
        </div>
    );
}

function StartForecast({
    campaign: c,
    onCategory,
}: {
    campaign: Campaign;
    /** Called with the category the cost is for. */
    onCategory?: (category: string | undefined) => void;
}) {
    const result = useForecast({
        audience: c.audience,
        phone_number_id: c.phone_number_id,
        template_name: c.template_name,
        template_language: c.template_language,
        priority: c.priority,
        ...(c.max_mps ? { max_mps: c.max_mps } : {}),
    });
    const category = forecastCategory(result);
    useEffect(() => onCategory?.(category));
    return <StartFacts result={result} />;
}

// ── Event log ──────────────────────────────────────────────────────────────

const EVENT_KINDS = [
    'scheduled',
    'started',
    'paused',
    'auto_paused',
    'resumed',
    'cancelled',
    'completed',
    'failed',
    'materialized',
    'paused_limit',
    'resume_scheduled',
    'settings_changed',
    'resend_plan',
    'unscheduled',
] as const;

function eventLabel(t: Translate, kind: string): string {
    const k = EVENT_KINDS.find((x) => x === kind);
    return k ? t(`campaigns.dashboard.events.${k}`) : kind;
}

function describeDetail(
    t: Translate,
    d: Record<string, unknown>,
    formatDateTime: (iso: string | null | undefined) => string,
): string {
    const parts: string[] = [];
    if (typeof d.reason === 'string') parts.push(pauseReasonLabel(t, d.reason));
    if (typeof d.error === 'string') parts.push(d.error);
    if (typeof d.at === 'string')
        parts.push(
            t('campaigns.dashboard.eventFor', { date: formatDateTime(d.at) }),
        );
    if (d.scheduled === true) parts.push(t('campaigns.dashboard.onSchedule'));
    return parts.join(' · ');
}

function EventLog({ events }: { events: CampaignEventItem[] }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    if (events.length === 0) {
        return (
            <p className="text-sm text-muted-foreground">
                {t('campaigns.dashboard.noEvents')}
            </p>
        );
    }
    return (
        <ol
            className="space-y-3"
            aria-label={t('campaigns.dashboard.campaignEvents')}
        >
            {events.map((e) => {
                const detail = describeDetail(
                    t,
                    e.detail ?? {},
                    formatDateTime,
                );
                return (
                    <li
                        key={e.id}
                        className="text-sm"
                        data-testid="campaign-event"
                    >
                        <div className="font-medium">
                            {eventLabel(t, e.kind)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                            {formatDateTime(e.created_at)} ·{' '}
                            {e.actor_name
                                ? t('campaigns.dashboard.byPerson', {
                                      name: e.actor_name,
                                  })
                                : e.actor_id
                                  ? t('campaigns.dashboard.byUser')
                                  : t('campaigns.dashboard.byMessora')}
                        </div>
                        {detail && (
                            <div className="text-xs break-words">{detail}</div>
                        )}
                    </li>
                );
            })}
        </ol>
    );
}
