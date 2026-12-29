import { randomUUID } from 'expo-crypto';
import { Stack } from 'expo-router';
import {
    ArrowRight,
    CalendarClock,
    LayoutTemplate,
    Save,
    Send,
    Users,
} from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Alert, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { planReadOnly } from '@/features/gates/gates';
import { libraryAssetUrl, useAuthHeaders } from '@/features/inbox/media';
import { templateKey } from '@/features/inbox/templates';
import { suggestedField } from '@/features/templates/fields';
import { languageName } from '@/features/templates/languages';
import {
    emptyValues,
    fieldToken,
    shapeOf,
    type ParamValues,
    type SampleContact,
} from '@/features/templates/params';
import { TemplatePreviewBubble } from '@/features/templates/preview';
import { useRecentTemplates } from '@/features/templates/recent';
import { messageView, withOwnFiles } from '@/features/templates/slots';
import {
    TemplateBrowser,
    TemplateFacts,
    TemplateFullPreview,
    TemplateStatusNotice,
} from '@/features/templates/template-picker';
import { TemplateValuesEditor } from '@/features/templates/values-editor';
import { contactLabel } from '@/features/contacts/label';
import { useI18n } from '@/i18n/i18n';
import { OfflineBanner } from '@/ui/error-boundary';
import { useTimeZone } from '@/ui/date';
import {
    ChoiceCard,
    ErrorNotice,
    FieldFrame,
    GroupBox,
    HeaderTextButton,
    Notice,
    ScrollBody,
    SheetButton,
    StateView,
    TextField,
    useFormErrors,
    useToast,
} from '@/ui/kit';
import { StepHeader } from '@/ui/step-header';
import { useStepBack } from '@/ui/use-step-back';

import {
    useAudienceSample,
    useCreateCampaign,
    usePhoneNumbers,
    usePreflight,
} from './api';
import { useAudienceName } from './audience-name';
import { gateFor } from './iys';
import { WizardLabels } from './labels';
import { useIysGate } from './iys-gate';
import {
    audienceOf,
    count,
    createBody,
    isMarketing,
    offerFills,
    preflightBody,
    wizardProblems,
    wizardSteps,
    type Campaign,
    type WizardState,
    type WizardStep,
} from './model';
import { asksToRun, ButtonQuestion, useTemplateButtons } from './buttons';
import { categoryLabel, categoryRefusal, refusalText } from './category';
import { DEFAULT_PLAN, earliestTry } from './resend-plan';
import { ResendPlanFields } from './resend-plan-parts';
import { presets } from './schedule';
import { AudienceStep } from './wizard-audience';
import { ReviewStep } from './wizard-review';

type Template = NonNullable<WizardState['template']>;

/**
 * A new template's values: its own files, unless the offer brings the
 * image, and named variables that say what they are.
 */
function startValues(t: Template, offer?: WizardState['offer']): ParamValues {
    const shape = shapeOf(t);
    const v = withOwnFiles(t, emptyValues());
    if (offerFills(offer).media && shape.header === 'image') {
        v.media = undefined;
        v.mediaName = undefined;
    }
    if (!shape.named) return v;
    for (const [vars, into] of [
        [shape.headerVars, v.header],
        [shape.bodyVars, v.body],
    ] as const)
        for (const name of vars) {
            const field = suggestedField(name);
            if (field) into[name] = fieldToken(field);
        }
    return v;
}

/**
 * The campaign wizard, one step at a time: basics (name, sending number),
 * who receives it, an approved template, where its variables come from
 * (skipped when it has none) and a review with the estimated cost. The
 * audience comes before the template so that the previews can show a real
 * contact of it. Every step has its main button at the end and in the
 * header; the back button and the system's back go one step back.
 */
