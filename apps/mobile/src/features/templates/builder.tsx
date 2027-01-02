import { randomUUID } from 'expo-crypto';
import { Stack } from 'expo-router';
import {
    ArrowRight,
    CircleAlert,
    CircleCheck,
    Save,
    Send,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { libraryAssetUrl, useAuthHeaders } from '@/features/inbox/media';
import { definitionView } from '@/features/inbox/template-view';
import { LibraryPicker } from '@/features/library/picker';
import { useI18n } from '@/i18n/i18n';
import {
    ErrorNotice,
    GroupBox,
    HeaderButton,
    HeaderTextButton,
    Notice,
    ScrollBody,
    SheetButton,
    SheetRow,
    SheetSection,
    StateView,
    useConfirm,
    useFormErrors,
    useToast,
} from '@/ui/kit';
import { StepHeader } from '@/ui/step-header';
import { useStepBack } from '@/ui/use-step-back';

import {
    useCreateTemplate,
    useDeleteDraft,
    useSampleFromLibrary,
    useSaveDraft,
    useTemplate,
    useTemplateDefaults,
    useTemplateDraft,
    useTemplateUsage,
    useUpdateTemplate,
    useWhatsAppAccounts,
    type Template,
    type TemplateUsage,
} from './api';
import {
    ButtonsStep,
    EditPurposeStep,
    FrameStep,
    MessageStep,
    PurposeStep,
} from './builder-steps';
import {
    adviceOf,
    buildComponents,
    BUILDER_STEPS,
    createRequest,
    draftFromSaved,
    draftRequest,
    emptyDraft,
    isStandard,
    previewTemplate,
    sampleValues,
    stepOf,
    validateDraft,
    type BuilderStep,
    type Draft,
} from './draft';
import { useTemplateDates } from './dates';
import {
    blockedText,
    editableHere,
    editDraft,
    editProblem,
    editsLeft,
    isChanged,
    updateRequest,
    usersOf,
    variablesChanged,
} from './edit';
import { languageName } from './languages';
import { TemplatePreviewBubble } from './preview';

const MEDIA_KIND = {
    NONE: undefined,
    TEXT: undefined,
    IMAGE: 'image',
    VIDEO: 'video',
    DOCUMENT: 'document',
} as const;

/**
 * The template builder for standard templates, one question at a time:
 * what it is for, the text with its variables, what stands above and below
 * it, the buttons, and a last look before Meta reviews it. The message is
 * shown as the customer will see it on every step (beside the form on
 * tablets). Meta's rules stand where they matter. New templates start from
 * the workspace's defaults; a draft can be saved at any time. With `editId`
 * it changes a submitted template: Meta keeps its name and language, and
 * reviews it again.
 */
export function TemplateBuilder({
    draftId,
    fromTemplateId,
    editId,
    onDone,
}: {
    /** Open a saved draft. */
    draftId?: string;
    /** Start from an existing template's content. */
    fromTemplateId?: string;
    /** Change this submitted template. */
    editId?: string;
    /** After submitting: the new template's id. */
    onDone: (templateId?: string) => void;
}) {
    return editId ? (
        <TemplateEditor id={editId} onDone={onDone} />
    ) : (
        <TemplateCreator
            draftId={draftId}
            fromTemplateId={fromTemplateId}
            onDone={onDone}
        />
    );
}

/** What is being edited, as Meta has it now. */
type Editing = { template: Template; usage: TemplateUsage };

function TemplateEditor({
    id,
    onDone,
}: {
    id: string;
    onDone: (templateId?: string) => void;
}) {
    const { t } = useI18n();
    const template = useTemplate(id, true);
    const usage = useTemplateUsage(id);
    // What it was when the form opened: a refresh behind it (the phone
    // comes back to the front) does not change what was typed.
    const [opened, setOpened] = useState<Editing>();
    if (
        !opened &&
        template.data &&
        usage.data &&
        template.isFetchedAfterMount &&
        !template.isError
    )
        setOpened({ template: template.data, usage: usage.data });
    if (opened)
        return (
            <BuilderForm
                initial={editDraft(opened.template)}
                editing={{ ...opened, usage: usage.data ?? opened.usage }}
                accounts={[]}
                unsupported={!editableHere(opened.template)}
                onDone={onDone}
            />
        );
    const failed = template.error ?? usage.error;
    if (failed)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, failed)}
                onRetry={() => {
                    void template.refetch();
                    void usage.refetch();
                }}
            />
        );
    // A server that cannot edit templates yet.
    if (usage.data === null)
        return (
            <StateView
                kind="empty"
                icon={CircleAlert}
                title={t('templates.edit.unavailable')}
            />
        );
    return <StateView kind="loading" />;
}

