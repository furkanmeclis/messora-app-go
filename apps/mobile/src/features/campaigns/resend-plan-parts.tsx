import {
    CalendarClock,
    CalendarSync,
    CircleSlash,
    Save,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { useI18n } from '@/i18n/i18n';
import type { Translate } from '@/i18n/translate';
import { DateTimeField, useTimeZone } from '@/ui/date';
import {
    ChoiceCard,
    FieldFrame,
    NativeSheet,
    Segmented,
    SheetButton,
    SheetText,
    useToast,
} from '@/ui/kit';

import { useSetResendPlan } from './api';
import { progressOf, type Campaign } from './model';
import {
    DEFAULT_PLAN,
    earliestTry,
    isOwnPlan,
    planBody,
    planProblems,
    type ResendPlan,
} from './resend-plan';

const MODES: { mode: ResendPlan['mode']; icon: LucideIcon }[] = [
    { mode: 'auto', icon: CalendarSync },
    { mode: 'at', icon: CalendarClock },
    { mode: 'off', icon: CircleSlash },
];

/** When the people Meta puts off are tried again: the wizard and the sheet. */
export function ResendPlanFields({
    value: p,
    onChange,
    earliest,
    errors,
}: {
    value: ResendPlan;
    onChange: (p: ResendPlan) => void;
    earliest: Date;
    errors: { at?: string | null; until?: string | null };
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    // The picker has whole minutes.
    const min = new Date(Math.ceil(earliest.getTime() / 60_000) * 60_000);
    return (
        <View testID="resend-plan-fields" style={{ gap: spacing.lg }}>
            <FieldFrame
                label={t('campaigns.resends.plan.title')}
                hint={t('campaigns.resends.plan.intro')}
            >
                <View
                    role="radiogroup"
                    accessibilityLabel={t('campaigns.resends.plan.title')}
                    style={{ gap: spacing.sm }}
                >
                    {MODES.map(({ mode, icon }) => (
                        <ChoiceCard
                            key={mode}
                            testID={`resend-${mode}`}
                            icon={icon}
                            title={t(`campaigns.resends.plan.${mode}`)}
                            body={t(`campaigns.resends.plan.${mode}Hint`)}
                            selected={p.mode === mode}
                            onPress={() =>
                                onChange({
                                    ...p,
                                    mode,
                                    ...(mode === 'at' && !p.at
                                        ? { at: min.toISOString() }
                                        : {}),
                                })
                            }
                        >
                            {mode === 'at' ? (
                                <DateTimeField
                                    testID="resend-at-time"
                                    label={t('campaigns.resends.plan.when')}
                                    value={p.at ?? null}
                                    onChange={(at) => onChange({ ...p, at })}
                                    min={min}
                                    error={errors.at}
                                />
                            ) : undefined}
                        </ChoiceCard>
                    ))}
                </View>
            </FieldFrame>
            {p.mode !== 'off' ? (
                <>
                    <FieldFrame
                        label={t('campaigns.resends.plan.attempts')}
                        hint={
                            p.attempts === 1
                                ? undefined
                                : t('campaigns.resends.plan.attemptsHint')
                        }
                    >
                        <Segmented
                            testID="resend-attempts"
                            label={t('campaigns.resends.plan.attempts')}
                            value={p.attempts === 1 ? '1' : '2'}
                            onChange={(v) =>
                                onChange({ ...p, attempts: Number(v) })
                            }
                            options={(['1', '2'] as const).map((n) => ({
                                value: n,
                                label: t(
                                    'campaigns.resends.plan.attemptsValue',
                                    { count: Number(n) },
                                ),
                            }))}
                        />
                    </FieldFrame>
                    <DateTimeField
                        testID="resend-until"
                        label={t('campaigns.resends.plan.until')}
                        optional
                        value={p.until ?? null}
                        onChange={(until) => onChange({ ...p, until })}
                        min={p.mode === 'at' && p.at ? new Date(p.at) : min}
                        hint={t('campaigns.resends.plan.untilHint')}
                        error={errors.until}
                    />
                    <SheetText kind="note">
                        {t('campaigns.resends.plan.rules')}
                    </SheetText>
                </>
            ) : null}
        </View>
    );
}

/** What is wrong with a plan's fields, in words. */
export function planErrors(t: Translate, p: ResendPlan, earliest: Date) {
    const bad = planProblems(p, earliest);
    return {
        at: bad.includes('at') ? t('campaigns.resends.plan.eAt') : null,
        until: bad.includes('until')
            ? t('campaigns.resends.plan.eUntil')
            : null,
    };
}

/** The plan in one line. */
export function planSummary(
    t: Translate,
    p: ResendPlan,
    format: (at: string) => string,
): string {
    if (p.mode === 'off') return t('campaigns.resends.plan.sumOff');
    return [
        p.mode === 'at' && p.at
            ? t('campaigns.resends.plan.sumAt', { at: format(p.at) })
            : t('campaigns.resends.plan.sumAuto'),
        t('campaigns.resends.plan.sumAttempts', { count: p.attempts ?? 2 }),
        p.until
            ? t('campaigns.resends.plan.sumUntil', { at: format(p.until) })
            : null,
    ]
        .filter(Boolean)
        .join(' · ');
}

/**
 * The plan of a campaign with the button to change it: from the first person
 * Meta put off (or a plan somebody made) until the campaign ends.
 */
export function ResendPlanBlock({ campaign: c }: { campaign: Campaign }) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const tz = useTimeZone();
    const can = useCan();
    const me = useMe();
    const [open, setOpen] = useState(false);
    const p = c.resend_plan;
    const waiting = progressOf(c).waiting;
    if (
        !p || // a server without plans
        ['draft', 'completed', 'cancelled', 'failed'].includes(c.status) ||
        (!waiting && !isOwnPlan(p))
    )
        return null;
    return (
        <View testID="campaign-resend-plan" style={{ gap: spacing.xs }}>
            <SheetText kind="note">
                {planSummary(t, p, (at) => tz.format(at))}
            </SheetText>
            {can('campaigns.start') && !planReadOnly(me.data) ? (
                <SheetButton
                    plain
                    fit
                    icon={CalendarClock}
                    testID="resend-change"
                    label={t('campaigns.resends.plan.change')}
                    onPress={() => setOpen(true)}
                />
            ) : null}
            {open ? (
                <PlanSheet
                    campaign={c}
                    waiting={waiting}
                    onClose={() => setOpen(false)}
                />
            ) : null}
        </View>
    );
}

function PlanSheet({
    campaign: c,
    waiting,
    onClose,
}: {
    campaign: Campaign;
    waiting: number;
    onClose: () => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const set = useSetResendPlan(c.id);
    const [p, setP] = useState<ResendPlan>(c.resend_plan ?? DEFAULT_PLAN);
    const [tried, setTried] = useState(false);
    const earliest = earliestTry(
        c.progress,
        c.status === 'scheduled' && c.scheduled_at
            ? new Date(c.scheduled_at)
            : undefined,
    );
    // With nobody else to write to, giving up ends the campaign.
    const ends = p.mode === 'off' && progressOf(c).resendsOnly;
    const save = () => {
        setTried(true);
        if (planProblems(p, earliest).length) return;
        set.mutate(planBody(p), {
            onSuccess: (next) => {
                toast.show(
                    t(
                        next.status === 'completed'
                            ? 'campaigns.resends.plan.ended'
                            : 'campaigns.resends.plan.saved',
                    ),
                    'success',
                );
                onClose();
            },
        });
    };
    return (
        <NativeSheet
            visible
            testID="resend-plan-sheet"
            onClose={onClose}
            size="full"
            icon={CalendarClock}
            title={t('campaigns.resends.plan.dialogTitle')}
            subtitle={c.name}
            error={set.isError ? errorMessage(t, set.error) : undefined}
            action={{
                testID: 'resend-save',
                icon: ends ? CircleSlash : Save,
                label: t(
                    ends
                        ? 'campaigns.resends.plan.endNow'
                        : 'campaigns.resends.plan.save',
                ),
                destructive: ends,
                loading: set.isPending,
                onPress: save,
            }}
        >
            <ResendPlanFields
                value={p}
                onChange={(n) => {
                    set.reset();
                    setP(n);
                }}
                earliest={earliest}
                errors={tried ? planErrors(t, p, earliest) : {}}
            />
            {p.mode === 'off' ? (
                <SheetText>
                    {ends
                        ? t('campaigns.resends.plan.offEnds', {
                              count: waiting,
                          })
                        : t('campaigns.resends.plan.offLater')}
                </SheetText>
            ) : null}
        </NativeSheet>
    );
}
