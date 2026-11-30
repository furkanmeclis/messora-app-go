import { randomUUID } from 'expo-crypto';
import { Braces, Images, Plus, Save, Send, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { libraryAssetUrl, useAuthHeaders } from '@/features/inbox/media';
import {
    definitionView,
    TemplateMessage,
} from '@/features/inbox/template-view';
import { variablesOf } from '@/features/inbox/templates';
import { LibraryPicker } from '@/features/library/picker';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Banner,
    Button,
    Chip,
    ChipRow,
    IconButton,
    LoadingState,
    SegmentedControl,
    Text,
    TextField,
    useToast,
} from '@/ui';

import {
    useCreateTemplate,
    useDeleteDraft,
    useSampleFromLibrary,
    useSaveDraft,
    useTemplate,
    useTemplateDefaults,
    useTemplateDraft,
    useWhatsAppAccounts,
} from './api';
import {
    BUTTON_TYPES,
    canAddButton,
    createRequest,
    draftFromSaved,
    draftRequest,
    emptyDraft,
    HEADER_KINDS,
    isStandard,
    nextVariable,
    previewTemplate,
    sampleValues,
    validateDraft,
    type ButtonDraft,
    type ButtonType,
    type Draft,
    type HeaderKind,
} from './draft';

const MEDIA_KIND = {
    IMAGE: 'image',
    VIDEO: 'video',
    DOCUMENT: 'document',
} as const;

