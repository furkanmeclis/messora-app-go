import { CircleAlert } from 'lucide-react-native';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import { CellSeparator, GroupBox, ScrollBody, StateView } from '@/ui/kit';

import { runTone, useAutomation, useAutomationRun } from './api';
import { FlowCanvas, StepOutline } from './canvas';
import { runReason, stepLabel } from './format';
import type { Step } from './graph';
import { Line, Note, Pill } from './parts';

const OUTCOME_TONE = {
    ok: 'success',
    skipped: 'neutral',
    failed: 'danger',
    waiting: 'warning',
    retrying: 'warning',
} as const;

/**
 * One run: status, times, the reason it failed, its path on the canvas
 * (the steps it ran stay lit) and each executed step with its outcome.
 */
export function RunDetail({ id }: { id: string }) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const run = useAutomationRun(id);
    const automation = useAutomation(run.data?.automation_id);
    if (run.isPending) return <StateView kind="loading" />;
    if (!run.data)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, run.error)}
                onRetry={() => void run.refetch()}
            />
        );
    const r = run.data;
    const reason = runReason(t, r);
    const visited = r.visited ?? [];
    const stopId =
        r.status === 'failed' || r.status === 'waiting'
            ? visited[visited.length - 1]
            : undefined;
    const a = automation.data;
    const steps = r.steps ?? [];
    return (
        <ScrollBody
            testID="run-detail"
            refreshing={run.isRefetching}
            onRefresh={() => void run.refetch()}
        >
            <GroupBox>
                <View style={{ gap: spacing.xs }}>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            flexWrap: 'wrap',
                        }}
                    >
                        <Pill
                            tone={runTone(r.status)}
                            label={t(`automations.runs.status.${r.status}`)}
                        />
                        {a ? <Line role="headline">{a.name}</Line> : null}
                    </View>
                    {r.phone ? (
                        <Line selectable>
                            {t('automations.runs.contact')}: {r.phone}
                        </Line>
                    ) : null}
                    <Line role="subhead" muted>
                        {t('automations.runs.started', {
                            time: formatWhen(r.created_at, intl),
                        })}
                    </Line>
                    {r.finished_at ? (
                        <Line role="subhead" muted>
                            {t('automations.runs.finished', {
                                time: formatWhen(r.finished_at, intl),
                            })}
                        </Line>
                    ) : null}
                    {r.resume_at ? (
                        <Line role="subhead" muted>
                            {t('automations.runs.resumes', {
                                time: formatWhen(r.resume_at, intl),
                            })}
                        </Line>
                    ) : null}
                </View>
            </GroupBox>
            {r.status === 'failed' && reason ? (
                <Note
                    tone="danger"
                    icon={CircleAlert}
                    title={t('automations.runs.error')}
                    body={reason}
                    testID="run-error"
                />
            ) : null}
            {a ? (
                <GroupBox
                    title={t('automations.canvas.trace')}
                    footer={
                        visited.length === 0
                            ? t('automations.canvas.noTrace')
                            : undefined
                    }
                    padded={false}
                >
                    <FlowCanvas
                        automation={a}
                        visited={visited}
                        stopId={stopId}
                        height={360}
                    />
                </GroupBox>
            ) : null}
            {a ? (
                <GroupBox>
                    <StepOutline steps={a.steps as Step[]} visited={visited} />
                </GroupBox>
            ) : null}
            <GroupBox
                title={t('automations.runs.executed')}
                padded={steps.length === 0}
            >
                {steps.length === 0 ? (
                    <Line muted>{t('automations.runs.noStepYet')}</Line>
                ) : null}
                {steps.map((s, i) => {
                    const err =
                        typeof s.detail.error === 'string'
                            ? s.detail.error
                            : '';
                    const outcome = t(`automations.runs.outcome.${s.outcome}`);
                    return (
                        <View key={`${s.pc}-${i}`}>
                            {i ? <CellSeparator inset={16} /> : null}
                            <View
                                testID={`run-step-${i}`}
                                accessible
                                accessibilityLabel={[
                                    stepLabel(t, s.action),
                                    formatWhen(s.created_at, intl),
                                    outcome,
                                    err,
                                ]
                                    .filter(Boolean)
                                    .join(', ')}
                                style={{
                                    flexDirection: 'row',
                                    gap: spacing.sm,
                                    alignItems: 'flex-start',
                                    paddingHorizontal: spacing.lg,
                                    paddingVertical: spacing.md,
                                }}
                            >
                                <View style={{ flex: 1, gap: 2 }}>
                                    <Line role="bodyStrong">
                                        {stepLabel(t, s.action)}
                                    </Line>
                                    <Line role="footnote" muted>
                                        {formatWhen(s.created_at, intl)}
                                    </Line>
                                    {err ? (
                                        <Line
                                            role="footnote"
                                            color={colors.danger}
                                        >
                                            {err}
                                        </Line>
                                    ) : null}
                                </View>
                                <Pill
                                    tone={OUTCOME_TONE[s.outcome]}
                                    label={outcome}
                                />
                            </View>
                        </View>
                    );
                })}
            </GroupBox>
        </ScrollBody>
    );
}