function TemplateCreator({
    draftId,
    fromTemplateId,
    onDone,
}: {
    draftId?: string;
    fromTemplateId?: string;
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
    editing,
    accounts,
    unsupported,
    onDone,
}: {
    initial: Draft;
    draftId?: string;
    /** A submitted template is changed; a new one is made without it. */
    editing?: Editing;
    accounts: { id: string; name: string }[];
    unsupported: boolean;
    onDone: (templateId?: string) => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const confirm = useConfirm();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const me = useMe();
    const { split } = useLayout();
    const { spacing } = useTheme();
    const { when } = useTemplateDates();
    const create = useCreateTemplate();
    const update = useUpdateTemplate(editing?.template.id ?? '');
    const saveDraft = useSaveDraft();
    const deleteDraft = useDeleteDraft();
    const sample = useSampleFromLibrary();
    const [draftId, setDraftId] = useState(initialDraftId);
    const [step, setStep] = useState<BuilderStep>('purpose');
    const [d, setD] = useState<Draft>(initial);
    const [dirty, setDirty] = useState(false);
    const form = useFormErrors<string>();
    const [picking, setPicking] = useState(false);
    const [idem, setIdem] = useState(() => randomUUID());
    const readOnly = planReadOnly(me.data);
    const idx = BUILDER_STEPS.indexOf(step);
    const last = step === 'review';

    const set = (patch: Partial<Draft>) => {
        setD((x) => ({ ...x, ...patch }));
        setDirty(true);
        // A changed request is a new submission.
        setIdem(randomUUID());
    };
    const goTo = (to: BuilderStep) => {
        form.clear();
        setStep(to);
    };
    const leave = useStepBack({
        onBack: idx > 0 ? () => goTo(BUILDER_STEPS[idx - 1]!) : undefined,
        dirty,
        onLeave: () => onDone(),
    });

    const problems = validateDraft(t, d);
    /** Marks what is wrong on a step; true when nothing is. */
    const check = (on: BuilderStep) =>
        form.check(
            Object.fromEntries(
                Object.entries(problems).filter(([k]) => stepOf(k) === on),
            ),
        );
    const next = () => {
        if (check(step)) goTo(BUILDER_STEPS[idx + 1]!);
    };
    /** Opens a step and marks its problems there. */
    const fix = (on: BuilderStep) => {
        setStep(on);
        check(on);
    };
    const wrong = BUILDER_STEPS.filter((x) =>
        Object.keys(problems).some((k) => stepOf(k) === x),
    );
    const state = editing?.usage.edit;
    const blocked = state ? blockedText(t, state, when) : null;
    const changed = !editing || isChanged(initial, d);
    const canSubmit =
        !readOnly &&
        !unsupported &&
        !blocked &&
        changed &&
        (Boolean(editing) || accounts.length > 0);
    const sending = create.isPending || update.isPending;

    const saveEdit = () =>
        update.mutate(updateRequest(d, state!), {
            onSuccess: ({ template }) => {
                toast.show(
                    t(
                        !template
                            ? 'templates.edit.approval'
                            : template.status.toUpperCase() === 'APPROVED'
                              ? 'templates.edit.savedApproved'
                              : 'templates.edit.saved',
                    ),
                    'success',
                );
                onDone(editing!.template.id);
            },
        });
    const submit = async () => {
        if (wrong[0]) return fix(wrong[0]);
        if (editing) {
            const ok = await confirm({
                title: t('templates.edit.confirmTitle'),
                name: editing.template.name,
                body: t('templates.edit.reviewBody'),
                confirmLabel: t('common.save'),
                icon: Save,
            });
            if (ok) saveEdit();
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
            },
        );
    };
    const save = () =>
        saveDraft.mutate(
            { body: draftRequest(d), replaces: draftId },
            {
                onSuccess: (x) => {
                    setDraftId(x.id);
                    setDirty(false);
                    toast.show(t('templates.drafts.saved'), 'success');
                },
                onError: (e) => toast.show(errorMessage(t, e), 'error'),
            },
        );

    const view = useMemo(
        () => ({
            ...definitionView(previewTemplate(d), sampleValues(d)),
            ...(d.headerAsset
                ? {
                      mediaSrc: libraryAssetUrl(ws, d.headerAsset.id),
                      mediaName: d.headerAsset.name,
                  }
                : {}),
        }),
        [d, ws],
    );
    const preview = (
        <GroupBox
            title={t('templates.builder.preview')}
            footer={d.body ? undefined : t('templates.builder.previewEmpty')}
            padded={false}
        >
            <TemplatePreviewBubble
                testID="builder-preview"
                label={t('templates.builder.preview')}
                ws={ws}
                headers={headers}
                view={view}
            />
        </GroupBox>
    );
    const mediaKind = MEDIA_KIND[d.headerKind];
    const props = { draft: d, set, form };

    const body = (
        // A new step starts at its top.
        <ScrollBody key={step} keyboard>
            <StepHeader
                testID="builder-step"
                steps={BUILDER_STEPS.map((x) =>
                    t(`templates.builder.steps.${x}`),
                )}
                index={idx}
                hint={t(`templates.builder.stepHints.${step}`)}
                onStep={(i) => goTo(BUILDER_STEPS[i]!)}
            />
            {readOnly ? (
                <Notice
                    tone="warning"
                    title={t('templates.builder.readOnly')}
                />
            ) : null}
            {unsupported ? (
                <Notice
                    tone="warning"
                    title={t(
                        editing
                            ? 'templates.edit.onWeb'
                            : 'templates.drafts.unsupported',
                    )}
                />
            ) : null}
            {blocked ? (
                <Notice
                    testID="builder-blocked"
                    tone="warning"
                    title={blocked}
                />
            ) : null}
            {!editing && accounts.length === 0 ? (
                <Notice
                    tone="warning"
                    title={t('templates.builder.noAccounts')}
                />
            ) : null}
            {split || step === 'purpose' ? null : preview}

            {step === 'purpose' && state ? (
                <EditPurposeStep
                    draft={d}
                    set={set}
                    locked={state.category_locked}
                    left={editsLeft(t, state)}
                />
            ) : step === 'purpose' ? (
                <PurposeStep {...props} accounts={accounts} />
            ) : null}
            {step === 'message' ? <MessageStep {...props} /> : null}
            {step === 'frame' ? (
                <FrameStep
                    {...props}
                    file={{
                        busy: sample.isPending,
                        kept: Boolean(
                            editing &&
                            d.headerHandle &&
                            d.headerHandle === initial.headerHandle,
                        ),
                        onPick: () =>
                            d.account_id
                                ? setPicking(true)
                                : form.check({
                                      header: t(
                                          'templates.builder.chooseAccountFirst',
                                      ),
                                  }),
                    }}
                />
            ) : null}
            {step === 'buttons' ? <ButtonsStep {...props} /> : null}
            {last ? (
                <Review
                    draft={d}
                    wrong={wrong}
                    onFix={fix}
                    onOpen={goTo}
                    editing={editing}
                    changed={changed}
                />
            ) : null}
            {last && update.isError ? (
                <ErrorNotice
                    testID="builder-failed"
                    title={t('templates.edit.failed')}
                    body={editProblem(t, update.error, when)}
                />
            ) : null}
            {last && create.isError ? (
                <ErrorNotice
                    testID="builder-failed"
                    title={t('templates.builder.notSubmitted')}
                    body={errorMessage(t, create.error)}
                />
            ) : null}

            <View style={{ gap: spacing.sm }}>
                {last ? (
                    <SheetButton
                        testID="builder-send"
                        icon={Send}
                        label={t(
                            editing
                                ? 'templates.edit.submit'
                                : 'templates.builder.submit',
                        )}
                        loading={sending}
                        disabled={!canSubmit}
                        onPress={() => void submit()}
                    />
                ) : (
                    <SheetButton
                        testID="builder-continue"
                        icon={ArrowRight}
                        label={t('campaigns.wizard.continueTo', {
                            step: t(
                                `templates.builder.steps.${BUILDER_STEPS[idx + 1]!}`,
                            ),
                        })}
                        onPress={next}
                    />
                )}
            </View>
            {step === 'purpose' && !editing ? (
                <Notice title={t('templates.builder.scope')} />
            ) : null}
        </ScrollBody>
    );

    return (
        <View testID="template-builder" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t(
                        editing
                            ? 'templates.edit.action'
                            : 'templates.builder.title',
                    ),
                    headerBackVisible: !leave.blocked,
                    gestureEnabled: !leave.blocked,
                    headerLeft: leave.blocked
                        ? () => (
                              <HeaderTextButton
                                  testID="builder-back"
                                  label={leave.label}
                                  onPress={leave.back}
                              />
                          )
                        : undefined,
                    headerRight: () => (
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                            }}
                        >
                            {unsupported ||
                            editing ? null : saveDraft.isPending ? (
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
                            {last ? (
                                <HeaderTextButton
                                    testID="builder-submit"
                                    label={t(
                                        editing
                                            ? 'common.save'
                                            : 'templates.builder.submitShort',
                                    )}
                                    prominent
                                    loading={sending}
                                    disabled={!canSubmit}
                                    onPress={() => void submit()}
                                />
                            ) : (
                                <HeaderTextButton
                                    testID="builder-next"
                                    label={t('campaigns.wizard.next')}
                                    prominent
                                    onPress={next}
                                />
                            )}
                        </View>
                    ),
                }}
            />
            {split ? (
                <View style={{ flex: 1, flexDirection: 'row' }}>
                    <View style={{ flex: 3 }}>{body}</View>
                    <View style={{ flex: 2 }}>
                        <ScrollBody>{preview}</ScrollBody>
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

/** The parts with what is wrong in them, what Meta looks at, what is next. */
function Review({
    draft: d,
    wrong,
    onFix,
    onOpen,
    editing,
    changed,
}: {
    draft: Draft;
    wrong: BuilderStep[];
    onFix: (step: BuilderStep) => void;
    onOpen: (step: BuilderStep) => void;
    editing?: Editing;
    /** Whether an edit changes anything. */
    changed: boolean;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const users = editing ? usersOf(t, editing.usage) : '';
    const otherVariables =
        editing &&
        variablesChanged(editing.template.components, buildComponents(d));
    const advice = adviceOf(d);
    const summary: Record<Exclude<BuilderStep, 'review'>, string> = {
        purpose: [
            d.name || '–',
            t(`templates.categories.${d.category}`),
            languageName(d.language),
        ].join(' · '),
        message: d.body.trim() || '–',
        frame: [
            t(`templates.builder.headerKinds.${d.headerKind}`),
            d.footer.trim(),
        ]
            .filter(Boolean)
            .join(' · '),
        buttons:
            d.buttons
                .map(
                    (b) =>
                        b.text || t(`templates.builder.buttonTypes.${b.type}`),
                )
                .join(' · ') || t('templates.builder.noButtons'),
    };
    return (
        <>
            <SheetSection title={t('templates.builder.check')}>
                {BUILDER_STEPS.map((x) => {
                    if (x === 'review') return null;
                    const bad = wrong.includes(x);
                    return (
                        <SheetRow
                            key={x}
                            testID={`builder-check-${x}`}
                            leading={
                                bad ? (
                                    <CircleAlert
                                        color={colors.danger}
                                        size={22}
                                    />
                                ) : (
                                    <CircleCheck
                                        color={colors.success}
                                        size={22}
                                    />
                                )
                            }
                            title={t(`templates.builder.steps.${x}`)}
                            subtitle={
                                bad
                                    ? t('templates.builder.fixThis')
                                    : summary[x]
                            }
                            chevron
                            onPress={() => (bad ? onFix(x) : onOpen(x))}
                        />
                    );
                })}
            </SheetSection>
            {advice.map((a) => (
                <Notice
                    key={a}
                    testID={`builder-advice-${a}`}
                    tone="warning"
                    title={t(`templates.builder.advice.${a}`)}
                />
            ))}
            {editing && !changed ? (
                <Notice
                    testID="builder-unchanged"
                    title={t('templates.edit.unchanged')}
                />
            ) : null}
            {editing && changed && users ? (
                <Notice
                    testID="builder-used-by"
                    tone={otherVariables ? 'warning' : 'info'}
                    title={t(
                        otherVariables
                            ? 'templates.edit.variablesTitle'
                            : 'templates.usage.title',
                    )}
                    body={t(
                        otherVariables
                            ? 'templates.edit.variablesBody'
                            : 'templates.edit.usedBy',
                        { names: users },
                    )}
                />
            ) : null}
            {editing ? (
                <Notice
                    testID="builder-review-again"
                    tone="warning"
                    title={t('templates.edit.reviewTitle')}
                    body={t('templates.edit.reviewBody')}
                />
            ) : (
                <Notice
                    title={t('templates.builder.afterTitle')}
                    body={t('templates.builder.afterBody')}
                />
            )}
        </>
    );
}