function Group({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    const { colors, spacing, radius } = useTheme();
    return (
        <View
            style={{
                gap: spacing.md,
                padding: spacing.md,
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
            }}
        >
            <Text variant="overline" color="textMuted" role="heading">
                {title}
            </Text>
            {children}
        </View>
    );
}

/**
 * The template builder for standard templates: basics, header (text or a
 * library file as Meta's example), body with variables and examples,
 * footer, buttons, a live preview, drafts and submitting for review.
 * New templates start from the workspace's template defaults.
 */
export function TemplateBuilder({
    draftId,
    fromTemplateId,
    onDone,
}: {
    /** Open a saved draft. */
    draftId?: string;
    /** Start from an existing template's content. */
    fromTemplateId?: string;
    /** After submitting: the new template's id. */
    onDone: (templateId?: string) => void;
}) {
    const accounts = useWhatsAppAccounts();
    const defaults = useTemplateDefaults();
    const saved = useTemplateDraft(draftId);
    const source = useTemplate(fromTemplateId);
    const ready =
        accounts.isFetched &&
        !defaults.isPending &&
        (!draftId || saved.isFetched) &&
        (!fromTemplateId || source.isFetched);
    if (!ready) return <LoadingState />;
    const list = accounts.data ?? [];
    const account = list.length === 1 ? list[0]!.id : '';
    const base = saved.data ?? source.data;
    const initial = base
        ? draftFromSaved(account, base, defaults.data)
        : emptyDraft(account, defaults.data);
    if (source.data) {
        initial.account_id = source.data.account_id;
        // Meta's example handles belong to the original submission.
        initial.headerHandle = '';
    }
    return (
        <BuilderForm
            initial={initial}
            draftId={draftId}
            accounts={list}
            unsupported={Boolean(base && !isStandard(base.components))}
            onDone={onDone}
        />
    );
}

function BuilderForm({
    initial,
    draftId: initialDraftId,
    accounts: accountList,
    unsupported,
    onDone,
}: {
    initial: Draft;
    draftId?: string;
    accounts: { id: string; name: string }[];
    unsupported: boolean;
    onDone: (templateId?: string) => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const me = useMe();
    const { split } = useLayout();
    const { colors, spacing } = useTheme();
    const create = useCreateTemplate();
    const saveDraft = useSaveDraft();
    const deleteDraft = useDeleteDraft();
    const sample = useSampleFromLibrary();
    const [draftId, setDraftId] = useState(initialDraftId);
    const [d, setD] = useState<Draft>(initial);
    const [showErrors, setShowErrors] = useState(false);
    const [picking, setPicking] = useState(false);
    const [idem, setIdem] = useState(() => randomUUID());
    const readOnly = planReadOnly(me.data);
    const accounts = { data: accountList };

    const errors = useMemo(() => validateDraft(t, d), [d, t]);
    const preview = useMemo(() => previewTemplate(d), [d]);

    const set = (patch: Partial<Draft>) => {
        setD((x) => ({ ...x, ...patch }));
        // A changed request is a new submission.
        setIdem(randomUUID());
    };
    const err = (k: string) => (showErrors ? errors[k] : undefined);
    const named = d.format === 'NAMED';
    const headerVars = d.headerKind === 'TEXT' ? variablesOf(d.header) : [];
    const bodyVars = variablesOf(d.body);
    const setExample = (k: string, v: string) =>
        set({ examples: { ...d.examples, [k]: v } });
    const setButton = (i: number, patch: Partial<ButtonDraft>) =>
        set({
            buttons: d.buttons.map((b, j) =>
                j === i ? { ...b, ...patch } : b,
            ),
        });
    const addButton = (type: ButtonType) =>
        set({
            buttons: [
                ...d.buttons,
                {
                    key: Math.max(0, ...d.buttons.map((b) => b.key)) + 1,
                    type,
                    text: '',
                    value: '',
                    example: '',
                },
            ],
        });
    const mediaKind =
        d.headerKind === 'IMAGE' ||
        d.headerKind === 'VIDEO' ||
        d.headerKind === 'DOCUMENT'
            ? MEDIA_KIND[d.headerKind]
            : undefined;

    const submit = () => {
        setShowErrors(true);
        if (Object.keys(errors).length > 0) {
            toast.show(t('templates.builder.problems'), 'error');
            return;
        }
        create.mutate(
            { body: createRequest(d), idempotencyKey: idem },
            {
                onSuccess: (tpl) => {
                    toast.show(t('templates.builder.submitted'), 'success');
                    // The submitted draft is done (as in the panel).
                    if (draftId) deleteDraft.mutate(draftId);
                    onDone(tpl.id);
                },
                onError: (e) => toast.show(errorMessage(t, e), 'error'),
            },
        );
    };
    const save = () =>
        saveDraft.mutate(
            { body: draftRequest(d), replaces: draftId },
            {
                onSuccess: (x) => {
                    setDraftId(x.id);
                    toast.show(t('templates.drafts.saved'), 'success');
                },
                onError: (e) => toast.show(errorMessage(t, e), 'error'),
            },
        );

    const form = (
        <View style={{ gap: spacing.lg }}>
            {readOnly ? (
                <Banner
                    tone="warning"
                    title={t('templates.builder.readOnly')}
                />
            ) : null}
            {unsupported ? (
                <Banner
                    tone="warning"
                    title={t('templates.drafts.unsupported')}
                />
            ) : null}
            {(accounts.data?.length ?? 0) === 0 ? (
                <Banner
                    tone="warning"
                    title={t('templates.builder.noAccounts')}
                />
            ) : null}
            <Text variant="caption" color="textMuted">
                {t('templates.builder.scope')}
            </Text>

            <Group title={t('templates.builder.basics')}>
                {(accounts.data?.length ?? 0) > 1 ? (
                    <View style={{ gap: spacing.xs }}>
                        <Text variant="label">
                            {t('templates.builder.account')}
                        </Text>
                        <ChipRow>
                            {accounts.data!.map((a) => (
                                <Chip
                                    key={a.id}
                                    testID={`builder-account-${a.id}`}
                                    label={a.name}
                                    selected={d.account_id === a.id}
                                    onPress={() =>
                                        set({
                                            account_id: a.id,
                                            // Example handles are per account.
                                            headerHandle:
                                                a.id === d.account_id
                                                    ? d.headerHandle
                                                    : '',
                                            headerAsset:
                                                a.id === d.account_id
                                                    ? d.headerAsset
                                                    : undefined,
                                        })
                                    }
                                />
                            ))}
                        </ChipRow>
                        {err('account_id') ? (
                            <Text variant="caption" color="danger">
                                {err('account_id')}
                            </Text>
                        ) : null}
                    </View>
                ) : null}
                <TextField
                    testID="builder-name"
                    label={t('templates.builder.name')}
                    hint={t('templates.builder.nameHint')}
                    error={err('name')}
                    value={d.name}
                    autoCapitalize="none"
                    autoCorrect={false}
                    onChangeText={(v) =>
                        set({
                            name: v
                                .toLowerCase()
                                .replace(/[\s-]+/g, '_')
                                .replace(/[^a-z0-9_]/g, ''),
                        })
                    }
                />
                <TextField
                    testID="builder-language"
                    label={t('templates.builder.language')}
                    hint={t('templates.builder.languageHint')}
                    error={err('language')}
                    value={d.language}
                    autoCapitalize="none"
                    autoCorrect={false}
                    onChangeText={(v) => set({ language: v.trim() })}
                />
                <SegmentedControl
                    label={t('templates.builder.category')}
                    value={d.category}
                    onChange={(v) => set({ category: v })}
                    options={[
                        {
                            value: 'MARKETING',
                            label: t('templates.categories.MARKETING'),
                        },
                        {
                            value: 'UTILITY',
                            label: t('templates.categories.UTILITY'),
                        },
                    ]}
                />
                <SegmentedControl
                    label={t('templates.builder.format')}
                    value={d.format}
                    onChange={(v) => set({ format: v })}
                    options={[
                        {
                            value: 'POSITIONAL',
                            label: t('templates.builder.positional'),
                        },
                        { value: 'NAMED', label: t('templates.builder.named') },
                    ]}
                />
            </Group>

            <Group title={t('templates.builder.header')}>
                <ChipRow>
                    {HEADER_KINDS.map((k) => (
                        <Chip
                            key={k}
                            testID={`builder-header-${k}`}
                            label={t(
                                `templates.builder.headerKinds.${k}` as MessageKey,
                            )}
                            selected={d.headerKind === k}
                            onPress={() =>
                                set({
                                    headerKind: k as HeaderKind,
                                    ...(k !== d.headerKind
                                        ? {
                                              headerHandle: '',
                                              headerAsset: undefined,
                                          }
                                        : {}),
                                })
                            }
                        />
                    ))}
                </ChipRow>
                {d.headerKind === 'TEXT' ? (
                    <TextField
                        testID="builder-header-text"
                        label={t('templates.builder.headerText')}
                        error={err('header')}
                        value={d.header}
                        maxLength={60}
                        onChangeText={(v) => set({ header: v })}
                    />
                ) : null}
                {mediaKind ? (
                    <View style={{ gap: spacing.xs }}>
                        <Text variant="label">
                            {t('templates.builder.headerFile')}
                        </Text>
                        <Text variant="caption" color="textMuted">
                            {t('templates.builder.headerFileHint')}
                        </Text>
                        {sample.isPending ? (
                            <View
                                style={{
                                    flexDirection: 'row',
                                    gap: spacing.sm,
                                    alignItems: 'center',
                                }}
                            >
                                <ActivityIndicator color={colors.primary} />
                                <Text color="textMuted">
                                    {t('templates.builder.preparingFile')}
                                </Text>
                            </View>
                        ) : (
                            <Button
                                testID="builder-header-file"
                                variant="secondary"
                                icon={Images}
                                label={
                                    d.headerAsset
                                        ? `${t('templates.builder.changeFile')} · ${d.headerAsset.name}`
                                        : t('templates.builder.pickFile')
                                }
                                onPress={() => {
                                    if (!d.account_id) {
                                        toast.show(
                                            t(
                                                'templates.builder.chooseAccountFirst',
                                            ),
                                            'error',
                                        );
                                        return;
                                    }
                                    setPicking(true);
                                }}
                            />
                        )}
                        {err('header') ? (
                            <Text variant="caption" color="danger">
                                {err('header')}
                            </Text>
                        ) : null}
                    </View>
                ) : null}
            </Group>

            <Group title={t('templates.builder.body')}>
                <TextField
                    testID="builder-body"
                    label={t('templates.builder.body')}
                    hint={t('templates.builder.bodyHint')}
                    error={err('body')}
                    value={d.body}
                    multiline
                    maxLength={1024}
                    style={{ minHeight: 120, textAlignVertical: 'top' }}
                    onChangeText={(v) => set({ body: v })}
                />
                <Button
                    testID="builder-add-variable"
                    variant="ghost"
                    icon={Braces}
                    label={t('templates.builder.addVariable')}
                    onPress={() =>
                        set({
                            body: `${d.body}{{${nextVariable(d.body, named)}}}`,
                        })
                    }
                />
                {headerVars.length + bodyVars.length > 0 ? (
                    <View style={{ gap: spacing.sm }}>
                        <Text variant="label">
                            {t('templates.builder.examples')}
                        </Text>
                        <Text variant="caption" color="textMuted">
                            {t('templates.builder.examplesHint')}
                        </Text>
                        {headerVars.map((v) => (
                            <TextField
                                key={`h:${v}`}
                                testID={`builder-example-h-${v}`}
                                label={`${t('templates.builder.header')} · ${t(
                                    'templates.builder.example',
                                    { name: `{{${v}}}` },
                                )}`}
                                error={err(`example-h:${v}`)}
                                value={d.examples[`h:${v}`] ?? ''}
                                onChangeText={(x) => setExample(`h:${v}`, x)}
                            />
                        ))}
                        {bodyVars.map((v) => (
                            <TextField
                                key={`b:${v}`}
                                testID={`builder-example-b-${v}`}
                                label={t('templates.builder.example', {
                                    name: `{{${v}}}`,
                                })}
                                error={err(`example-b:${v}`)}
                                value={d.examples[`b:${v}`] ?? ''}
                                onChangeText={(x) => setExample(`b:${v}`, x)}
                            />
                        ))}
                    </View>
                ) : null}
            </Group>

            <Group title={t('templates.builder.footer')}>
                <TextField
                    testID="builder-footer"
                    label={t('templates.builder.footer')}
                    hint={t('templates.builder.footerHint')}
                    error={err('footer')}
                    value={d.footer}
                    maxLength={60}
                    onChangeText={(v) => set({ footer: v })}
                />
            </Group>

            <Group title={t('templates.builder.buttons')}>
                {d.buttons.map((b, i) => (
                    <View
                        key={b.key}
                        style={{
                            gap: spacing.sm,
                            paddingBottom: spacing.sm,
                            borderBottomWidth: 1,
                            borderBottomColor: colors.border,
                        }}
                    >
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                            }}
                        >
                            <Text variant="label">
                                {t(
                                    `templates.builder.buttonTypes.${b.type}` as MessageKey,
                                )}
                            </Text>
                            <IconButton
                                testID={`builder-remove-button-${i}`}
                                icon={X}
                                tone="textMuted"
                                label={t('templates.builder.removeButton', {
                                    index: i + 1,
                                })}
                                onPress={() =>
                                    set({
                                        buttons: d.buttons.filter(
                                            (_, j) => j !== i,
                                        ),
                                    })
                                }
                            />
                        </View>
                        {b.type !== 'COPY_CODE' ? (
                            <TextField
                                testID={`builder-button-text-${i}`}
                                label={t('templates.builder.buttonText')}
                                error={err(`button-${i}-text`)}
                                value={b.text}
                                maxLength={25}
                                onChangeText={(v) => setButton(i, { text: v })}
                            />
                        ) : null}
                        {b.type === 'URL' ? (
                            <>
                                <TextField
                                    label={t('templates.builder.url')}
                                    hint={t('templates.builder.urlHint')}
                                    error={err(`button-${i}-value`)}
                                    value={b.value}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    keyboardType="url"
                                    onChangeText={(v) =>
                                        setButton(i, { value: v })
                                    }
                                />
                                {variablesOf(b.value).length > 0 ? (
                                    <TextField
                                        label={t(
                                            'templates.builder.urlExample',
                                        )}
                                        error={err(`button-${i}-example`)}
                                        value={b.example}
                                        autoCapitalize="none"
                                        keyboardType="url"
                                        onChangeText={(v) =>
                                            setButton(i, { example: v })
                                        }
                                    />
                                ) : null}
                            </>
                        ) : null}
                        {b.type === 'PHONE_NUMBER' ? (
                            <TextField
                                label={t('templates.builder.phone')}
                                error={err(`button-${i}-value`)}
                                value={b.value}
                                keyboardType="phone-pad"
                                onChangeText={(v) => setButton(i, { value: v })}
                            />
                        ) : null}
                        {b.type === 'COPY_CODE' ? (
                            <TextField
                                label={t('templates.builder.code')}
                                error={err(`button-${i}-value`)}
                                value={b.value}
                                maxLength={20}
                                autoCapitalize="characters"
                                onChangeText={(v) => setButton(i, { value: v })}
                            />
                        ) : null}
                    </View>
                ))}
                {err('buttons') ? (
                    <Text variant="caption" color="danger">
                        {err('buttons')}
                    </Text>
                ) : null}
                <ChipRow>
                    {BUTTON_TYPES.filter((type) => canAddButton(d, type)).map(
                        (type) => (
                            <Chip
                                key={type}
                                testID={`builder-add-${type}`}
                                icon={Plus}
                                label={t('templates.builder.addButton', {
                                    type: t(
                                        `templates.builder.buttonTypes.${type}` as MessageKey,
                                    ),
                                })}
                                onPress={() => addButton(type)}
                            />
                        ),
                    )}
                </ChipRow>
            </Group>
        </View>
    );

    const previewPane = (
        <View style={{ gap: spacing.sm }}>
            <Text variant="overline" color="textMuted">
                {t('templates.builder.preview')}
            </Text>
            <View
                testID="builder-preview"
                style={{
                    padding: spacing.md,
                    borderRadius: 20,
                    backgroundColor: colors.surfaceSunken,
                }}
            >
                <View style={{ alignSelf: 'flex-end', maxWidth: '92%' }}>
                    <TemplateMessage
                        v={{
                            ...definitionView(preview, sampleValues(d)),
                            ...(d.headerAsset
                                ? {
                                      mediaSrc: libraryAssetUrl(
                                          ws,
                                          d.headerAsset.id,
                                      ),
                                      mediaName: d.headerAsset.name,
                                  }
                                : {}),
                        }}
                        ws={ws}
                        headers={headers}
                    />
                </View>
            </View>
        </View>
    );

    const problems = showErrors ? Object.values(errors) : [];
    const actions = (
        <View style={{ gap: spacing.sm }}>
            {problems.length > 0 ? (
                <Banner
                    tone="danger"
                    title={t('templates.builder.problems')}
                    body={[...new Set(problems)].join('\n')}
                    testID="builder-problems"
                />
            ) : null}
            <Button
                testID="builder-submit"
                icon={Send}
                label={t('templates.builder.submit')}
                size="lg"
                block
                loading={create.isPending}
                disabled={readOnly || Boolean(unsupported)}
                onPress={submit}
            />
            <Button
                testID="builder-save-draft"
                variant="secondary"
                icon={Save}
                label={t('templates.drafts.save')}
                block
                loading={saveDraft.isPending}
                disabled={Boolean(unsupported)}
                onPress={save}
            />
        </View>
    );

    return (
        <>
            <ScrollView
                testID="template-builder"
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                    padding: spacing.lg,
                    paddingBottom: spacing.xxl,
                    gap: spacing.lg,
                }}
            >
                {split ? (
                    <View style={{ flexDirection: 'row', gap: spacing.lg }}>
                        <View style={{ flex: 3 }}>{form}</View>
                        <View style={{ flex: 2, gap: spacing.lg }}>
                            {previewPane}
                            {actions}
                        </View>
                    </View>
                ) : (
                    <>
                        {form}
                        {previewPane}
                        {actions}
                    </>
                )}
            </ScrollView>
            {mediaKind ? (
                <LibraryPicker
                    visible={picking}
                    onClose={() => setPicking(false)}
                    kinds={[mediaKind]}
                    title={t('templates.builder.headerFile')}
                    onPick={(asset) =>
                        sample.mutate(
                            { accountId: d.account_id, assetId: asset.id },
                            {
                                onSuccess: (s) =>
                                    set({
                                        headerHandle: s.handle,
                                        headerAsset: {
                                            id: asset.id,
                                            name: asset.name,
                                        },
                                    }),
                                onError: (e) =>
                                    toast.show(errorMessage(t, e), 'error'),
                            },
                        )
                    }
                />
            ) : null}
        </>
    );
}
