import { useRouter } from 'expo-router';
import {
    ChevronRight,
    CircleCheck,
    Info,
    Trash2,
    TriangleAlert,
    Workflow,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    CellSeparator,
    GroupBox,
    NativeButton,
    ScrollBody,
    Segmented,
    StateView,
    useToast,
} from '@/ui/kit';

import {
    runTone,
    useAutomation,
    useAutomationRuns,
    useDeleteAutomation,
    type Automation,
    type AutomationRun,
} from './api';
import { ActiveSwitch } from './automation-list';
import { FlowCanvas, StepOutline } from './canvas';
import { countSteps, runReason, triggerDetail, triggerLabel } from './format';
import type { Step } from './graph';
import { Line, Note, Pill } from './parts';

type Tab = 'flow' | 'steps' | 'runs' | 'failures';

/** One automation: its trigger, the flow (canvas or list) and its runs. */
export function AutomationDetail({
    id,
    onDeleted,
}: {
    id: string;
    onDeleted?: () => void;
}) {
    const { t } = useI18n();
    const q = useAutomation(id);
    if (q.isPending) return <StateView kind="loading" />;
    if (!q.data)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, q.error)}
                onRetry={() => void q.refetch()}
            />
        );
    return (
        <Detail
            a={q.data}
            onDeleted={onDeleted}
            refreshing={q.isRefetching}
            onRefresh={() => void q.refetch()}
        />
    );
}

function Detail({
    a,
    onDeleted,
    refreshing,
    onRefresh,
}: {
    a: Automation;
    onDeleted?: () => void;
    refreshing: boolean;
    onRefresh: () => void;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const can = useCan();
    const toast = useToast();
    const del = useDeleteAutomation();
    const [tab, setTab] = useState<Tab>('flow');
    const detail = triggerDetail(t, a, intl);
    const steps = a.steps as Step[];

    const confirmDelete = () =>
        Alert.alert(
            t('automations.deleteTitle', { name: a.name }),
            t('automations.deleteBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('common.delete'),
                    style: 'destructive',
                    onPress: () =>
                        del.mutate(a.id, {
                            onSuccess: () => {
                                toast.show(t('automations.deleted'), 'success');
                                onDeleted?.();
                            },
                            onError: (err) =>
                                toast.show(errorMessage(t, err), 'error'),
                        }),
                },
            ],
        );

    return (
        <ScrollBody
            testID="automation-detail"
            refreshing={refreshing}
            onRefresh={onRefresh}
        >
            <GroupBox>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.md,
                    }}
                >
                    <View style={{ flex: 1, gap: spacing.xxs }}>
                        <Line role="headline">{a.name}</Line>
                        {a.description ? (
                            <Line role="subhead" muted>
                                {a.description}
                            </Line>
                        ) : null}
                    </View>
                    <ActiveSwitch automation={a} />
                </View>
            </GroupBox>
            <GroupBox title={t('automations.when')}>
                <View style={{ gap: spacing.xs }}>
                    <Line role="bodyStrong">
                        {triggerLabel(t, a.trigger_type)}
                    </Line>
                    {detail ? (
                        <Line role="subhead" muted>
                            {detail}
                        </Line>
                    ) : null}
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.xs,
                            marginTop: spacing.xs,
                        }}
                    >
                        <Pill
                            label={t('automations.stepsCount', {
                                count: countSteps(steps),
                            })}
                        />
                        <Pill
                            label={t('automations.runCount', {
                                count: a.run_count,
                            })}
                        />
                        {a.preset ? (
                            <Pill
                                tone="primary"
                                label={t('automations.fromPreset')}
                            />
                        ) : null}
                    </View>
                </View>
            </GroupBox>
            {a.setup.length > 0 ? (
                <Note
                    tone="warning"
                    icon={TriangleAlert}
                    title={t('automations.setupOpen')}
                    body={a.setup.map((s) => s.label).join('\n')}
                />
            ) : null}
            <Note
                icon={Info}
                title={t('automations.readOnlyNote')}
                testID="automations-readonly-note"
            />
            <Segmented
                testID="automation-tabs"
                label={t('automations.title')}
                value={tab}
                onChange={setTab}
                options={[
                    { value: 'flow', label: t('automations.tabs.flow') },
                    { value: 'steps', label: t('automations.tabs.steps') },
                    { value: 'runs', label: t('automations.tabs.runs') },
                    {
                        value: 'failures',
                        label: t('automations.tabs.failures'),
                    },
                ]}
            />
            {tab === 'flow' ? <FlowCanvas automation={a} /> : null}
            {tab === 'steps' ? (
                <GroupBox>
                    <StepOutline steps={steps} />
                </GroupBox>
            ) : null}
            {tab === 'runs' ? <Runs id={a.id} failed={false} /> : null}
            {tab === 'failures' ? <Runs id={a.id} failed /> : null}
            {can('automations.manage') ? (
                <GroupBox padded={false}>
                    <Pressable
                        testID="automation-delete"
                        role="button"
                        accessibilityLabel={t('automations.delete')}
                        disabled={del.isPending}
                        onPress={confirmDelete}
                        android_ripple={{ color: colors.border }}
                        style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            minHeight: 48,
                            paddingHorizontal: spacing.lg,
                            opacity: del.isPending ? 0.5 : 1,
                            backgroundColor:
                                pressed && Platform.OS === 'ios'
                                    ? colors.surfaceSunken
                                    : undefined,
                        })}
                    >
                        <Trash2 color={colors.danger} size={18} />
                        <Line color={colors.danger}>
                            {t('automations.delete')}
                        </Line>
                    </Pressable>
                </GroupBox>
            ) : null}
        </ScrollBody>
    );
}

