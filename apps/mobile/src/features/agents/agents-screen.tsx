import { percent } from '@/features/campaigns/model';
import { RNHostView } from '@expo/ui';
import { Stack, useRouter } from 'expo-router';
import { Bot, Pencil, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { Pill } from '@/features/automations/parts';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    Avatar,
    Cell,
    CELL_INSET,
    Form,
    FormItem,
    FormSection,
    FormSwitch,
    FormTextField,
    HeaderTextButton,
    MAX_FONT_SCALE,
    NativeList,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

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

/**
 * What answers for a profile: Messora AI, the profile's own model, or the
 * company default (an own connection of the company).
 */
export function modelLabel(
    p: Pick<AIProfile, 'model' | 'system_ai'>,
    t: (k: MessageKey) => string,
): string {
    if (p.system_ai) return t('agents.systemAI');
    return p.model ?? t('agents.companyDefault');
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
    return (
        <NativeList
            testID="agents-list"
            query={list}
            data={list.data ?? []}
            keyExtractor={(p) => p.id}
            extraData={selectedId}
            header={<OfflineBanner />}
            separatorInset={CELL_INSET}
            empty={{
                icon: Bot,
                title: t('agents.empty'),
                body: t('agents.emptyHint'),
            }}
            renderItem={({ item }) => {
                const subtitle = [
                    item.phone_display || t('agents.noNumber'),
                    modelLabel(item, t),
                ].join(' · ');
                const status = t(`agents.status.${item.status}`);
                return (
                    <Cell
                        testID={`agent-${item.id}`}
                        leading={<Avatar name={item.name} size={52} />}
                        title={item.name}
                        subtitle={subtitle}
                        selected={item.id === selectedId}
                        accessibilityLabel={`${item.name}, ${status}, ${subtitle}`}
                        onPress={() => onSelect(item)}
                        accessories={
                            <Pill
                                tone={
                                    item.status === 'active'
                                        ? 'success'
                                        : 'neutral'
                                }
                                label={status}
                            />
                        }
                    />
                );
            }}
        />
    );
}

/**
 * An agent: status (pause or resume with ai.manage), its instructions
 * (editable with ai.manage), and a read-only summary of the model,
 * handoff rules, data collection, actions and disclosure, as a native
 * grouped form. `native` (phones) puts Save and Cancel of the
 * instructions in the native header; beside the list they are rows.
 */
export function AgentDetail({
    id,
    native = false,
}: {
    id: string;
    native?: boolean;
}) {
    const { t } = useI18n();
    const profile = useAIProfile(id);
    if (profile.isPending) return <StateView kind="loading" />;
    if (!profile.data)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, profile.error)}
                onRetry={() => void profile.refetch()}
            />
        );
    return <Detail p={profile.data} native={native} />;
}

