'use client';
import type { Translate } from '@/i18n/translate';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Hourglass, PauseCircle, Play } from 'lucide-react';
import { notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DateTimePicker } from '@/components/ui/date-picker';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NumberField } from '@/components/ui/number-field';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useNumbers, useT } from '@/i18n/client';
import type { Numbers } from '@/i18n/numbers';
import { assumedLimit } from '@/i18n/meta-terms';
import { pauseHint } from '@/lib/campaign-counts';
import {
    CategoryFacts,
    categoryLabel,
    CategoryWarning,
    MarketingRules,
} from '../category';
import {
    protectionRule,
    stopSeverity,
    type ProtectionDetail,
} from '@/lib/campaign-protection';
import { utcToZoned, zonedToUtc } from '@/lib/timezone';
import type { ActionResult, Campaign } from '@/lib/types';
import {
    resumeCampaignAction,
    resumePreviewAction,
    updateCampaignSettingsAction,
    type CampaignPause,
    type CampaignSettings,
    type ResumePreview,
} from '../actions';
import { loadHealthAction, type CampaignHealth } from '../analytics-actions';
import {
    historyText,
    ProtectionAlert,
    ruleAdvice,
    ruleText,
    totalsText,
} from '../protection-text';
import {
    formatDuration,
    formatRate,
    isPaused,
    pauseReasonLabel,
    PRIORITIES,
    resendsWaiting,
    skipReasonLabel,
    priorityLabel,
    type Priority,
} from '../campaign-ui';

/** Why the campaign is paused and when it resumes by itself. */
export function PauseNotice({
    campaign: c,
    pauses,
    health,
}: {
    campaign: Campaign;
    pauses?: CampaignPause[];
    /** Compares a stop by campaign protection with earlier campaigns. */
    health?: CampaignHealth | null;
}) {
    const t = useT();
    const numbers = useNumbers();
    const formatDateTime = useFormatDateTime();
    if (!isPaused(c.status) || !c.paused_reason) return null;
    const limit = c.status === 'paused_limit';
    const spam = c.paused_reason === 'spam_protection';
    const open = pauses?.find((p) => !p.resumed_at);
    const hint = pauseHint(c);
    if (spam) {
        const severity = stopSeverity(open?.detail);
        const rule = protectionRule(open?.detail);
        const compare =
            rule === 'deferred_rate'
                ? 'deferred'
                : rule === 'opt_out_rate'
                  ? 'opted_out'
                  : null;
        const totals = totalsText(t, numbers, open?.detail);
        const advice = ruleAdvice(t, open?.detail);
        return (
            <ProtectionAlert
                severity={severity}
                title={t(
                    severity === 'danger'
                        ? 'analytics.spam.title'
                        : 'analytics.spam.titleWarning',
                )}
                data-testid="pause-notice"
                data-reason={c.paused_reason}
            >
                <p data-testid="spam-reason">
                    {ruleText(t, numbers, open?.detail) ??
                        pauseReasonLabel(t, c.paused_reason)}
                </p>
                {compare && health && (
                    <p data-testid="spam-history">
                        {historyText(t, numbers, health, compare)}
                    </p>
                )}
                {totals && <p>{totals}</p>}
                {advice && (
                    <p className="font-medium" data-testid="spam-advice">
                        {advice}
                    </p>
                )}
                {c.resume_at && (
                    <p data-testid="resume-at">
                        {t('campaigns.engine.resumesAt', {
                            date: formatDateTime(c.resume_at),
                        })}
                    </p>
                )}
            </ProtectionAlert>
        );
    }
    return (
        <Alert data-testid="pause-notice" data-reason={c.paused_reason}>
            {limit ? <Hourglass /> : <PauseCircle />}
            <AlertTitle>
                {limit
                    ? t('campaigns.engine.pausedLimitTitle')
                    : t('campaigns.engine.pausedReasonTitle', {
                          reason: pauseReasonLabel(
                              t,
                              c.paused_reason,
                              open?.paused_by_name,
                          ),
                      })}
            </AlertTitle>
            <AlertDescription>
                {limit && (
                    <p>
                        {open?.detail?.assumed === true
                            ? t('campaigns.engine.pausedLimitAssumed', {
                                  count: Number(open.detail.limit),
                              })
                            : t('campaigns.engine.pausedLimitBody')}
                    </p>
                )}
                {c.category_change ? (
                    <div className="w-full max-w-lg space-y-3 pt-1">
                        {c.category_change.ready ? (
                            <CategoryFacts
                                before={c.category_change.approved_category}
                                now={c.category_change.current_category}
                                currency={c.category_change.currency}
                                costBefore={
                                    c.category_change.remaining_cost_before
                                }
                                cost={c.category_change.remaining_cost}
                                spent={c.category_change.spent}
                                remaining={c.category_change.remaining}
                                eligible={c.category_change.eligible}
                            />
                        ) : (
                            <p className="flex items-center gap-2">
                                <Spinner /> {t('campaigns.category.counting')}
                            </p>
                        )}
                        <p data-testid="category-decide">
                            {t('campaigns.category.decide')}
                        </p>
                        <MarketingRules
                            now={c.category_change.current_category}
                        />
                    </div>
                ) : (
                    c.paused_reason === 'template_category_unverified' && (
                        <p data-testid="category-decide">
                            {t('campaigns.category.unverified')}
                        </p>
                    )
                )}
                {hint && (
                    <p data-testid="pause-hint">
                        {t(`campaigns.engine.${hint}`)}
                    </p>
                )}
                {c.resume_at && (
                    <p data-testid="resume-at">
                        {t('campaigns.engine.resumesAt', {
                            date: formatDateTime(c.resume_at),
                        })}
                    </p>
                )}
            </AlertDescription>
        </Alert>
    );
}

