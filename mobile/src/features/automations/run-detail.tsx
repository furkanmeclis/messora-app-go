import { ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import { Badge, Banner, Card, ErrorState, LoadingState, Text } from '@/ui';

import { runTone, useAutomation, useAutomationRun } from './api';
import { FlowCanvas, StepOutline } from './canvas';
import { runReason, stepLabel } from './format';
import type { Step } from './graph';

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
    const { spacing } = useTheme();
    const run = useAutomationRun(id);
    const automation = useAutomation(run.data?.automation_id);
    if (run.isPending) return <LoadingState />;
    if (!run.data)
        return (
            <ErrorState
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
    return (
        <ScrollView
            testID="run-detail"
            contentContainerStyle={{
                padding: spacing.lg,
                gap: spacing.md,
                paddingBottom: spacing.xxl,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    flexWrap: 'wrap',
                }}
            >
                <Badge
                    tone={runTone(r.status)}
                    label={t(`automations.runs.status.${r.status}`)}
                />
                {a ? <Text variant="bodyStrong">{a.name}</Text> : null}
            </View>
            <Card>
                <View style={{ gap: spacing.xxs }}>
                    {r.phone ? (
                        <Text>
                            {t('automations.runs.contact')}: {r.phone}
                        </Text>
                    ) : null}
                    <Text color="textMuted">
                        {t('automations.runs.started', {
                            time: formatWhen(r.created_at, intl),
                        })}
                    </Text>
                    {r.finished_at ? (
                        <Text color="textMuted">
                            {t('automations.runs.finished', {
                                time: formatWhen(r.finished_at, intl),
                            })}
                        </Text>
                    ) : null}
                    {r.resume_at ? (
                        <Text color="textMuted">
                            {t('automations.runs.resumes', {
                                time: formatWhen(r.resume_at, intl),
                            })}
                        </Text>
                    ) : null}
                </View>
            </Card>
            {r.status === 'failed' && reason ? (
                <Banner
                    tone="danger"
                    title={t('automations.runs.error')}
                    body={reason}
                    testID="run-error"
                />
            ) : null}
            {a ? (
                <>
                    <Text variant="overline" color="textMuted">
                        {t('automations.canvas.trace')}
                    </Text>
                    {visited.length === 0 ? (
                        <Text color="textMuted">
                            {t('automations.canvas.noTrace')}
                        </Text>
                    ) : null}
                    <FlowCanvas
                        automation={a}
                        visited={visited}
                        stopId={stopId}
                        height={360}
                    />
                    <StepOutline steps={a.steps as Step[]} visited={visited} />
                </>
            ) : null}
            <Text variant="overline" color="textMuted">
                {t('automations.runs.executed')}
            </Text>
            {(r.steps ?? []).length === 0 ? (
                <Text color="textMuted">{t('automations.runs.noStepYet')}</Text>
            ) : null}
            {(r.steps ?? []).map((s, i) => {
                const err =
                    typeof s.detail.error === 'string' ? s.detail.error : '';
                return (
                    <View
                        key={`${s.pc}-${i}`}
                        testID={`run-step-${i}`}
                        accessible
                        style={{
                            flexDirection: 'row',
                            gap: spacing.sm,
                            alignItems: 'flex-start',
                        }}
                    >
                        <View style={{ flex: 1, gap: 2 }}>
                            <Text variant="bodyStrong">
                                {stepLabel(t, s.action)}
                            </Text>
                            <Text variant="caption" color="textMuted">
                                {formatWhen(s.created_at, intl)}
                            </Text>
                            {err ? (
                                <Text variant="caption" color="danger">
                                    {err}
                                </Text>
                            ) : null}
                        </View>
                        <Badge
                            tone={OUTCOME_TONE[s.outcome]}
                            label={t(`automations.runs.outcome.${s.outcome}`)}
                        />
                    </View>
                );
            })}
        </ScrollView>
    );
}
