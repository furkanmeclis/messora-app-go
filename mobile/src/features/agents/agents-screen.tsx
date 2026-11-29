import { useRouter } from 'expo-router';
import { Bot, Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, RefreshControl, ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Badge,
    Banner,
    Button,
    Card,
    EmptyState,
    ErrorState,
    ListRow,
    LoadingState,
    OfflineBanner,
    Screen,
    SplitView,
    SwitchRow,
    Text,
    TextField,
    useToast,
} from '@/ui';

import {
    useAIProfile,
    useAIProfiles,
    useUpdateAIProfile,
    type AIProfile,
} from './api';

/** A rough token count (four characters each), as the panel shows it. */
export function approxTokens(text: string): number {
    return Math.ceil(text.length / 4);
}

/** Allowed actions as labels (automation:<id> → "Run an automation"). */
export function actionLabels(
    actions: readonly string[],
    t: (k: MessageKey) => string,
): string[] {
    const known = new Set([
        'create_contact',
        'update_contact_fields',
        'add_tag',
        'assign_conversation',
        'add_internal_note',
    ]);
    const out: string[] = [];
    let automations = 0;
    for (const a of actions) {
        if (a.startsWith('automation:')) automations++;
        else if (known.has(a))
            out.push(t(`agents.actionKinds.${a}` as MessageKey));
        else out.push(a);
    }
    if (automations)
        out.push(
            `${t('agents.actionKinds.automation')}${automations > 1 ? ` ×${automations}` : ''}`,
        );
    return out;
}

function AgentList({
    selectedId,
    onSelect,
}: {
    selectedId?: string;
    onSelect: (p: AIProfile) => void;
}) {
    const { t } = useI18n();
    const list = useAIProfiles();
    if (list.isPending) return <LoadingState />;
    if (list.isError && !list.data)
        return (
            <ErrorState
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        );
    return (
        <FlatList
            testID="agents-list"
            data={list.data ?? []}
            keyExtractor={(p) => p.id}
            refreshControl={
                <RefreshControl
                    refreshing={list.isRefetching}
                    onRefresh={() => void list.refetch()}
                />
            }
            ListEmptyComponent={
                <EmptyState
                    icon={Bot}
                    title={t('agents.empty')}
                    body={t('agents.emptyHint')}
                />
            }
            renderItem={({ item }) => (
                <ListRow
                    testID={`agent-${item.id}`}
                    title={item.name}
                    subtitle={[
                        item.phone_display || t('agents.noNumber'),
                        item.model ?? t('agents.companyDefault'),
                    ].join(' · ')}
                    selected={item.id === selectedId}
                    chevron
                    onPress={() => onSelect(item)}
                    trailing={
                        <Badge
                            tone={
                                item.status === 'active' ? 'success' : 'neutral'
                            }
                            label={t(`agents.status.${item.status}`)}
                        />
                    }
                />
            )}
        />
    );
}

function Row({ label, value }: { label: string; value: string }) {
    const { spacing } = useTheme();
    return (
        <View style={{ gap: spacing.xxs }}>
            <Text variant="caption" color="textMuted">
                {label}
            </Text>
            <Text>{value}</Text>
        </View>
    );
}

/**
 * An agent: status (pause or resume with ai.manage), its instructions
 * (editable with ai.manage), and a read-only summary of the model,
 * handoff rules, data collection, actions and disclosure.
 */
