import { CircleAlert } from 'lucide-react-native';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { contactAddress } from '@/features/contacts/label';
import { useI18n } from '@/i18n/i18n';
import {
    BoxRow,
    CellSeparator,
    GroupBox,
    ScrollBody,
    SheetIcon,
    StateView,
} from '@/ui/kit';

import { useAutomation, useAutomationRun } from './api';
import { FlowView } from './canvas';
import { runReason, stepLabel } from './format';
import { runLook, stepLook } from './look';
import { Line, Note, Pill } from './parts';

const OUTCOME_TONE = {
    ok: 'success',
    skipped: 'neutral',
    failed: 'danger',
    waiting: 'warning',
    retrying: 'warning',
} as const;

/**
 * One run: status, times, the reason it failed, its path through
 * the flow (the steps it ran stay lit) and each executed step with its outcome.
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
    const look = runLook(r.status);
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
            grouped
            refreshing={run.isRefetching}
            onRefresh={() => void run.refetch()}
        >
            <GroupBox padded={false}>
                <BoxRow
                    strong
                    leading={<SheetIcon icon={look.icon} tone={look.tone} />}
                    title={t(`automations.runs.status.${r.status}`)}
                    note={[
                        a?.name,
                        contactAddress(r)
                            ? `${t('automations.runs.contact')}: ${contactAddress(r)}`
                            : '',
                        t('automations.runs.started', {
                            time: formatWhen(r.created_at, intl),
                        }),
                        r.finished_at
                            ? t('automations.runs.finished', {
                                  time: formatWhen(r.finished_at, intl),
                              })
                            : '',
                        r.resume_at
                            ? t('automations.runs.resumes', {
                                  time: formatWhen(r.resume_at, intl),
                              })
                            : '',
                    ]
                        .filter(Boolean)
                        .join('\n')}
                    noteLines={0}
                />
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
                <View style={{ gap: spacing.xs }}>
                    <View style={{ paddingHorizontal: spacing.lg }}>
                        <Line role="footnote" muted>
                            {t(
                                visited.length
                                    ? 'automations.canvas.trace'
                                    : 'automations.canvas.noTrace',
                            )}
                        </Line>
                    </View>
                    <FlowView
                        automation={a}
                        visited={visited}
                        stopId={stopId}
                    />
                </View>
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
                            {i ? <CellSeparator inset={62} /> : null}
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
                                    gap: spacing.md,
                                    alignItems: 'center',
                                    paddingHorizontal: spacing.lg,
                                    paddingVertical: spacing.md,
                                }}
                            >
                                <SheetIcon
                                    icon={stepLook(s.action).icon}
                                    tone={stepLook(s.action).tone}
                                />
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