function Detail({ p, native }: { p: AIProfile; native: boolean }) {
    const { t, intl } = useI18n();
    const can = useCan();
    const toast = useToast();
    const { colors } = useTheme();
    const update = useUpdateAIProfile(p.id);
    const [draft, setDraft] = useState<string | null>(null);
    const manage = can('ai.manage');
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
    const saveDraft = () =>
        draft !== null && save({ system_prompt: draft }, () => setDraft(null));
    const h = p.handoff;
    const handoff = [
        t('agents.onRequest'),
        h.on_low_confidence !== null
            ? t('agents.onLowConfidence', {
                  value: percent(h.on_low_confidence, intl),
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
    const editing = draft !== null;
    return (
        <>
            {native ? (
                <Stack.Screen
                    options={{
                        title: p.name,
                        headerLeft: editing
                            ? () => (
                                  <HeaderTextButton
                                      testID="agent-instructions-cancel"
                                      label={t('common.cancel')}
                                      onPress={() => setDraft(null)}
                                  />
                              )
                            : undefined,
                        headerRight: editing
                            ? () => (
                                  <HeaderTextButton
                                      testID="agent-instructions-save"
                                      label={t('common.save')}
                                      prominent
                                      loading={update.isPending}
                                      onPress={saveDraft}
                                  />
                              )
                            : undefined,
                    }}
                />
            ) : null}
            <Form testID="agent-detail">
                <FormSection
                    footer={p.phone_display ? undefined : t('agents.noNumber')}
                >
                    <FormItem
                        title={p.name}
                        subtitle={p.phone_display || undefined}
                        leading={<Avatar name={p.name} size={40} />}
                    />
                    {p.warnings.map((w) => (
                        <FormItem
                            key={w}
                            title={t(`agents.warnings.${w}`)}
                            leading={
                                <TriangleAlert
                                    color={colors.warning}
                                    size={20}
                                />
                            }
                        />
                    ))}
                </FormSection>
                <FormSection footer={t('agents.activeHint')}>
                    <FormSwitch
                        testID="agent-status"
                        label={t('agents.active')}
                        value={p.status === 'active'}
                        disabled={!manage || update.isPending}
                        onValueChange={(on) =>
                            save({ status: on ? 'active' : 'paused' })
                        }
                    />
                    <FormItem
                        title={t('agents.autoReply')}
                        trailing={
                            p.auto_reply
                                ? t('agents.autoReplyOn')
                                : t('agents.autoReplyOff')
                        }
                    />
                    <FormItem
                        title={t('agents.model')}
                        trailing={modelLabel(p, t)}
                    />
                </FormSection>
                <FormSection
                    title={t('agents.instructions')}
                    footer={
                        editing
                            ? t('agents.tokens', {
                                  count: approxTokens(draft),
                              })
                            : undefined
                    }
                >
                    {editing ? (
                        <FormTextField
                            testID="agent-instructions-input"
                            label={t('agents.instructions')}
                            hint={t('agents.instructionsHint')}
                            value={draft}
                            onChangeText={setDraft}
                            multiline
                            lines={8}
                            maxLength={100000}
                        />
                    ) : (
                        <RNHostView matchContents={{ vertical: true }}>
                            <View style={{ paddingVertical: 4 }}>
                                <Text
                                    selectable
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.body,
                                        {
                                            color: p.system_prompt
                                                ? colors.text
                                                : colors.textMuted,
                                        },
                                    ]}
                                >
                                    {p.system_prompt ||
                                        t('agents.instructionsEmpty')}
                                </Text>
                            </View>
                        </RNHostView>
                    )}
                    {manage && !editing ? (
                        <FormItem
                            testID="agent-instructions-edit"
                            title={t('agents.editInstructions')}
                            tone="accent"
                            leading={
                                <Pencil color={colors.primary} size={18} />
                            }
                            onPress={() => setDraft(p.system_prompt)}
                        />
                    ) : null}
                    {editing && !native ? (
                        <FormItem
                            testID="agent-instructions-save"
                            title={t('common.save')}
                            tone="accent"
                            onPress={saveDraft}
                        />
                    ) : null}
                    {editing && !native ? (
                        <FormItem
                            testID="agent-instructions-cancel"
                            title={t('common.cancel')}
                            onPress={() => setDraft(null)}
                        />
                    ) : null}
                </FormSection>
                <FormSection title={t('agents.handoff')}>
                    {handoff.map((line) => (
                        <FormItem key={line} title={line} />
                    ))}
                </FormSection>
                <FormSection footer={t('agents.webOnly')}>
                    <FormItem
                        title={t('agents.dataCollection')}
                        subtitle={
                            p.data_collection.enabled
                                ? t('agents.dataFields', {
                                      count: p.data_collection.fields.length,
                                  })
                                : t('agents.dataOff')
                        }
                    />
                    <FormItem
                        title={t('agents.actions')}
                        subtitle={
                            actions.length
                                ? actions.join(', ')
                                : t('agents.actionsNone')
                        }
                    />
                    <FormItem
                        title={t('agents.disclosure')}
                        subtitle={t(
                            `agents.disclosureModes.${p.disclosure_mode}`,
                        )}
                    />
                </FormSection>
            </Form>
        </>
    );
}

/** The agents module: list and detail, side by side on wide windows. */
export function AgentsScreen({ initialId }: { initialId?: string }) {
    const { t } = useI18n();
    const router = useRouter();
    const { colors } = useTheme();
    const { split, listWidth } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const list = (
        <AgentList
            selectedId={split ? selected : undefined}
            onSelect={(p) =>
                split
                    ? setSelected(p.id)
                    : router.push(`/agents/${p.id}` as never)
            }
        />
    );
    return (
        <View testID="agents-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('agents.title'),
                    headerLargeTitle: Platform.OS === 'ios',
                }}
            />
            {split ? (
                <View style={{ flex: 1, flexDirection: 'row' }}>
                    <View
                        style={{
                            width: listWidth,
                            borderRightWidth: 1,
                            borderRightColor: colors.border,
                        }}
                    >
                        {list}
                    </View>
                    <View style={{ flex: 1 }}>
                        {selected ? (
                            <AgentDetail key={selected} id={selected} />
                        ) : (
                            <StateView
                                kind="empty"
                                icon={Bot}
                                title={t('agents.select')}
                            />
                        )}
                    </View>
                </View>
            ) : (
                list
            )}
        </View>
    );
}
