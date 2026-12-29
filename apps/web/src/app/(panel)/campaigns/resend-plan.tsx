'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarClock } from 'lucide-react';
import { notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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
import {
    Field,
    FieldDescription,
    FieldLabel,
    FieldLegend,
    FieldSet,
} from '@/components/ui/field';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useFormatDateTime } from '@/components/display-preferences';
import { intlLocale } from '@/i18n/config';
import { useLocale, useT } from '@/i18n/client';
import type { Translate } from '@/i18n/translate';
import {
    earliestTry,
    planInput,
    planIssues,
    planValues,
    upToMinute,
    type ResendPlanIssue,
    type ResendPlanValues,
} from '@/lib/resend-plan';
import { formatInZone, utcToZoned } from '@/lib/timezone';
import type { Campaign } from '@/lib/types';
import { setResendPlanAction } from './actions';
import { summarize } from './campaign-ui';

const MODES = ['auto', 'at', 'off'] as const;

/** What an issue of the plan says, with times in the person's zone. */
export function planIssueText(
    t: Translate,
    locale: string,
    timezone: string,
    i: ResendPlanIssue,
): string {
    if (i.kind === 'choose' || !i.at)
        return t('campaigns.resends.plan.eChoose');
    const at = formatInZone(
        i.kind === 'early' ? upToMinute(i.at) : i.at,
        timezone,
        locale,
    );
    return t(
        i.kind === 'early'
            ? 'campaigns.resends.plan.eEarly'
            : i.kind === 'late'
              ? 'campaigns.resends.plan.eLate'
              : 'campaigns.resends.plan.eUntilEarly',
        { at },
    );
}

/**
 * When the people Meta puts off are tried again: on the wizard's review step
 * and in the campaign's plan dialog.
 */
