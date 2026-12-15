import { useRouter } from 'expo-router';
import {
    CircleCheck,
    Power,
    Trash2,
    TriangleAlert,
    Workflow,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { contactAddress } from '@/features/contacts/label';
import { useI18n } from '@/i18n/i18n';
import {
    BoxRow,
    BoxRows,
    FilterChip,
    GroupBox,
    NativeButton,
    ScrollBody,
    Segmented,
    SheetIcon,
    SheetRow,
    StateView,
    useToast,
} from '@/ui/kit';

import {
    useAutomation,
    useAutomationRuns,
    useDeleteAutomation,
    type Automation,
} from './api';
import { ActiveSwitch } from './automation-list';
import { FlowView } from './canvas';
import { runReason } from './format';
import { runLook } from './look';
import { Line, Note } from './parts';

type Tab = 'flow' | 'runs';

/** One automation: whether it is on, what it does and how it ran. */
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
    const { spacing } = useTheme();
    const can = useCan();
    const toast = useToast();
    const del = useDeleteAutomation();
    const [tab, setTab] = useState<Tab>('flow');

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
            grouped
            refreshing={refreshing}
            onRefresh={onRefresh}
        >
            <GroupBox>
                <View style={{ gap: spacing.md }}>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.md,
                        }}
                    >
                        <SheetIcon
                            icon={Power}
                            tone={a.active ? 'success' : 'neutral'}
                        />
                        <View style={{ flex: 1, gap: 2 }}>
                            <Line role="headline">
                                {t(
                                    a.active
                                        ? 'automations.on'
                                        : 'automations.off',
                                )}
                            </Line>
                            <Line role="footnote" muted>
                                {t(
                                    a.active
                                        ? 'automations.works'
                                        : 'automations.stopped',
                                )}
                            </Line>
                        </View>
                        {can('automations.manage') ? (
                            <ActiveSwitch automation={a} />
                        ) : null}
                    </View>
                    {a.description ? (
                        <Line role="subhead">{a.description}</Line>
                    ) : null}
                    <Line role="footnote" muted>
                        {[
                            t('automations.runCount', { count: a.run_count }),
                            a.last_run_at
                                ? t('automations.lastRun', {
                                      when: formatWhen(a.last_run_at, intl),
                                  })
                                : t('automations.neverRun'),
                        ].join(' · ')}
                    </Line>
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
            <Segmented
                testID="automation-tabs"
                label={a.name}
                value={tab}
                onChange={setTab}
                options={[
                    { value: 'flow', label: t('automations.tabs.flow') },
                    { value: 'runs', label: t('automations.tabs.runs') },
                ]}
            />
            {tab === 'flow' ? <FlowView automation={a} /> : <Runs id={a.id} />}
            {tab === 'flow' ? (
                <View
                    testID="automations-readonly-note"
                    style={{ paddingHorizontal: spacing.lg }}
                >
                    <Line role="footnote" muted>
                        {t('automations.editOnWeb')}
                    </Line>
                </View>
            ) : null}
            {can('automations.manage') ? (
                <GroupBox padded={false}>
                    <SheetRow
                        testID="automation-delete"
                        icon={Trash2}
                        destructive
                        title={t('automations.delete')}
                        disabled={del.isPending}
                        onPress={confirmDelete}
                    />
                </GroupBox>
            ) : null}
        </ScrollBody>
    );
}

function Runs({ id }: { id: string }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const [failed, setFailed] = useState(false);
    const router = useRouter();
    const runs = useAutomationRuns(id, failed);
    const items = runs.data?.pages.flatMap((p) => p.data) ?? [];
    const filter = (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <FilterChip
                label={t('automations.runs.all')}
                selected={!failed}
                onPress={() => setFailed(false)}
            />
            <FilterChip
                testID="runs-failed-only"
                label={t('automations.runs.failedOnly')}
                selected={failed}
                onPress={() => setFailed(true)}
            />
        </View>
    );
    if (runs.isPending || runs.isError)
        return (
            <View style={{ gap: spacing.md }}>
                {filter}
                {runs.isPending ? (
                    <StateView kind="loading" />
                ) : (
                    <StateView
                        kind="error"
                        body={errorMessage(t, runs.error)}
                        onRetry={() => void runs.refetch()}
                    />
                )}
            </View>
        );
    return (
        <View
            testID={failed ? 'automation-failures' : 'automation-runs'}
            style={{ gap: spacing.md }}
        >
            {filter}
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
                    <BoxRows>
                        {items.map((r) => {
                            const look = runLook(r.status);
                            return (
                                <BoxRow
                                    key={r.id}
                                    testID={`run-row-${r.id}`}
                                    leading={
                                        <SheetIcon
                                            icon={look.icon}
                                            tone={look.tone}
                                        />
                                    }
                                    title={
                                        contactAddress(r) ||
                                        t(`automations.runs.status.${r.status}`)
                                    }
                                    note={[
                                        [
                                            contactAddress(r) &&
                                                t(
                                                    `automations.runs.status.${r.status}`,
                                                ),
                                            formatWhen(r.created_at, intl),
                                        ]
                                            .filter(Boolean)
                                            .join(' · '),
                                        runReason(t, r),
                                    ]
                                        .filter(Boolean)
                                        .join('\n')}
                                    noteLines={3}
                                    onPress={() =>
                                        router.push(
                                            `/automations/runs/${r.id}` as never,
                                        )
                                    }
                                />
                            );
                        })}
                    </BoxRows>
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