function Runs({ id, failed }: { id: string; failed: boolean }) {
    const { t, intl } = useI18n();
    const router = useRouter();
    const runs = useAutomationRuns(id, failed);
    const items = runs.data?.pages.flatMap((p) => p.data) ?? [];
    if (runs.isPending) return <StateView kind="loading" />;
    if (runs.isError)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, runs.error)}
                onRetry={() => void runs.refetch()}
            />
        );
    return (
        <View
            testID={failed ? 'automation-failures' : 'automation-runs'}
            style={{ gap: 12 }}
        >
            {items.length === 0 && !runs.hasNextPage ? (
                failed ? (
                    <StateView
                        kind="empty"
                        icon={CircleCheck}
                        title={t('automations.runs.noFailures')}
                        body={t('automations.runs.noFailuresBody')}
                    />
                ) : (
                    <StateView
                        kind="empty"
                        icon={Workflow}
                        title={t('automations.runs.emptyTitle')}
                        body={t('automations.runs.emptyBody')}
                    />
                )
            ) : (
                <GroupBox padded={false}>
                    {items.map((r, i) => (
                        <View key={r.id}>
                            {i ? <CellSeparator inset={16} /> : null}
                            <RunRow
                                run={r}
                                intl={intl}
                                onPress={() =>
                                    router.push(
                                        `/automations/runs/${r.id}` as never,
                                    )
                                }
                            />
                        </View>
                    ))}
                </GroupBox>
            )}
            {runs.hasNextPage ? (
                <NativeButton
                    variant="text"
                    label={t('states.loadMore')}
                    loading={runs.isFetchingNextPage}
                    onPress={() => void runs.fetchNextPage()}
                    style={{ alignSelf: 'center' }}
                />
            ) : null}
        </View>
    );
}

function RunRow({
    run,
    intl,
    onPress,
}: {
    run: AutomationRun;
    intl: string;
    onPress: () => void;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const reason = runReason(t, run);
    const title = [run.phone, formatWhen(run.created_at, intl)]
        .filter(Boolean)
        .join(' · ');
    const status = t(`automations.runs.status.${run.status}`);
    return (
        <Pressable
            testID={`run-row-${run.id}`}
            role="button"
            accessibilityLabel={[title, status, reason]
                .filter(Boolean)
                .join(', ')}
            onPress={onPress}
            android_ripple={{ color: colors.border }}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                minHeight: 56,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                backgroundColor:
                    pressed && Platform.OS === 'ios'
                        ? colors.surfaceSunken
                        : undefined,
            })}
        >
            <View style={{ flex: 1, gap: 2 }}>
                <Line numberOfLines={1}>{title}</Line>
                {reason ? (
                    <Line role="footnote" muted numberOfLines={2}>
                        {reason}
                    </Line>
                ) : null}
            </View>
            <Pill tone={runTone(run.status)} label={status} />
            <ChevronRight color={colors.textMuted} size={16} />
        </Pressable>
    );
}
