import { useRouter } from 'expo-router';
import { CircleCheck, Info, Trash2, Workflow } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    Badge,
    Banner,
    Button,
    Card,
    EmptyState,
    ErrorState,
    ListRow,
    LoadingState,
    SegmentedControl,
    Text,
    useToast,
} from '@/ui';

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
    if (q.isPending) return <LoadingState />;
    if (!q.data)
        return (
            <ErrorState
                body={errorMessage(t, q.error)}
                onRetry={() => void q.refetch()}
            />
        );
    return <Detail a={q.data} onDeleted={onDeleted} />;
}

function Detail({ a, onDeleted }: { a: Automation; onDeleted?: () => void }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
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
        <ScrollView
            testID="automation-detail"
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
                    gap: spacing.md,
                }}
            >
                <View style={{ flex: 1, gap: spacing.xxs }}>
                    <Text variant="heading" role="heading">
                        {a.name}
                    </Text>
                    {a.description ? (
                        <Text color="textMuted">{a.description}</Text>
                    ) : null}
                </View>
                <ActiveSwitch automation={a} />
            </View>
            <Card>
                <View style={{ gap: spacing.xxs }}>
                    <Text variant="overline" color="textMuted">
                        {t('automations.when')}
                    </Text>
                    <Text variant="bodyStrong">
                        {triggerLabel(t, a.trigger_type)}
                    </Text>
                    {detail ? <Text color="textMuted">{detail}</Text> : null}
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.xs,
                            marginTop: spacing.xs,
                        }}
                    >
                        <Badge
                            tone="neutral"
                            label={t('automations.stepsCount', {
                                count: countSteps(steps),
                            })}
                        />
                        <Badge
                            tone="neutral"
                            label={t('automations.runCount', {
                                count: a.run_count,
                            })}
                        />
                        {a.preset ? (
                            <Badge
                                tone="primary"
                                label={t('automations.fromPreset')}
                            />
                        ) : null}
                    </View>
                </View>
            </Card>
            {a.setup.length > 0 ? (
                <Banner
                    tone="warning"
                    title={t('automations.setupOpen')}
                    body={a.setup.map((s) => s.label).join('\n')}
                />
            ) : null}
            <Banner
                tone="info"
                icon={Info}
                title={t('automations.readOnlyNote')}
                testID="automations-readonly-note"
            />
            <SegmentedControl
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
            {tab === 'steps' ? <StepOutline steps={steps} /> : null}
            {tab === 'runs' ? <Runs id={a.id} failed={false} /> : null}
            {tab === 'failures' ? <Runs id={a.id} failed /> : null}
            {can('automations.manage') ? (
                <Button
                    variant="ghost"
                    icon={Trash2}
                    label={t('automations.delete')}
                    onPress={confirmDelete}
                    loading={del.isPending}
                    testID="automation-delete"
                />
            ) : null}
        </ScrollView>
    );
}

function Runs({ id, failed }: { id: string; failed: boolean }) {
    const { t, intl } = useI18n();
    const router = useRouter();
    const runs = useAutomationRuns(id, failed);
    const items = runs.data?.pages.flatMap((p) => p.data) ?? [];
    if (runs.isPending) return <ActivityIndicator />;
    if (runs.isError)
        return (
            <ErrorState
                body={errorMessage(t, runs.error)}
                onRetry={() => void runs.refetch()}
            />
        );
    return (
        <View testID={failed ? 'automation-failures' : 'automation-runs'}>
            {items.length === 0 && !runs.hasNextPage ? (
                failed ? (
                    <EmptyState
                        icon={CircleCheck}
                        title={t('automations.runs.noFailures')}
                        body={t('automations.runs.noFailuresBody')}
                    />
                ) : (
                    <EmptyState
                        icon={Workflow}
                        title={t('automations.runs.emptyTitle')}
                        body={t('automations.runs.emptyBody')}
                    />
                )
            ) : null}
            {items.map((r) => (
                <RunRow
                    key={r.id}
                    run={r}
                    intl={intl}
                    onPress={() =>
                        router.push(`/automations/runs/${r.id}` as never)
                    }
                />
            ))}
            {runs.hasNextPage ? (
                <Button
                    variant="ghost"
                    label={t('states.loadMore')}
                    loading={runs.isFetchingNextPage}
                    onPress={() => void runs.fetchNextPage()}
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
    const reason = runReason(t, run);
    return (
        <ListRow
            testID={`run-row-${run.id}`}
            title={[run.phone, formatWhen(run.created_at, intl)]
                .filter(Boolean)
                .join(' · ')}
            subtitle={reason || undefined}
            trailing={
                <Badge
                    tone={runTone(run.status)}
                    label={t(`automations.runs.status.${run.status}`)}
                />
            }
            chevron
            onPress={onPress}
        />
    );
}
