import { RNHostView } from '@expo/ui';
import { randomUUID } from 'expo-crypto';
import { Stack } from 'expo-router';
import { Braces, Images, Plus, Save, X } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { libraryAssetUrl, useAuthHeaders } from '@/features/inbox/media';
import { definitionView } from '@/features/inbox/template-view';
import { variablesOf } from '@/features/inbox/templates';
import { LibraryPicker } from '@/features/library/picker';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Form,
    FormError,
    FormItem,
    FormNotice,
    FormPicker,
    FormSection,
    FormTextField,
    GroupBox,
    HeaderButton,
    HeaderTextButton,
    ScrollBody,
    StateView,
    useFormErrors,
    useToast,
} from '@/ui/kit';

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
import { TemplatePreviewBubble } from './preview';

const MEDIA_KIND = {
    IMAGE: 'image',
    VIDEO: 'video',
    DOCUMENT: 'document',
} as const;

/** The builder's name rule: lowercase, digits and underscores. */
function normalizeName(v: string): string {
    return v
        .toLowerCase()
        .replace(/[\s-]+/g, '_')
        .replace(/[^a-z0-9_]/g, '');
}

/**
 * The template builder for standard templates as a native form: basics,
 * header (text or a library file as Meta's example), body with variables
 * and examples, footer and buttons, with the message's live preview on the
 * chat's wallpaper (below the body on phones, beside the form on tablets).
 * Submit and Save draft sit in the native header. New templates start from
 * the workspace's template defaults.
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
    if (!ready) return <StateView kind="loading" />;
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
    accounts,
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
    const { colors } = useTheme();
    const create = useCreateTemplate();
    const saveDraft = useSaveDraft();
    const deleteDraft = useDeleteDraft();
    const sample = useSampleFromLibrary();
    const [draftId, setDraftId] = useState(initialDraftId);
    const [d, setD] = useState<Draft>(initial);
    const form = useFormErrors<string>();
    const [picking, setPicking] = useState(false);
    const [idem, setIdem] = useState(() => randomUUID());
    // The body field keeps its own text; "Add variable" remounts it.
    const [bodyKey, setBodyKey] = useState(0);
    // What was typed as the name, before the name rule.
    const [rawName, setRawName] = useState(initial.name);
    const readOnly = planReadOnly(me.data);

    const preview = useMemo(() => previewTemplate(d), [d]);

    const set = (patch: Partial<Draft>) => {
        setD((x) => ({ ...x, ...patch }));
        // A changed request is a new submission.
        setIdem(randomUUID());
    };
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
    const icon = (I: typeof Plus, color = colors.primary) => (
        <I color={color} size={20} />
    );

    const submit = () => {
        if (!form.check(validateDraft(t, d))) return;
        create.mutate(
            { body: createRequest(d), idempotencyKey: idem },
            {
                onSuccess: (tpl) => {
                    toast.show(t('templates.builder.submitted'), 'success');
                    // The submitted draft is done (as in the panel).
                    if (draftId) deleteDraft.mutate(draftId);
                    onDone(tpl.id);
                },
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

    const previewBubble = (
        <TemplatePreviewBubble
            testID="builder-preview"
            label={t('templates.builder.preview')}
            ws={ws}
            headers={headers}
            view={{
                ...definitionView(preview, sampleValues(d)),
                ...(d.headerAsset
                    ? {
                          mediaSrc: libraryAssetUrl(ws, d.headerAsset.id),
                          mediaName: d.headerAsset.name,
                      }
                    : {}),
            }}
        />
    );
    const host = (node: ReactNode) => (
        <RNHostView matchContents={{ vertical: true }}>
            <View style={{ gap: 8, paddingVertical: 4 }}>{node}</View>
        </RNHostView>
    );
    // Fields that are gone by now (a removed button) have no problem left.
    const open = form.count ? validateDraft(t, d) : {};
    const problems = [
        ...new Set(
            Object.entries(form.errors)
                .filter(([k]) => open[k])
                .map(([, text]) => text),
        ),
    ];
    const notices = (
        <>
            {problems.length ? (
                <FormNotice
                    testID="builder-problems"
                    tone="danger"
                    title={t('templates.builder.problems')}
                    body={problems.join('\n')}
                />
            ) : create.isError ? (
                <FormNotice
                    testID="builder-failed"
                    tone="danger"
                    title={errorMessage(t, create.error)}
                />
            ) : null}
            {readOnly ? (
                <FormNotice
                    tone="warning"
                    title={t('templates.builder.readOnly')}
                />
            ) : null}
            {unsupported ? (
                <FormNotice
                    tone="warning"
                    title={t('templates.drafts.unsupported')}
                />
            ) : null}
            {accounts.length === 0 ? (
                <FormNotice
                    tone="warning"
                    title={t('templates.builder.noAccounts')}
                />
            ) : null}
        </>
    );
    const normalized = normalizeName(rawName);

    const body = (
        <Form>
            {notices}

            <FormSection
                title={t('templates.builder.basics')}
                footer={t('templates.builder.scope')}
            >
                {form.errors.account_id ? (
                    <FormError testID="builder-account-error">
                        {form.errors.account_id}
                    </FormError>
                ) : null}
                {accounts.length > 1 ? (
                    <FormPicker<string>
                        testID="builder-account"
                        label={t('templates.builder.account')}
                        value={d.account_id}
                        options={[
                            ...(d.account_id
                                ? []
                                : [
                                      {
                                          value: '',
                                          label: t('templates.builder.account'),
                                      },
                                  ]),
                            ...accounts.map((a) => ({
                                value: a.id,
                                label: a.name,
                            })),
                        ]}
                        onChange={(id) => {
                            form.clear('account_id');
                            set({
                                account_id: id,
                                // Example handles are per account.
                                headerHandle:
                                    id === d.account_id ? d.headerHandle : '',
                                headerAsset:
                                    id === d.account_id
                                        ? d.headerAsset
                                        : undefined,
                            });
                        }}
                    />
                ) : null}
                <FormTextField
                    testID="builder-name"
                    label={t('templates.builder.name')}
                    value={d.name}
                    autoCapitalize="none"
                    autoCorrect={false}
                    {...form.field('name')}
                    hint={
                        normalized && normalized !== rawName
                            ? t('templates.builder.savedAs', {
                                  name: normalized,
                              })
                            : t('templates.builder.nameHint')
                    }
                    onChangeText={(v) => {
                        setRawName(v);
                        set({ name: normalizeName(v) });
                    }}
                />
                <FormTextField
                    testID="builder-language"
                    label={t('templates.builder.language')}
                    hint={t('templates.builder.languageHint')}
                    {...form.field('language')}
                    value={d.language}
                    autoCapitalize="none"
                    autoCorrect={false}
                    onChangeText={(v) => set({ language: v.trim() })}
                />
                <FormPicker
                    testID="builder-category"
                    label={t('templates.builder.category')}
                    value={d.category}
                    onChange={(v) => set({ category: v })}
                    options={[
                        {
                            value: 'MARKETING' as Draft['category'],
                            label: t('templates.categories.MARKETING'),
                        },
                        {
                            value: 'UTILITY' as Draft['category'],
                            label: t('templates.categories.UTILITY'),
                        },
                    ]}
                />
                <FormPicker
                    testID="builder-format"
                    label={t('templates.builder.format')}
                    value={d.format}
                    onChange={(v) => set({ format: v })}
                    options={[
                        {
                            value: 'POSITIONAL' as Draft['format'],
                            label: t('templates.builder.positional'),
                        },
                        {
                            value: 'NAMED' as Draft['format'],
                            label: t('templates.builder.named'),
                        },
                    ]}
                />
            </FormSection>

            <FormSection
                title={t('templates.builder.header')}
                footer={
                    mediaKind
                        ? t('templates.builder.headerFileHint')
                        : undefined
                }
            >
                <FormPicker<HeaderKind>
                    testID="builder-header-kind"
                    label={t('templates.builder.header')}
                    value={d.headerKind}
                    options={HEADER_KINDS.map((k) => ({
                        value: k,
                        label: t(
                            `templates.builder.headerKinds.${k}` as MessageKey,
                        ),
                    }))}
                    onChange={(k) => {
                        form.clear('header');
                        set({
                            headerKind: k,
                            ...(k !== d.headerKind
                                ? { headerHandle: '', headerAsset: undefined }
                                : {}),
                        });
                    }}
                />
                {d.headerKind === 'TEXT' ? (
                    <FormTextField
                        testID="builder-header-text"
                        label={t('templates.builder.headerText')}
                        {...form.field('header')}
                        value={d.header}
                        maxLength={60}
                        onChangeText={(v) => set({ header: v })}
                    />
                ) : null}
                {mediaKind && form.errors.header ? (
                    <FormError testID="builder-header-error">
                        {form.errors.header}
                    </FormError>
                ) : null}
                {mediaKind ? (
                    <FormItem
                        testID="builder-header-file"
                        title={
                            sample.isPending
                                ? t('templates.builder.preparingFile')
                                : d.headerAsset
                                  ? t('templates.builder.changeFile')
                                  : t('templates.builder.pickFile')
                        }
                        subtitle={d.headerAsset?.name}
                        leading={icon(Images)}
                        chevron
                        onPress={
                            sample.isPending
                                ? undefined
                                : () => {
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
                                  }
                        }
                    />
                ) : null}
            </FormSection>

            <FormSection
                title={t('templates.builder.body')}
                footer={t('templates.builder.bodyHint')}
            >
                <FormTextField
                    key={`body-${bodyKey}`}
                    testID="builder-body"
                    label={t('templates.builder.body')}
                    {...form.field('body')}
                    value={d.body}
                    multiline
                    lines={5}
                    maxLength={1024}
                    onChangeText={(v) => set({ body: v })}
                />
                <FormItem
                    testID="builder-add-variable"
                    title={t('templates.builder.addVariable')}
                    leading={icon(Braces)}
                    tone="accent"
                    onPress={() => {
                        set({
                            body: `${d.body}{{${nextVariable(d.body, named)}}}`,
                        });
                        setBodyKey((k) => k + 1);
                    }}
                />
            </FormSection>

            {headerVars.length + bodyVars.length > 0 ? (
                <FormSection
                    title={t('templates.builder.examples')}
                    footer={t('templates.builder.examplesHint')}
                >
                    {headerVars.map((v) => (
                        <FormTextField
                            key={`h:${v}`}
                            testID={`builder-example-h-${v}`}
                            label={`${t('templates.builder.header')} · ${t(
                                'templates.builder.example',
                                { name: `{{${v}}}` },
                            )}`}
                            {...form.field(`example-h:${v}`)}
                            value={d.examples[`h:${v}`] ?? ''}
                            onChangeText={(x) => setExample(`h:${v}`, x)}
                        />
                    ))}
                    {bodyVars.map((v) => (
                        <FormTextField
                            key={`b:${v}`}
                            testID={`builder-example-b-${v}`}
                            label={t('templates.builder.example', {
                                name: `{{${v}}}`,
                            })}
                            {...form.field(`example-b:${v}`)}
                            value={d.examples[`b:${v}`] ?? ''}
                            onChangeText={(x) => setExample(`b:${v}`, x)}
                        />
                    ))}
                </FormSection>
            ) : null}

            {split ? null : (
                <FormSection title={t('templates.builder.preview')}>
                    {host(previewBubble)}
                </FormSection>
            )}

            <FormSection
                title={t('templates.builder.footer')}
                footer={t('templates.builder.footerHint')}
            >
                <FormTextField
                    testID="builder-footer"
                    label={t('templates.builder.footer')}
                    {...form.field('footer')}
                    value={d.footer}
                    maxLength={60}
                    onChangeText={(v) => set({ footer: v })}
                />
            </FormSection>

            {d.buttons.map((b, i) => (
                <FormSection
                    key={b.key}
                    title={`${t('templates.builder.buttons')} ${i + 1} · ${t(
                        `templates.builder.buttonTypes.${b.type}` as MessageKey,
                    )}`}
                >
                    {b.type !== 'COPY_CODE' ? (
                        <FormTextField
                            testID={`builder-button-text-${i}`}
                            label={t('templates.builder.buttonText')}
                            {...form.field(`button-${i}-text`)}
                            value={b.text}
                            maxLength={25}
                            onChangeText={(v) => setButton(i, { text: v })}
                        />
                    ) : null}
                    {b.type === 'URL' ? (
                        <FormTextField
                            testID={`builder-button-url-${i}`}
                            label={t('templates.builder.url')}
                            hint={t('templates.builder.urlHint')}
                            {...form.field(`button-${i}-value`)}
                            value={b.value}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="url"
                            onChangeText={(v) => setButton(i, { value: v })}
                        />
                    ) : null}
                    {b.type === 'URL' && variablesOf(b.value).length > 0 ? (
                        <FormTextField
                            testID={`builder-button-example-${i}`}
                            label={t('templates.builder.urlExample')}
                            {...form.field(`button-${i}-example`)}
                            value={b.example}
                            autoCapitalize="none"
                            keyboardType="url"
                            onChangeText={(v) => setButton(i, { example: v })}
                        />
                    ) : null}
                    {b.type === 'PHONE_NUMBER' ? (
                        <FormTextField
                            testID={`builder-button-phone-${i}`}
                            label={t('templates.builder.phone')}
                            {...form.field(`button-${i}-value`)}
                            value={b.value}
                            keyboardType="phone-pad"
                            onChangeText={(v) => setButton(i, { value: v })}
                        />
                    ) : null}
                    {b.type === 'COPY_CODE' ? (
                        <FormTextField
                            testID={`builder-button-code-${i}`}
                            label={t('templates.builder.code')}
                            {...form.field(`button-${i}-value`)}
                            value={b.value}
                            maxLength={20}
                            autoCapitalize="characters"
                            onChangeText={(v) => setButton(i, { value: v })}
                        />
                    ) : null}
                    <FormItem
                        testID={`builder-remove-button-${i}`}
                        title={t('templates.builder.removeButton', {
                            index: i + 1,
                        })}
                        leading={icon(X, colors.danger)}
                        tone="destructive"
                        onPress={() => {
                            // The numbers of the buttons after it change.
                            form.clear();
                            set({
                                buttons: d.buttons.filter((_, j) => j !== i),
                            });
                        }}
                    />
                </FormSection>
            ))}

            <FormSection
                title={
                    d.buttons.length
                        ? undefined
                        : t('templates.builder.buttons')
                }
            >
                {form.errors.buttons ? (
                    <FormError testID="builder-buttons-error">
                        {form.errors.buttons}
                    </FormError>
                ) : null}
                {BUTTON_TYPES.filter((type) => canAddButton(d, type)).map(
                    (type) => (
                        <FormItem
                            key={type}
                            testID={`builder-add-${type}`}
                            title={t('templates.builder.addButton', {
                                type: t(
                                    `templates.builder.buttonTypes.${type}` as MessageKey,
                                ),
                            })}
                            leading={icon(Plus)}
                            tone="accent"
                            onPress={() => addButton(type)}
                        />
                    ),
                )}
            </FormSection>
        </Form>
    );

    return (
        <View testID="template-builder" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('templates.builder.title'),
                    headerRight: () => (
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                            }}
                        >
                            {unsupported ? null : saveDraft.isPending ? (
                                <HeaderTextButton
                                    label={t('templates.drafts.save')}
                                    loading
                                    onPress={save}
                                />
                            ) : (
                                <HeaderButton
                                    testID="builder-save-draft"
                                    icon={Save}
                                    label={t('templates.drafts.save')}
                                    onPress={save}
                                />
                            )}
                            <HeaderTextButton
                                testID="builder-submit"
                                label={t('templates.builder.submitShort')}
                                prominent
                                loading={create.isPending}
                                disabled={readOnly || unsupported}
                                onPress={submit}
                            />
                        </View>
                    ),
                }}
            />
            {split ? (
                <View style={{ flex: 1, flexDirection: 'row' }}>
                    <View style={{ flex: 3 }}>{body}</View>
                    <View style={{ flex: 2 }}>
                        <ScrollBody>
                            <GroupBox
                                title={t('templates.builder.preview')}
                                padded={false}
                            >
                                {previewBubble}
                            </GroupBox>
                        </ScrollBody>
                    </View>
                </View>
            ) : (
                body
            )}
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
                                onSuccess: (s) => {
                                    form.clear('header');
                                    set({
                                        headerHandle: s.handle,
                                        headerAsset: {
                                            id: asset.id,
                                            name: asset.name,
                                        },
                                    });
                                },
                                onError: (e) =>
                                    toast.show(errorMessage(t, e), 'error'),
                            },
                        )
                    }
                />
            ) : null}
        </View>
    );
}