/** The campaign ended because its time ran out. */
export function EndNotice({
    campaign: c,
    onShow,
}: {
    campaign: Campaign;
    /** Shows the people who did not get it. */
    onShow: () => void;
}) {
    const t = useT();
    const texts =
        c.end_reason === 'ended_while_disconnected'
            ? (['endedDisconnectedTitle', 'endedDisconnectedBody'] as const)
            : c.end_reason === 'offer_ended'
              ? (['endedOfferTitle', 'endedDisconnectedBody'] as const)
              : c.end_reason === 'last_date_passed'
                ? (['endedLastDateTitle', 'endedLastDateBody'] as const)
                : null;
    if (!texts) return null;
    return (
        <Alert data-testid="end-notice">
            <Hourglass />
            <AlertTitle>{t(`campaigns.engine.${texts[0]}`)}</AlertTitle>
            <AlertDescription className="space-y-2">
                <p>{t(`campaigns.engine.${texts[1]}`)}</p>
                <Button size="sm" variant="outline" onClick={onShow}>
                    {t('campaigns.engine.endedDisconnectedLink')}
                </Button>
            </AlertDescription>
        </Alert>
    );
}

/** Priority (editable while the campaign is in progress), rate and ETA. */
export function EngineSummary({
    campaign: c,
    canChange,
}: {
    campaign: Campaign;
    canChange: boolean;
}) {
    const t = useT();
    const numbers = useNumbers();
    const router = useRouter();
    const { guard } = useReauth();
    const [pending, startTransition] = useTransition();
    const planned = c.status === 'draft' || c.status === 'scheduled';
    // Only later tries are left: there is no rate and no time left to tell.
    const resends = resendsWaiting(c);
    const finished = ['completed', 'cancelled', 'failed'].includes(c.status);
    const change = (p: Priority) =>
        startTransition(async () => {
            const r = await guard(() =>
                updateCampaignSettingsAction(c.id, { priority: p }),
            );
            if (notify(r)) router.refresh();
        });
    return (
        <dl
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm"
            data-testid="campaign-engine"
        >
            <div className="flex items-center gap-2">
                <dt className="text-muted-foreground">
                    {t('campaigns.engine.priority')}
                </dt>
                <dd>
                    {canChange && !finished ? (
                        <Select
                            value={c.priority}
                            disabled={pending}
                            onValueChange={(v) => change(v as Priority)}
                        >
                            <SelectTrigger
                                size="sm"
                                className="w-32"
                                aria-label={t(
                                    'campaigns.engine.changePriority',
                                )}
                                data-testid="priority-select"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {PRIORITIES.map((p) => (
                                    <SelectItem key={p} value={p}>
                                        {priorityLabel(t, p)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    ) : (
                        <span data-testid="priority-value">
                            {priorityLabel(t, c.priority)}
                        </span>
                    )}
                </dd>
            </div>
            {c.max_mps != null && (
                <div className="flex items-center gap-2">
                    <dt className="text-muted-foreground">
                        {t('campaigns.engine.cap')}
                    </dt>
                    <dd className="tabular-nums" data-testid="rate-cap">
                        {formatRate(t, numbers, c.max_mps)}
                    </dd>
                </div>
            )}
            {!planned && (
                <>
                    <div className="flex items-center gap-2">
                        <dt className="text-muted-foreground">
                            {t('campaigns.engine.rate')}
                        </dt>
                        <dd className="tabular-nums" data-testid="send-rate">
                            {c.send_rate != null &&
                            c.status === 'running' &&
                            !resends
                                ? formatRate(t, numbers, c.send_rate)
                                : t('campaigns.engine.unknown')}
                        </dd>
                    </div>
                    {!resends && (
                        <div className="flex items-center gap-2">
                            <dt className="text-muted-foreground">
                                {t('campaigns.engine.eta')}
                            </dt>
                            <dd
                                className="tabular-nums"
                                data-testid="campaign-eta"
                            >
                                {c.eta_seconds != null
                                    ? t('campaigns.engine.etaValue', {
                                          value: formatDuration(
                                              t,
                                              c.eta_seconds,
                                          ),
                                      })
                                    : t('campaigns.engine.unknown')}
                            </dd>
                        </div>
                    )}
                </>
            )}
        </dl>
    );
}

/**
 * Resume with a pre-resume summary: remaining recipients with consent
 * checked again, the rate the campaign gets and the estimated time; name,
 * priority, rate cap and a later start can be changed.
 */
export function ResumeDialog({
    campaign: c,
    timezone,
    onResumed,
}: {
    campaign: Pick<
        Campaign,
        'id' | 'name' | 'priority' | 'max_mps' | 'paused_reason'
    >;
    timezone: string;
    /** Called after a resume; the page re-renders without it. */
    onResumed?: () => void;
}) {
    const t = useT();
    const numbers = useNumbers();
    const { number: fmt } = numbers;
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const { guard } = useReauth();
    const [open, setOpen] = useState(false);
    const [name, setName] = useState(c.name);
    const [priority, setPriority] = useState<Priority>(c.priority);
    const [maxMps, setMaxMps] = useState<number | null>(c.max_mps ?? null);
    const [later, setLater] = useState(false);
    const [at, setAt] = useState('');
    const [preview, setPreview] = useState<
        ActionResult<ResumePreview> | undefined
    >();
    const [attempt, setAttempt] = useState(0);
    const [pending, startTransition] = useTransition();
    // After a stop by campaign protection: why, and that somebody looked at
    // it. Until the reason is known it counts as a danger.
    const byCategory = c.paused_reason === 'template_category_changed';
    const spam = c.paused_reason === 'spam_protection';
    const [stop, setStop] = useState<ProtectionDetail | undefined>();
    const [confirmed, setConfirmed] = useState(false);
    const danger = spam && stopSeverity(stop) === 'danger';
    useEffect(() => {
        if (!open || !spam) return;
        let cancelled = false;
        loadHealthAction(c.id).then((r) => {
            if (!cancelled && r.ok) setStop(r.data.stops[0]?.detail);
        });
        return () => {
            cancelled = true;
        };
    }, [open, spam, c.id]);

    const settings: CampaignSettings = {
        ...(name.trim() && name.trim() !== c.name ? { name: name.trim() } : {}),
        ...(priority !== c.priority ? { priority } : {}),
        ...(maxMps
            ? maxMps !== c.max_mps
                ? { max_mps: maxMps }
                : {}
            : c.max_mps
              ? { clear_max_mps: true }
              : {}),
    };
    const key = JSON.stringify(settings);

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        resumePreviewAction(c.id, JSON.parse(key) as CampaignSettings).then(
            (r) => {
                if (!cancelled) setPreview(r);
            },
        );
        return () => {
            cancelled = true;
        };
    }, [open, key, c.id, attempt]);

    const cost = preview?.ok ? preview.data.cost : undefined;
    const resumeAt = later ? zonedToUtc(at, timezone) : null;
    const submit = () =>
        startTransition(async () => {
            const r = await guard(() =>
                resumeCampaignAction(c.id, {
                    ...settings,
                    ...(resumeAt ? { resume_at: resumeAt.toISOString() } : {}),
                    // Going on is for the category shown here.
                    ...(cost
                        ? { confirmed_category: cost.current_category }
                        : {}),
                }),
            );
            // Meta moved it meanwhile: show the new category and cost.
            if (!r.ok && r.code === 'TEMPLATE_CATEGORY_CHANGED')
                setAttempt((n) => n + 1);
            if (notify(r)) {
                setOpen(false);
                if (onResumed) onResumed();
                else router.refresh();
            }
        });

    const p = preview?.ok ? preview.data : null;
    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (o) {
                    setPreview(undefined);
                    setStop(undefined);
                    setConfirmed(false);
                }
            }}
        >
            <DialogTrigger asChild>
                <Button data-testid="resume-open">
                    <Play /> {t('campaigns.dashboard.resume')}
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {t('campaigns.engine.preview.title')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('campaigns.engine.preview.neverResent')}
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4" data-testid="resume-preview">
                    {spam && (
                        <ProtectionAlert
                            severity={danger ? 'danger' : 'warning'}
                            data-testid="spam-resume-warning"
                        >
                            {stop && <p>{ruleText(t, numbers, stop)}</p>}
                            <p>
                                {t(
                                    danger
                                        ? 'analytics.spam.resumeWarning'
                                        : 'analytics.spam.resumeNote',
                                )}
                            </p>
                        </ProtectionAlert>
                    )}
                    {danger && (
                        <label className="flex items-start gap-2 text-sm font-medium">
                            <Checkbox
                                className="mt-0.5"
                                checked={confirmed}
                                onCheckedChange={(v) =>
                                    setConfirmed(v === true)
                                }
                                data-testid="spam-resume-confirm"
                            />
                            {t('analytics.spam.confirm')}
                        </label>
                    )}
                    {cost?.changed && (
                        <CategoryWarning>
                            <CategoryFacts
                                before={cost.approved_category}
                                now={cost.current_category}
                                currency={cost.currency}
                                costBefore={cost.remaining_cost_before}
                                cost={cost.remaining_cost}
                                spent={cost.spent}
                            />
                            <MarketingRules now={cost.current_category} />
                        </CategoryWarning>
                    )}
                    {!preview ? (
                        <p
                            className="flex items-center gap-2 text-sm text-muted-foreground"
                            role="status"
                        >
                            <Spinner /> {t('campaigns.engine.preview.loading')}
                        </p>
                    ) : !preview.ok ? (
                        <p role="alert" className="text-sm text-destructive">
                            {preview.message}
                        </p>
                    ) : (
                        p && (
                            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
                                <dt className="text-muted-foreground">
                                    {t('campaigns.engine.preview.remaining')}
                                </dt>
                                <dd
                                    className="text-right tabular-nums"
                                    data-testid="preview-remaining"
                                >
                                    {fmt(p.remaining)}
                                </dd>
                                <dt className="text-muted-foreground">
                                    {t('campaigns.engine.preview.eligible')}
                                </dt>
                                <dd
                                    className="text-right tabular-nums"
                                    data-testid="preview-eligible"
                                >
                                    {fmt(p.eligible)}
                                </dd>
                                {p.blocked > 0 && (
                                    <>
                                        <dt className="text-muted-foreground">
                                            {t(
                                                'campaigns.engine.preview.blocked',
                                            )}
                                            {p.blocked_reasons.length > 0 &&
                                                ` (${p.blocked_reasons
                                                    .map(
                                                        (r) =>
                                                            `${skipReasonLabel(t, r.reason)}: ${fmt(r.count)}`,
                                                    )
                                                    .join(', ')})`}
                                        </dt>
                                        <dd className="text-right text-destructive tabular-nums">
                                            {fmt(p.blocked)}
                                        </dd>
                                    </>
                                )}
                                {cost && !cost.changed && (
                                    <>
                                        <dt className="text-muted-foreground">
                                            {t(
                                                'campaigns.category.remainingCost',
                                            )}{' '}
                                            (
                                            {categoryLabel(
                                                t,
                                                cost.current_category,
                                            )}
                                            )
                                        </dt>
                                        <dd
                                            className="text-right tabular-nums"
                                            data-testid="preview-cost"
                                        >
                                            {cost.remaining_cost == null
                                                ? t('campaigns.category.noCost')
                                                : numbers.amount(
                                                      cost.remaining_cost,
                                                      cost.currency,
                                                  )}
                                        </dd>
                                    </>
                                )}
                                <dt className="text-muted-foreground">
                                    {t('campaigns.engine.preview.share')}
                                </dt>
                                <dd className="text-right tabular-nums">
                                    {formatRate(t, numbers, p.share_mps)}
                                </dd>
                                <dt className="text-muted-foreground">
                                    {t('campaigns.engine.preview.estimate')}
                                </dt>
                                <dd
                                    className="text-right tabular-nums"
                                    data-testid="preview-estimate"
                                >
                                    {p.estimated_seconds != null
                                        ? t('campaigns.engine.etaValue', {
                                              value: formatDuration(
                                                  t,
                                                  p.estimated_seconds,
                                              ),
                                          })
                                        : t('campaigns.engine.unknown')}
                                </dd>
                                <dt className="text-muted-foreground">
                                    {t('campaigns.engine.preview.limitLeft')}
                                </dt>
                                <dd className="text-right tabular-nums">
                                    {p.limit.limit > 0
                                        ? `${fmt(Math.max(p.limit.limit - p.limit.used - p.limit.in_flight, 0))} / ${fmt(p.limit.limit)}${
                                              p.limit.frees_at
                                                  ? ` · ${t('campaigns.engine.preview.limitFrees', { date: formatDateTime(p.limit.frees_at) })}`
                                                  : ''
                                          }`
                                        : t(
                                              'campaigns.engine.preview.limitNone',
                                          )}
                                </dd>
                                {p.limit.assumed && (
                                    <dd
                                        className="col-span-2 text-xs text-muted-foreground"
                                        data-testid="preview-limit-assumed"
                                    >
                                        {assumedLimit(t, p.limit)}
                                    </dd>
                                )}
                            </dl>
                        )
                    )}
                    <Field>
                        <FieldLabel htmlFor="rs-name">
                            {t('campaigns.engine.preview.name')}
                        </FieldLabel>
                        <Input
                            id="rs-name"
                            value={name}
                            maxLength={120}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field>
                            <FieldLabel htmlFor="rs-priority">
                                {t('campaigns.engine.priority')}
                            </FieldLabel>
                            <Select
                                value={priority}
                                onValueChange={(v) =>
                                    setPriority(v as Priority)
                                }
                            >
                                <SelectTrigger
                                    id="rs-priority"
                                    className="w-full"
                                    data-testid="resume-priority"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {PRIORITIES.map((x) => (
                                        <SelectItem key={x} value={x}>
                                            {priorityLabel(t, x)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="rs-maxmps">
                                {t('campaigns.engine.maxMps')}
                            </FieldLabel>
                            <NumberField
                                id="rs-maxmps"
                                min={0}
                                max={1000}
                                step={0.01}
                                allowEmpty
                                placeholder={t('campaigns.engine.noCap')}
                                value={maxMps}
                                onValueChange={(v) =>
                                    setMaxMps(v === 0 ? null : v)
                                }
                            />
                            <FieldDescription>
                                {t('campaigns.engine.maxMpsHint')}
                            </FieldDescription>
                        </Field>
                    </div>
                    <div className="flex items-center gap-2">
                        <Switch
                            id="rs-later"
                            checked={later}
                            onCheckedChange={setLater}
                        />
                        <label htmlFor="rs-later" className="text-sm">
                            {t('campaigns.engine.preview.resumeLater')}
                        </label>
                    </div>
                    {later && (
                        <Field>
                            <FieldLabel htmlFor="rs-at">
                                {t('campaigns.engine.preview.resumeAt', {
                                    zone: timezone,
                                })}
                            </FieldLabel>
                            <DateTimePicker
                                id="rs-at"
                                min={utcToZoned(new Date(), timezone)}
                                value={at}
                                onValueChange={setAt}
                            />
                        </Field>
                    )}
                </div>
                <DialogFooter>
                    <Button
                        variant="outline"
                        disabled={pending}
                        onClick={() => setOpen(false)}
                    >
                        {t('campaigns.dashboard.keepAsIs')}
                    </Button>
                    <Button
                        disabled={
                            pending ||
                            (later && !resumeAt) ||
                            (danger && !confirmed) ||
                            // Nobody goes on for a category not shown yet.
                            (byCategory && !preview)
                        }
                        onClick={submit}
                        data-testid="resume-confirm"
                    >
                        {pending && <Spinner />}{' '}
                        {later
                            ? t('campaigns.engine.preview.schedule')
                            : t('campaigns.engine.preview.confirm')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

const SETTINGS = {
    name: 'campaigns.wizard.name',
    priority: 'campaigns.engine.priority',
    max_mps: 'campaigns.engine.cap',
} as const;

/** What was changed while paused: "Priority: Low → High". */
function describeChanges(
    t: Translate,
    numbers: Numbers,
    changes: Record<string, unknown> | null | undefined,
) {
    if (!changes) return '';
    const value = (k: string, v: unknown) =>
        v == null
            ? '—'
            : k === 'priority'
              ? priorityLabel(t, String(v))
              : k === 'max_mps' && typeof v === 'number'
                ? formatRate(t, numbers, v)
                : String(v);
    return Object.entries(changes)
        .map(([k, v]) => {
            const label =
                k in SETTINGS ? t(SETTINGS[k as keyof typeof SETTINGS]) : k;
            return Array.isArray(v)
                ? `${label}: ${value(k, v[0])} → ${value(k, v[1])}`
                : label;
        })
        .join(', ');
}

/** Every pause with the counts at that moment. */
export function PauseHistory({ pauses }: { pauses: CampaignPause[] }) {
    const t = useT();
    const numbers = useNumbers();
    const { number: fmt } = numbers;
    const formatDateTime = useFormatDateTime();
    return (
        <section className="space-y-3" aria-labelledby="pause-history">
            <h2 id="pause-history" className="text-lg font-semibold">
                {t('campaigns.engine.pauses')}
            </h2>
            <ClientDataTable
                rows={pauses}
                rowId={(p) => p.id}
                storageKey="campaign-pauses"
                rowTestId="pause-row"
                empty={
                    <p className="p-6 text-sm text-muted-foreground">
                        {t('campaigns.engine.noPauses')}
                    </p>
                }
                columns={[
                    {
                        id: 'paused_at',
                        header: t('campaigns.engine.pausedAt'),
                        hideable: false,
                        sortValue: (p) => p.paused_at,
                        cell: (p) => (
                            <span className="whitespace-nowrap">
                                {formatDateTime(p.paused_at)}
                            </span>
                        ),
                    },
                    {
                        id: 'reason',
                        header: t('campaigns.engine.reason'),
                        sortValue: (p) => p.reason,
                        cell: (p) =>
                            pauseReasonLabel(t, p.reason, p.paused_by_name),
                    },
                    {
                        id: 'snapshot',
                        header: t('campaigns.engine.snapshot'),
                        cell: (p) => (
                            <span className="text-xs text-muted-foreground tabular-nums">
                                {t('campaigns.engine.snapshotValue', {
                                    sent: fmt(
                                        (p.snapshot.sent ?? 0) +
                                            (p.snapshot.delivered ?? 0) +
                                            (p.snapshot.read ?? 0),
                                    ),
                                    failed: fmt(p.snapshot.failed ?? 0),
                                    waiting: fmt(
                                        (p.snapshot.recipients_pending ?? 0) +
                                            (p.snapshot.held ?? 0),
                                    ),
                                })}
                            </span>
                        ),
                    },
                    {
                        id: 'resume_at',
                        header: t('campaigns.engine.resumeAt'),
                        sortValue: (p) => p.resume_at ?? null,
                        cell: (p) =>
                            p.resume_at ? formatDateTime(p.resume_at) : '—',
                    },
                    {
                        id: 'resumed_at',
                        header: t('campaigns.engine.resumedAt'),
                        sortValue: (p) => p.resumed_at ?? null,
                        cell: (p) =>
                            p.resumed_at ? (
                                <>
                                    {formatDateTime(p.resumed_at)}
                                    {p.resumed_by_name && (
                                        <span className="block text-xs text-muted-foreground">
                                            {t('campaigns.dashboard.byPerson', {
                                                name: p.resumed_by_name,
                                            })}
                                        </span>
                                    )}
                                </>
                            ) : (
                                <span className="text-muted-foreground">
                                    {t('campaigns.engine.stillPaused')}
                                </span>
                            ),
                    },
                    {
                        id: 'changes',
                        header: t('campaigns.engine.changes'),
                        cell: (p) => (
                            <span className="text-xs break-words">
                                {describeChanges(t, numbers, p.changes) || '—'}
                            </span>
                        ),
                    },
                ]}
            />
        </section>
    );
}