export function AgentDetail({ id }: { id: string }) {
    const { t } = useI18n();
    const can = useCan();
    const toast = useToast();
    const { spacing } = useTheme();
    const profile = useAIProfile(id);
    const update = useUpdateAIProfile(id);
    const [draft, setDraft] = useState<string | null>(null);
    const manage = can('ai.manage');
    if (profile.isPending) return <LoadingState />;
    if (!profile.data)
        return (
            <ErrorState
                body={errorMessage(t, profile.error)}
                onRetry={() => void profile.refetch()}
            />
        );
    const p = profile.data;
    const save = (
        patch: Parameters<typeof update.mutate>[0],
        done?: () => void,
    ) =>
        update.mutate(patch, {
            onSuccess: () => {
                toast.show(t('agents.saved'), 'success');
                done?.();
            },
            onError: (e) => toast.show(errorMessage(t, e), 'error'),
        });
    const h = p.handoff;
    const handoff = [
        t('agents.onRequest'),
        h.on_low_confidence !== null
            ? t('agents.onLowConfidence', {
                  value: `${Math.round(h.on_low_confidence * 100)}%`,
              })
            : null,
        h.on_no_answer ? t('agents.onNoAnswer') : null,
        h.on_unauthorized_action ? t('agents.onUnauthorized') : null,
        h.on_critical_intents.length
            ? t('agents.criticalIntents', {
                  intents: h.on_critical_intents.join(', '),
              })
            : null,
        t(`agents.takeover.${h.on_human_takeover ?? 'off'}`),
    ].filter(Boolean) as string[];
    const actions = actionLabels(p.allowed_actions, t);
    return (
        <ScrollView
            testID="agent-detail"
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
            keyboardShouldPersistTaps="handled"
        >
            <View style={{ gap: spacing.xs }}>
                <Text variant="heading" role="heading">
                    {p.name}
                </Text>
                <Text color="textMuted">
                    {p.phone_display || t('agents.noNumber')}
                </Text>
            </View>
            {p.warnings.map((w) => (
                <Banner
                    key={w}
                    tone="warning"
                    title={t(`agents.warnings.${w}`)}
                />
            ))}
            <Card>
                <SwitchRow
                    testID="agent-status"
                    title={t('agents.active')}
                    subtitle={t('agents.activeHint')}
                    value={p.status === 'active'}
                    disabled={!manage || update.isPending}
                    onValueChange={(on) =>
                        save({ status: on ? 'active' : 'paused' })
                    }
                />
                <Row
                    label={t('agents.autoReply')}
                    value={
                        p.auto_reply
                            ? t('agents.autoReplyOn')
                            : t('agents.autoReplyOff')
                    }
                />
                <Row
                    label={t('agents.model')}
                    value={p.model ?? t('agents.companyDefault')}
                />
            </Card>
            <Card>
                <Text variant="bodyStrong">{t('agents.instructions')}</Text>
                {draft !== null ? (
                    <>
                        <TextField
                            testID="agent-instructions-input"
                            label={t('agents.instructions')}
                            hint={t('agents.instructionsHint')}
                            value={draft}
                            onChangeText={setDraft}
                            multiline
                            maxLength={100000}
                            style={{ minHeight: 200, textAlignVertical: 'top' }}
                        />
                        <Text variant="caption" color="textMuted">
                            {t('agents.tokens', { count: approxTokens(draft) })}
                        </Text>
                        <View
                            style={{
                                flexDirection: 'row',
                                gap: spacing.sm,
                                flexWrap: 'wrap',
                            }}
                        >
                            <Button
                                testID="agent-instructions-save"
                                label={t('common.save')}
                                loading={update.isPending}
                                onPress={() =>
                                    save({ system_prompt: draft }, () =>
                                        setDraft(null),
                                    )
                                }
                            />
                            <Button
                                variant="secondary"
                                label={t('common.cancel')}
                                onPress={() => setDraft(null)}
                            />
                        </View>
                    </>
                ) : (
                    <>
                        <Text
                            selectable
                            color={p.system_prompt ? 'text' : 'textMuted'}
                        >
                            {p.system_prompt || t('agents.instructionsEmpty')}
                        </Text>
                        {manage ? (
                            <Button
                                testID="agent-instructions-edit"
                                variant="secondary"
                                icon={Pencil}
                                label={t('agents.editInstructions')}
                                onPress={() => setDraft(p.system_prompt)}
                            />
                        ) : null}
                    </>
                )}
            </Card>
            <Card>
                <Text variant="bodyStrong">{t('agents.handoff')}</Text>
                {handoff.map((line) => (
                    <Text key={line} variant="caption" color="textMuted">
                        {'• '}
                        {line}
                    </Text>
                ))}
            </Card>
            <Card>
                <Row
                    label={t('agents.dataCollection')}
                    value={
                        p.data_collection.enabled
                            ? t('agents.dataFields', {
                                  count: p.data_collection.fields.length,
                              })
                            : t('agents.dataOff')
                    }
                />
                <Row
                    label={t('agents.actions')}
                    value={
                        actions.length
                            ? actions.join(', ')
                            : t('agents.actionsNone')
                    }
                />
                <Row
                    label={t('agents.disclosure')}
                    value={t(`agents.disclosureModes.${p.disclosure_mode}`)}
                />
            </Card>
            <Text variant="caption" color="textMuted">
                {t('agents.webOnly')}
            </Text>
        </ScrollView>
    );
}

/** The agents module: list and detail, side by side on wide windows. */
export function AgentsScreen({ initialId }: { initialId?: string }) {
    const { t } = useI18n();
    const router = useRouter();
    const { split } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    return (
        <Screen testID="agents-screen" title={t('agents.title')} scroll={false}>
            <OfflineBanner />
            <View style={{ flex: 1 }}>
                <SplitView
                    list={
                        <AgentList
                            selectedId={split ? selected : undefined}
                            onSelect={(p) =>
                                split
                                    ? setSelected(p.id)
                                    : router.push(`/agents/${p.id}` as never)
                            }
                        />
                    }
                    detail={
                        selected ? (
                            <AgentDetail key={selected} id={selected} />
                        ) : (
                            <EmptyState icon={Bot} title={t('agents.select')} />
                        )
                    }
                />
            </View>
        </Screen>
    );
}