export function ResendPlanFields({
    value: v,
    onChange,
    timezone,
    earliest,
    errors = {},
    idPrefix,
}: {
    value: ResendPlanValues;
    onChange: (v: ResendPlanValues) => void;
    timezone: string;
    earliest: Date;
    /** By the field's name: at, until. */
    errors?: { at?: string; until?: string };
    idPrefix: string;
}) {
    const t = useT();
    const min = utcToZoned(upToMinute(earliest), timezone);
    const patch = (p: Partial<ResendPlanValues>) => onChange({ ...v, ...p });
    const problem = (k: 'at' | 'until') =>
        errors[k] && (
            <p
                id={`${idPrefix}-${k}-error`}
                role="alert"
                className="text-sm text-destructive"
            >
                {errors[k]}
            </p>
        );
    return (
        <div className="space-y-4" data-testid="resend-plan-fields">
            <RadioCards
                aria-label={t('campaigns.resends.plan.title')}
                className="sm:grid-cols-3"
                value={v.mode}
                onValueChange={(m) =>
                    patch({ mode: m as ResendPlanValues['mode'] })
                }
            >
                {MODES.map((m) => (
                    <RadioCard key={m} value={m} data-testid={`resend-${m}`}>
                        <span className="block font-medium">
                            {t(`campaigns.resends.plan.${m}`)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                            {t(`campaigns.resends.plan.${m}Hint`)}
                        </span>
                    </RadioCard>
                ))}
            </RadioCards>
            {v.mode === 'at' && (
                <Field className="max-w-xs" data-invalid={!!errors.at}>
                    <FieldLabel htmlFor={`${idPrefix}-at`}>
                        {t('campaigns.resends.plan.when', { zone: timezone })}
                    </FieldLabel>
                    <DateTimePicker
                        id={`${idPrefix}-at`}
                        min={min}
                        value={v.at}
                        onValueChange={(at) => patch({ at })}
                    />
                    {problem('at')}
                </Field>
            )}
            {v.mode !== 'off' && (
                <>
                    <FieldSet className="gap-2">
                        <FieldLegend variant="label">
                            {t('campaigns.resends.plan.attempts')}
                        </FieldLegend>
                        <Segmented
                            aria-label={t('campaigns.resends.plan.attempts')}
                            className="self-start"
                            value={v.attempts}
                            onValueChange={(attempts) => patch({ attempts })}
                            options={(['1', '2'] as const).map((n) => ({
                                value: n,
                                label: t(
                                    'campaigns.resends.plan.attemptsValue',
                                    { count: Number(n) },
                                ),
                                testId: `resend-attempts-${n}`,
                            }))}
                        />
                        {v.attempts === '2' && (
                            <FieldDescription>
                                {t('campaigns.resends.plan.attemptsHint')}
                            </FieldDescription>
                        )}
                    </FieldSet>
                    <div className="space-y-2">
                        <Field orientation="horizontal">
                            <Switch
                                id={`${idPrefix}-has-until`}
                                checked={v.hasUntil}
                                onCheckedChange={(hasUntil) =>
                                    patch({ hasUntil })
                                }
                                data-testid="resend-has-until"
                            />
                            <FieldLabel htmlFor={`${idPrefix}-has-until`}>
                                {t('campaigns.resends.plan.setUntil')}
                            </FieldLabel>
                        </Field>
                        {v.hasUntil && (
                            <Field
                                className="max-w-xs"
                                data-invalid={!!errors.until}
                            >
                                <FieldLabel htmlFor={`${idPrefix}-until`}>
                                    {t('campaigns.resends.plan.until', {
                                        zone: timezone,
                                    })}
                                </FieldLabel>
                                <DateTimePicker
                                    id={`${idPrefix}-until`}
                                    min={v.mode === 'at' && v.at ? v.at : min}
                                    value={v.until}
                                    onValueChange={(until) => patch({ until })}
                                />
                                {problem('until')}
                                <FieldDescription>
                                    {t('campaigns.resends.plan.untilHint')}
                                </FieldDescription>
                            </Field>
                        )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                        {t('campaigns.resends.plan.rules')}
                    </p>
                </>
            )}
        </div>
    );
}

/** The plan in one line. */
function useSummary(c: Campaign): string {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const p = c.resend_plan;
    if (!p || p.mode === 'off') return t('campaigns.resends.plan.sumOff');
    return [
        p.mode === 'at' && p.at
            ? t('campaigns.resends.plan.sumAt', { at: formatDateTime(p.at) })
            : t('campaigns.resends.plan.sumAuto'),
        t('campaigns.resends.plan.sumAttempts', { count: p.attempts ?? 2 }),
        ...(p.until
            ? [
                  t('campaigns.resends.plan.sumUntil', {
                      at: formatDateTime(p.until),
                  }),
              ]
            : []),
    ].join(' · ');
}

/**
 * The people Meta put off and the plan for them, from the first of them (or
 * a plan somebody made) until the campaign ends.
 */
export function ResendPlanCard({
    campaign: c,
    timezone,
    canChange,
}: {
    campaign: Campaign;
    timezone: string;
    canChange: boolean;
}) {
    const t = useT();
    const summary = useSummary(c);
    const waiting = summarize(c.counts, c.total_recipients).deferred;
    const p = c.resend_plan;
    const own = !!p && (p.mode !== 'auto' || p.attempts === 1 || !!p.until);
    if (
        !p ||
        ['draft', 'completed', 'cancelled', 'failed'].includes(c.status) ||
        (waiting === 0 && !own)
    )
        return null;
    return (
        <Alert data-testid="resend-plan" data-mode={p.mode}>
            <CalendarClock />
            <AlertTitle>
                {waiting > 0
                    ? t('campaigns.resends.count', { count: waiting })
                    : t('campaigns.resends.plan.title')}
            </AlertTitle>
            <AlertDescription className="space-y-2">
                <p data-testid="resend-summary">{summary}</p>
                {canChange && (
                    <PlanDialog
                        campaign={c}
                        waiting={waiting}
                        timezone={timezone}
                    />
                )}
            </AlertDescription>
        </Alert>
    );
}

function PlanDialog({
    campaign: c,
    waiting,
    timezone,
}: {
    campaign: Campaign;
    waiting: number;
    timezone: string;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const router = useRouter();
    const { guard } = useReauth();
    const [open, setOpen] = useState(false);
    const [v, setV] = useState(() => planValues(c.resend_plan, timezone));
    const [earliest, setEarliest] = useState(() => new Date(0));
    const [errors, setErrors] = useState<{ at?: string; until?: string }>({});
    const [pending, startTransition] = useTransition();
    const earliestNow = () =>
        earliestTry(
            c.progress,
            c.status === 'scheduled' && c.scheduled_at
                ? new Date(c.scheduled_at)
                : null,
        );
    // With nobody else to write to, giving up ends the campaign.
    const ends =
        v.mode === 'off' &&
        (c.progress?.resends_only ??
            summarize(c.counts, c.total_recipients).resendsOnly);

    const save = () => {
        const issues = planIssues(v, timezone, earliestNow());
        const found: typeof errors = {};
        for (const i of issues)
            found[i.field] = planIssueText(t, locale, timezone, i);
        setErrors(found);
        if (issues.length > 0) return;
        startTransition(async () => {
            const r = await guard(() =>
                setResendPlanAction(c.id, planInput(v, timezone)),
            );
            if (!r.ok) {
                const at = r.fieldErrors?.['resend_plan.at'];
                const until = r.fieldErrors?.['resend_plan.until'];
                setErrors({
                    ...(at ? { at } : {}),
                    ...(until ? { until } : {}),
                });
                if (at || until) return;
            }
            if (notify(r)) {
                setOpen(false);
                router.refresh();
            }
        });
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (o) {
                    setV(planValues(c.resend_plan, timezone));
                    setEarliest(earliestNow());
                    setErrors({});
                }
            }}
        >
            <DialogTrigger asChild>
                <Button size="sm" variant="outline" data-testid="resend-change">
                    {t('campaigns.resends.plan.change')}
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>
                        {t('campaigns.resends.plan.dialogTitle')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('campaigns.resends.plan.intro')}
                    </DialogDescription>
                </DialogHeader>
                <ResendPlanFields
                    idPrefix="rp"
                    value={v}
                    onChange={(n) => {
                        setV(n);
                        setErrors({});
                    }}
                    timezone={timezone}
                    earliest={earliest}
                    errors={errors}
                />
                {v.mode === 'off' && (
                    <p className="text-sm" data-testid="resend-off-note">
                        {ends
                            ? t('campaigns.resends.plan.offEnds', {
                                  count: waiting,
                              })
                            : t('campaigns.resends.plan.offLater')}
                    </p>
                )}
                <DialogFooter>
                    <Button
                        onClick={save}
                        disabled={pending}
                        variant={ends ? 'destructive' : 'default'}
                        data-testid="resend-save"
                    >
                        {pending && <Spinner />}{' '}
                        {t(
                            ends
                                ? 'campaigns.resends.plan.endNow'
                                : 'campaigns.resends.plan.save',
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