export function CampaignWizard({
    onDone,
    onCancel,
    initial,
}: {
    onDone: (c: Campaign) => void;
    onCancel: () => void;
    /** A start: "Start a campaign" on an offer gives its name, template and offer. */
    initial?: Partial<Pick<WizardState, 'name' | 'template' | 'offer'>>;
}) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const toast = useToast();
    const can = useCan();
    const me = useMe();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const readOnly = planReadOnly(me.data);
    // A new key once the audience changes after a stopped start (a new
    // draft; the one the stopped start created stays a draft).
    const keyRef = useRef(randomUUID());
    const [step, setStep] = useState<WizardStep>('basics');
    const [s, setS] = useState<WizardState>({
        name: '',
        classes: [],
        values: initial?.template
            ? startValues(initial.template, initial.offer)
            : emptyValues(),
        ...initial,
    });
    const [later, setLater] = useState(false);
    const [when, setWhen] = useState<string | null>(null);
    const [who, setWho] = useState(0);
    const errors = useFormErrors<string>();
    const tz = useTimeZone();
    const { remember } = useRecentTemplates();
    const update = (patch: Partial<WizardState>) =>
        setS((prev) => ({ ...prev, ...patch }));

    const numbers = usePhoneNumbers();
    // The default number until the person picks another one.
    const phoneNumberId =
        s.phoneNumberId ??
        numbers.data?.find((n) => n.is_default)?.id ??
        numbers.data?.[0]?.id;
    const number = numbers.data?.find((n) => n.id === phoneNumberId);
    const scheduledAt = later && when ? new Date(when) : undefined;
    const state: WizardState = { ...s, phoneNumberId, scheduledAt };
    const problems = wizardProblems(state);
    const steps = wizardSteps(s.template);
    const idx = steps.indexOf(step);
    const last = step === 'review';

    const audience = audienceOf(state);
    const audienceName = useAudienceName(audience);
    const sample = useAudienceSample(
        audience,
        (step === 'variables' || last) && can('contacts.read'),
    );
    const people = sample.data?.contacts ?? [];
    const person = people.length ? people[who % people.length] : undefined;
    const contact: SampleContact | undefined = person && {
        ...person,
        name: contactLabel(t, person),
    };

    const pfBody = last ? preflightBody(state) : null;
    const preflight = usePreflight(pfBody);
    // The time is moved around before it is right.
    const startAt = useDebounced(scheduledAt?.toISOString(), 400);
    const create = useCreateCampaign();
    const iysGate = useIysGate(() => {
        keyRef.current = randomUUID();
        create.reset();
        update({ consentedOnly: true });
        toast.show(t('campaigns.wizard.iys.consentedOnlySet'), 'success');
    });
    const canStart = can('campaigns.start') && !readOnly;

    const goTo = (to: WizardStep) => {
        errors.clear();
        setStep(to);
    };
    const back = idx > 0 ? steps[idx - 1]! : null;
    const leave = useStepBack({
        onBack: back ? () => goTo(back) : undefined,
        dirty: Boolean(s.name.trim() || s.template || audience),
        onLeave: onCancel,
    });

    /** Marks what is missing on a step; true when nothing is. */
    const check = (on: WizardStep) =>
        errors.check(
            Object.fromEntries(
                problems
                    .filter((p) => p.step === on)
                    .map((p) => [
                        p.field,
                        t(`campaigns.wizard.missing.${p.reason}`),
                    ]),
            ),
        );
    const next = () => {
        if (check(step)) goTo(steps[idx + 1]!);
    };
    /** Opens the step with the first problem and marks it there. */
    const showProblem = () => {
        const first = problems[0];
        if (!first) return;
        setStep(first.step);
        check(first.step);
    };

    // What the template's buttons start, and the answer for this campaign.
    const buttons = useTemplateButtons(last ? s.template?.id : undefined);
    const [answer, setAnswer] = useState<{ template: string; run: boolean }>();
    const [asked, setAsked] = useState(false);
    const runButtons =
        answer && answer.template === s.template?.id ? answer.run : null;

    const save = (start: boolean, confirmedCategory?: string) =>
        create.mutate(
            {
                confirmedCategory,
                runButtons,
                body: createBody(state),
                start,
                scheduledAt: scheduledAt?.toISOString(),
                key: keyRef.current,
            },
            {
                onSuccess: (c) => {
                    if (state.template) remember(state.template);
                    toast.show(
                        t(
                            !start
                                ? 'campaigns.wizard.draftSaved'
                                : scheduledAt
                                  ? 'campaigns.wizard.scheduled'
                                  : 'campaigns.done.start',
                        ),
                        'success',
                    );
                    onDone(c);
                },
                onError: (err) => {
                    if (gateFor(err)) iysGate(preflight.data?.iys);
                    const moved = categoryRefusal(err);
                    if (moved)
                        Alert.alert(
                            t('campaigns.category.title'),
                            refusalText(t, moved, intl),
                            [
                                { text: t('common.cancel'), style: 'cancel' },
                                {
                                    text: t('campaigns.category.confirm', {
                                        category: categoryLabel(
                                            t,
                                            moved.current,
                                        ),
                                    }),
                                    onPress: () => save(true, moved.current),
                                },
                            ],
                        );
                },
            },
        );
    const submit = (start: boolean) => {
        if (problems.length) return showProblem();
        if (start && runButtons === null && asksToRun(buttons.data?.buttons))
            return setAsked(true);
        if (!start || scheduledAt) return save(start);
        Alert.alert(
            t('campaigns.confirm.startTitle'),
            preflight.data
                ? t('campaigns.confirm.startBody', {
                      count: count(preflight.data.eligible, intl),
                  })
                : t('campaigns.confirm.startBodyAll'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('campaigns.actions.start'),
                    onPress: () => save(true),
                },
            ],
        );
    };
    const starting = create.isPending && create.variables?.start === true;
    const submitLabel = later
        ? t('campaigns.wizard.scheduleShort')
        : t('campaigns.wizard.startShort');

    const preview = s.template ? (
        <GroupBox
            title={
                contact?.name
                    ? t('campaigns.wizard.previewFor', { name: contact.name })
                    : t('campaigns.wizard.preview')
            }
            footer={
                contact
                    ? undefined
                    : sample.isPending && sample.fetchStatus !== 'idle'
                      ? t('campaigns.wizard.previewLoading')
                      : t('campaigns.wizard.previewNobody')
            }
            padded={false}
        >
            <TemplatePreviewBubble
                testID="wizard-preview"
                label={t('campaigns.wizard.preview')}
                ws={ws}
                headers={headers}
                view={messageView(s.template, s.values, contact, (id) =>
                    libraryAssetUrl(ws, id),
                )}
            />
            {people.length > 1 ? (
                <SheetButton
                    plain
                    icon={Users}
                    testID="wizard-preview-next"
                    label={t('campaigns.wizard.previewNext')}
                    onPress={() => setWho((n) => n + 1)}
                />
            ) : null}
        </GroupBox>
    ) : null;

    return (
        <>
            <Stack.Screen
                options={{
                    title: t('campaigns.wizard.title'),
                    headerBackVisible: !leave.blocked,
                    gestureEnabled: !leave.blocked,
                    headerLeft: leave.blocked
                        ? () => (
                              <HeaderTextButton
                                  testID="wizard-back"
                                  label={leave.label}
                                  onPress={leave.back}
                              />
                          )
                        : undefined,
                    headerRight: () =>
                        !last ? (
                            <HeaderTextButton
                                testID="wizard-next"
                                label={t('campaigns.wizard.next')}
                                prominent
                                onPress={next}
                            />
                        ) : canStart ? (
                            <HeaderTextButton
                                testID="wizard-submit"
                                label={submitLabel}
                                prominent
                                loading={starting}
                                disabled={create.isPending}
                                onPress={() => submit(true)}
                            />
                        ) : null,
                }}
            />
            <View testID="campaign-wizard" style={{ flex: 1 }}>
                <OfflineBanner />
                {/* A new step starts at its top. */}
                <ScrollBody key={step} keyboard>
                    <StepHeader
                        testID="wizard-step"
                        steps={steps.map((x) =>
                            t(`campaigns.wizard.steps.${x}`),
                        )}
                        index={idx}
                        hint={t(`campaigns.wizard.stepHints.${step}`)}
                        onStep={(i) => goTo(steps[i]!)}
                    />

                    {step === 'basics' ? (
                        <>
                            <TextField
                                testID="wizard-name"
                                label={t('campaigns.wizard.name')}
                                hint={t('campaigns.wizard.nameHint')}
                                placeholder={t(
                                    'campaigns.wizard.namePlaceholder',
                                )}
                                value={s.name}
                                maxLength={120}
                                returnKeyType="next"
                                onChangeText={(name) => update({ name })}
                                {...errors.field('name')}
                            />
                            <FieldFrame
                                label={t('campaigns.wizard.number')}
                                error={errors.errors.number}
                                errorTestID="wizard-number-error"
                            >
                                {numbers.isPending ? (
                                    <StateView kind="loading" />
                                ) : numbers.isError ? (
                                    <ErrorNotice
                                        title={errorMessage(t, numbers.error)}
                                        onRetry={() => void numbers.refetch()}
                                    />
                                ) : numbers.data.length ? (
                                    <View
                                        role="radiogroup"
                                        style={{ gap: spacing.sm }}
                                    >
                                        {numbers.data.map((n) => (
                                            <ChoiceCard
                                                key={n.id}
                                                testID={`wizard-number-${n.id}`}
                                                title={
                                                    n.verified_name ||
                                                    n.account_name
                                                }
                                                body={n.display_phone_number}
                                                selected={
                                                    n.id === phoneNumberId
                                                }
                                                onPress={() => {
                                                    errors.clear('number');
                                                    update({
                                                        phoneNumberId: n.id,
                                                        // Templates belong
                                                        // to one account.
                                                        ...(n.account_id ===
                                                        number?.account_id
                                                            ? {}
                                                            : {
                                                                  template:
                                                                      undefined,
                                                                  values: emptyValues(),
                                                              }),
                                                    });
                                                }}
                                            />
                                        ))}
                                    </View>
                                ) : (
                                    <Notice
                                        tone="warning"
                                        title={t('campaigns.wizard.noNumbers')}
                                    />
                                )}
                            </FieldFrame>
                            <WizardLabels
                                value={s.labelIds ?? []}
                                onChange={(labelIds) => update({ labelIds })}
                            />
                        </>
                    ) : null}

                    {step === 'audience' ? (
                        <AudienceStep
                            state={state}
                            update={(p) => {
                                setWho(0);
                                update(p);
                            }}
                            errors={errors}
                        />
                    ) : null}

                    {step === 'template' && s.offer ? (
                        <Notice
                            testID="wizard-offer"
                            title={t('offers.linked', { title: s.offer.title })}
                            body={t('offers.linkedHint')}
                        />
                    ) : null}
                    {step === 'template' ? (
                        <FieldFrame
                            {...errors.field('template')}
                            errorTestID="wizard-template-error"
                        >
                            {s.template ? (
                                <View
                                    testID="wizard-template"
                                    style={{ gap: spacing.lg }}
                                >
                                    <TemplateStatusNotice
                                        template={s.template}
                                    />
                                    <GroupBox
                                        title={s.template.name}
                                        verbatim
                                        padded={false}
                                    >
                                        <TemplateFullPreview
                                            template={s.template}
                                        />
                                    </GroupBox>
                                    <TemplateFacts template={s.template} />
                                    <SheetButton
                                        plain
                                        icon={LayoutTemplate}
                                        testID="wizard-template-change"
                                        label={t('templates.picker.change')}
                                        onPress={() => {
                                            errors.clear();
                                            update({ template: undefined });
                                        }}
                                    />
                                </View>
                            ) : (
                                <TemplateBrowser
                                    accountId={number?.account_id}
                                    edge={spacing.lg}
                                    onPick={(template) => {
                                        errors.clear();
                                        update({
                                            template,
                                            values: startValues(
                                                template,
                                                s.offer,
                                            ),
                                        });
                                    }}
                                />
                            )}
                        </FieldFrame>
                    ) : null}

                    {step === 'variables' && s.template ? (
                        <>
                            {preview}
                            <TemplateValuesEditor
                                key={templateKey(s.template)}
                                template={s.template}
                                values={s.values}
                                onChange={(values) => update({ values })}
                                contact={contact}
                                errors={errors}
                            />
                        </>
                    ) : null}

                    {last ? (
                        <>
                            {readOnly ? (
                                <Notice
                                    tone="warning"
                                    title={t('campaigns.readOnly')}
                                />
                            ) : !canStart ? (
                                <Notice
                                    testID="wizard-cannot-start"
                                    title={t('campaigns.wizard.cannotStart')}
                                />
                            ) : null}
                            {problems[0] ? (
                                <ErrorNotice
                                    testID="wizard-problem"
                                    title={t(
                                        `campaigns.wizard.missing.${problems[0].reason}`,
                                    )}
                                    onFix={showProblem}
                                />
                            ) : null}
                            <ReviewStep
                                preflightBody={pfBody}
                                forecastBody={
                                    pfBody && {
                                        ...pfBody,
                                        ...(startAt
                                            ? { scheduled_at: startAt }
                                            : {}),
                                    }
                                }
                                later={later}
                                onLater={(v) => {
                                    errors.clear();
                                    setLater(v);
                                    if (v && !when)
                                        setWhen(
                                            presets(
                                                tz.zone,
                                            )[0]!.at.toISOString(),
                                        );
                                }}
                                when={when}
                                onWhen={setWhen}
                                presets={presets(tz.zone).map((p) => ({
                                    ...p,
                                    label: t(
                                        p.key === 'hour'
                                            ? 'campaigns.wizard.inAnHour'
                                            : 'campaigns.wizard.tomorrowMorning',
                                    ),
                                }))}
                                errors={errors}
                                summary={{
                                    name: s.name,
                                    number: number
                                        ? `${number.verified_name || number.account_name} · ${number.display_phone_number}`
                                        : '–',
                                    audience: audienceName.name
                                        ? `${audienceName.name} (${audienceName.kind})`
                                        : audienceName.kind,
                                    template: s.template
                                        ? `${s.template.name} · ${languageName(s.template.language)}`
                                        : '–',
                                }}
                                onEdit={goTo}
                                preview={preview}
                                consentedOnly={s.consentedOnly === true}
                                onConsentedOnly={(v) => {
                                    keyRef.current = randomUUID();
                                    update({ consentedOnly: v });
                                }}
                                resendPlan={
                                    isMarketing(state) ? (
                                        <ResendPlanFields
                                            value={s.resend ?? DEFAULT_PLAN}
                                            onChange={(resend) => {
                                                errors.clear('resendAt');
                                                errors.clear('resendUntil');
                                                if (create.isError) {
                                                    // A new request, not the
                                                    // refused one again.
                                                    keyRef.current =
                                                        randomUUID();
                                                    create.reset();
                                                }
                                                update({ resend });
                                            }}
                                            earliest={earliestTry(
                                                undefined,
                                                scheduledAt,
                                            )}
                                            errors={{
                                                at: errors.errors.resendAt,
                                                until: errors.errors
                                                    .resendUntil,
                                            }}
                                        />
                                    ) : null
                                }
                            />
                            {create.isError ? (
                                <ErrorNotice
                                    testID="wizard-failed"
                                    title={t('campaigns.wizard.notSaved')}
                                    body={errorMessage(t, create.error)}
                                />
                            ) : null}
                        </>
                    ) : null}

                    {last && canStart ? (
                        <ButtonQuestion
                            loaded={buttons}
                            value={runButtons}
                            onChange={(run) => {
                                // Another answer is another request.
                                keyRef.current = randomUUID();
                                setAnswer({ template: s.template!.id, run });
                            }}
                            missing={asked}
                        />
                    ) : null}

                    <View style={{ gap: spacing.sm }}>
                        {!last ? (
                            step === 'template' && !s.template ? null : (
                                <SheetButton
                                    testID="wizard-continue"
                                    icon={ArrowRight}
                                    label={t('campaigns.wizard.continueTo', {
                                        step: t(
                                            `campaigns.wizard.steps.${steps[idx + 1]!}`,
                                        ),
                                    })}
                                    onPress={next}
                                />
                            )
                        ) : (
                            <>
                                {canStart ? (
                                    <SheetButton
                                        testID="wizard-send"
                                        icon={later ? CalendarClock : Send}
                                        label={t(
                                            later
                                                ? 'campaigns.wizard.schedule'
                                                : 'campaigns.wizard.startCampaign',
                                        )}
                                        loading={starting}
                                        disabled={create.isPending}
                                        onPress={() => submit(true)}
                                    />
                                ) : null}
                                <SheetButton
                                    plain={canStart}
                                    testID="wizard-draft"
                                    icon={Save}
                                    label={t('campaigns.wizard.saveDraft')}
                                    loading={create.isPending && !starting}
                                    disabled={create.isPending}
                                    onPress={() => submit(false)}
                                />
                            </>
                        )}
                    </View>
                </ScrollBody>
            </View>
        </>
    );
}
