import { RNHostView } from '@expo/ui';
import { randomUUID } from 'expo-crypto';
import { Stack } from 'expo-router';
import { Check, FileImage, Save } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe, useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { planReadOnly } from '@/features/gates/gates';
import { useTemplates } from '@/features/inbox/api';
import { libraryAssetUrl, useAuthHeaders } from '@/features/inbox/media';
import { emptyValues } from '@/features/inbox/template-params';
import { definitionView } from '@/features/inbox/template-view';
import {
    parseComponents,
    slotsOf,
    templateKey,
} from '@/features/inbox/templates';
import { LibraryPicker } from '@/features/library/picker';
import { TemplatePreviewBubble } from '@/features/templates/preview';
import { useI18n } from '@/i18n/i18n';
import { FormDateTimeField, useTimeZone } from '@/ui/date';
import {
    Form,
    FormError,
    FormItem,
    FormNotice,
    FormPicker,
    FormSection,
    FormSwitch,
    FormTextField,
    HeaderTextButton,
    NoticeAction,
    useFormErrors,
    useToast,
} from '@/ui/kit';

import {
    useCreateCampaign,
    useForecast,
    useGroups,
    usePhoneNumbers,
    usePreflight,
    useSegments,
} from './api';
import {
    count,
    createBody,
    formatEta,
    headerMediaKind,
    preflightBody,
    wizardProblems,
    type AudienceKind,
    type Campaign,
    type WizardState,
    type WizardStep,
} from './model';
import { presets } from './schedule';

const STEPS: WizardStep[] = ['basics', 'audience', 'template', 'schedule'];

/** A choice row: a check mark when picked. */
function ChoiceItem({
    title,
    subtitle,
    selected,
    onPress,
    testID,
}: {
    title: string;
    subtitle?: string;
    selected: boolean;
    onPress: () => void;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <FormItem
            testID={testID}
            title={title}
            subtitle={subtitle}
            onPress={onPress}
            trailing={
                selected ? (
                    <Check color={colors.primary} size={20} />
                ) : undefined
            }
        />
    );
}

/**
 * The campaign wizard as native forms, one step at a time: basics (name,
 * sending number), audience (everyone, a tag, a group or a segment), an
 * approved template with its variables, header file and the message's
 * preview, then a review with the preflight and the forecast. The header
 * steps back and forward; the last step sends, schedules or saves a draft.
 */
export function CampaignWizard({ onDone }: { onDone: (c: Campaign) => void }) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const toast = useToast();
    const can = useCan();
    const me = useMe();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const readOnly = planReadOnly(me.data);
    const key = useRef(randomUUID()).current;
    const [step, setStep] = useState<WizardStep>('basics');
    const [s, setS] = useState<WizardState>({
        name: '',
        audienceKind: 'tag',
        values: emptyValues(),
    });
    const [later, setLater] = useState(false);
    const [when, setWhen] = useState<string | null>(null);
    const errors = useFormErrors<string>();
    const tz = useTimeZone();
    const [picker, setPicker] = useState(false);
    const update = (patch: Partial<WizardState>) =>
        setS((prev) => ({ ...prev, ...patch }));

    const numbers = usePhoneNumbers();
    // The default number until the person picks another one.
    const phoneNumberId =
        s.phoneNumberId ??
        numbers.data?.find((n) => n.is_default)?.id ??
        numbers.data?.[0]?.id;
    const number = numbers.data?.find((n) => n.id === phoneNumberId);
    const tags = useTags();
    const groups = useGroups(step === 'audience');
    const segments = useSegments(step === 'audience');
    const templates = useTemplates(number?.account_id);
    const scheduledAt = later && when ? new Date(when) : null;
    const state: WizardState = {
        ...s,
        phoneNumberId,
        scheduledAt: scheduledAt ?? undefined,
    };
    const problems = wizardProblems(state);

    const pfBody = useDebounced(
        JSON.stringify(step === 'schedule' ? preflightBody(state) : null),
        400,
    );
    const preflight = usePreflight(JSON.parse(pfBody));
    const forecast = useForecast(
        step === 'schedule' && s.template && preflightBody(state)
            ? {
                  ...preflightBody(state)!,
                  ...(scheduledAt
                      ? { scheduled_at: scheduledAt.toISOString() }
                      : {}),
              }
            : null,
    );
    const create = useCreateCampaign();

    const idx = STEPS.indexOf(step);
    const mediaKind = headerMediaKind(s.template);
    const slots = s.template ? slotsOf(s.template) : null;
    const parsed = useMemo(
        () => (s.template ? parseComponents(s.template.components) : null),
        [s.template],
    );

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
    const goTo = (to: WizardStep) => {
        errors.clear();
        setStep(to);
    };
    /** Opens the step with the first problem and marks it there. */
    const showProblem = () => {
        const first = problems[0];
        if (!first) return;
        setStep(first.step);
        check(first.step);
    };
    const next = () => {
        if (check(step)) goTo(STEPS[idx + 1]!);
    };

    const submit = (start: boolean) => {
        if (problems.length) return showProblem();
        create.mutate(
            {
                body: createBody(state),
                start,
                scheduledAt: scheduledAt?.toISOString(),
                key,
            },
            {
                onSuccess: (c) => {
                    toast.show(t('campaigns.wizard.created'), 'success');
                    onDone(c);
                },
            },
        );
    };
    const sectionError = (field: string) => {
        const text = errors.errors[field];
        return text ? (
            <FormError testID={`wizard-${field}-error`}>{text}</FormError>
        ) : null;
    };

    const audienceOptions =
        s.audienceKind === 'tag'
            ? (tags.data ?? []).map((x) => ({
                  id: x.id,
                  name: x.name,
                  members: x.contact_count,
              }))
            : s.audienceKind === 'group'
              ? (groups.data ?? []).map((x) => ({
                    id: x.id,
                    name: x.name,
                    members: x.member_count,
                }))
              : s.audienceKind === 'segment'
                ? (segments.data ?? []).map((x) => ({
                      id: x.id,
                      name: x.name,
                      members: undefined as number | undefined,
                  }))
                : [];
    const loadingOptions =
        (s.audienceKind === 'tag' && tags.isPending) ||
        (s.audienceKind === 'group' && groups.isPending) ||
        (s.audienceKind === 'segment' && segments.isPending);

    const last = idx === STEPS.length - 1;
    const canStart = can('campaigns.start') && !readOnly;
    const stepLabel = t('campaigns.wizard.step', {
        index: idx + 1,
        count: STEPS.length,
    });
    const setValue = (
        part: 'header' | 'body' | 'buttons',
        k: string | number,
        v: string,
    ) =>
        update({
            values: { ...s.values, [part]: { ...s.values[part], [k]: v } },
        });
    const whenPresets = presets(tz.zone).map((p) => ({
        ...p,
        label: t(
            p.key === 'hour'
                ? 'campaigns.wizard.inAnHour'
                : 'campaigns.wizard.tomorrowMorning',
        ),
    }));

    return (
        <>
            <Stack.Screen
                options={{
                    title: t(`campaigns.wizard.steps.${step}`),
                    headerBackVisible: idx === 0,
                    headerLeft:
                        idx > 0
                            ? () => (
                                  <HeaderTextButton
                                      testID="wizard-back"
                                      label={t('campaigns.wizard.back')}
                                      onPress={() => goTo(STEPS[idx - 1]!)}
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
                                label={
                                    later
                                        ? t('campaigns.wizard.scheduleShort')
                                        : t('campaigns.wizard.startShort')
                                }
                                prominent
                                loading={
                                    create.isPending &&
                                    create.variables?.start === true
                                }
                                disabled={create.isPending}
                                onPress={() => submit(true)}
                            />
                        ) : null,
                }}
            />
            <View testID="campaign-wizard" style={{ flex: 1 }}>
                <Form>
                    {step === 'basics' ? (
                        <>
                            <FormSection title={stepLabel}>
                                <FormTextField
                                    testID="wizard-name"
                                    label={t('campaigns.wizard.name')}
                                    placeholder={t(
                                        'campaigns.wizard.namePlaceholder',
                                    )}
                                    value={s.name}
                                    maxLength={120}
                                    onChangeText={(name) => update({ name })}
                                    {...errors.field('name')}
                                />
                            </FormSection>
                            <FormSection title={t('campaigns.wizard.number')}>
                                {sectionError('number')}
                                {numbers.isPending ? (
                                    <FormItem title={t('common.loading')} />
                                ) : numbers.data?.length ? (
                                    numbers.data.map((n) => (
                                        <ChoiceItem
                                            key={n.id}
                                            testID={`wizard-number-${n.id}`}
                                            title={
                                                n.verified_name ||
                                                n.account_name
                                            }
                                            subtitle={n.display_phone_number}
                                            selected={n.id === phoneNumberId}
                                            onPress={() =>
                                                update({
                                                    phoneNumberId: n.id,
                                                    template: undefined,
                                                    headerAsset: undefined,
                                                    values: emptyValues(),
                                                })
                                            }
                                        />
                                    ))
                                ) : (
                                    <FormItem
                                        title={t('campaigns.wizard.noNumbers')}
                                    />
                                )}
                            </FormSection>
                        </>
                    ) : null}

                    {step === 'audience' ? (
                        <>
                            <FormSection title={stepLabel}>
                                <FormPicker<AudienceKind>
                                    testID="wizard-audience"
                                    label={t('campaigns.wizard.audienceKind')}
                                    value={s.audienceKind}
                                    onChange={(audienceKind) =>
                                        update({
                                            audienceKind,
                                            audienceId: undefined,
                                        })
                                    }
                                    options={[
                                        {
                                            value: 'tag',
                                            label: t(
                                                'campaigns.wizard.pickTag',
                                            ),
                                        },
                                        {
                                            value: 'group',
                                            label: t(
                                                'campaigns.wizard.pickGroup',
                                            ),
                                        },
                                        {
                                            value: 'segment',
                                            label: t(
                                                'campaigns.wizard.pickSegment',
                                            ),
                                        },
                                        {
                                            value: 'all',
                                            label: t('campaigns.audienceAll'),
                                        },
                                    ]}
                                />
                            </FormSection>
                            {s.audienceKind !== 'all' ? (
                                <FormSection
                                    title={t('campaigns.wizard.audienceKind')}
                                >
                                    {sectionError('audience')}
                                    {loadingOptions ? (
                                        <FormItem title={t('common.loading')} />
                                    ) : audienceOptions.length === 0 ? (
                                        <FormItem
                                            title={t(
                                                'campaigns.wizard.noOptions',
                                            )}
                                        />
                                    ) : (
                                        audienceOptions.map((o) => (
                                            <ChoiceItem
                                                key={o.id}
                                                testID={`wizard-audience-${o.id}`}
                                                title={o.name}
                                                subtitle={
                                                    typeof o.members ===
                                                    'number'
                                                        ? t(
                                                              'campaigns.wizard.members',
                                                              {
                                                                  count: o.members,
                                                              },
                                                          )
                                                        : undefined
                                                }
                                                selected={o.id === s.audienceId}
                                                onPress={() => {
                                                    errors.clear('audience');
                                                    update({
                                                        audienceId: o.id,
                                                    });
                                                }}
                                            />
                                        ))
                                    )}
                                </FormSection>
                            ) : null}
                        </>
                    ) : null}

                    {step === 'template' ? (
                        <>
                            <FormSection
                                title={`${stepLabel} · ${t('campaigns.wizard.template')}`}
                            >
                                {sectionError('template')}
                                {templates.isPending ? (
                                    <FormItem title={t('common.loading')} />
                                ) : templates.data?.length ? (
                                    templates.data.map((tpl) => (
                                        <ChoiceItem
                                            key={tpl.id}
                                            testID={`wizard-template-${tpl.name}`}
                                            title={tpl.name}
                                            subtitle={`${tpl.language} · ${tpl.category}`}
                                            selected={
                                                !!s.template &&
                                                templateKey(s.template) ===
                                                    templateKey(tpl)
                                            }
                                            onPress={() => {
                                                errors.clear();
                                                update({
                                                    template: tpl,
                                                    values: emptyValues(),
                                                    headerAsset: undefined,
                                                });
                                            }}
                                        />
                                    ))
                                ) : (
                                    <FormItem
                                        title={t(
                                            'campaigns.wizard.noTemplates',
                                        )}
                                    />
                                )}
                            </FormSection>
                            {s.template && mediaKind ? (
                                <FormSection
                                    title={t('campaigns.wizard.mediaHeader')}
                                    footer={t(
                                        'campaigns.wizard.mediaHeaderHint',
                                    )}
                                >
                                    {sectionError('header')}
                                    <FormItem
                                        testID="wizard-media"
                                        title={
                                            s.headerAsset?.name ??
                                            t('campaigns.wizard.pickMedia')
                                        }
                                        leading={
                                            <FileImage
                                                size={20}
                                                color={colors.primary}
                                            />
                                        }
                                        chevron
                                        onPress={() => setPicker(true)}
                                    />
                                </FormSection>
                            ) : null}
                            {s.template &&
                            slots &&
                            (slots.header.length ||
                                slots.body.length ||
                                slots.urlButtons.length) ? (
                                <FormSection
                                    title={t('campaigns.wizard.values')}
                                    footer={t('campaigns.wizard.valuesHint')}
                                >
                                    {slots.header.map((k) => (
                                        <FormTextField
                                            key={`h-${k}`}
                                            testID={`wizard-header-${k}`}
                                            label={t(
                                                'campaigns.wizard.header',
                                                {
                                                    name: `{{${k}}}`,
                                                },
                                            )}
                                            value={s.values.header[k] ?? ''}
                                            autoCapitalize="none"
                                            onChangeText={(v) =>
                                                setValue('header', k, v)
                                            }
                                            {...errors.field(`header.${k}`)}
                                        />
                                    ))}
                                    {slots.body.map((k) => (
                                        <FormTextField
                                            key={`b-${k}`}
                                            testID={`wizard-body-${k}`}
                                            label={t('campaigns.wizard.body', {
                                                name: `{{${k}}}`,
                                            })}
                                            value={s.values.body[k] ?? ''}
                                            autoCapitalize="none"
                                            onChangeText={(v) =>
                                                setValue('body', k, v)
                                            }
                                            {...errors.field(`body.${k}`)}
                                        />
                                    ))}
                                    {slots.urlButtons.map((i) => (
                                        <FormTextField
                                            key={`u-${i}`}
                                            testID={`wizard-button-${i}`}
                                            label={t(
                                                'campaigns.wizard.button',
                                                {
                                                    text:
                                                        parsed?.buttons[i]
                                                            ?.text ?? '',
                                                },
                                            )}
                                            value={s.values.buttons[i] ?? ''}
                                            autoCapitalize="none"
                                            autoCorrect={false}
                                            onChangeText={(v) =>
                                                setValue('buttons', i, v)
                                            }
                                            {...errors.field(`button.${i}`)}
                                        />
                                    ))}
                                </FormSection>
                            ) : null}
                            {s.template ? (
                                <FormSection
                                    title={t('campaigns.wizard.preview')}
                                >
                                    <RNHostView
                                        matchContents={{ vertical: true }}
                                    >
                                        <View style={{ paddingVertical: 4 }}>
                                            <TemplatePreviewBubble
                                                testID="wizard-preview"
                                                label={t(
                                                    'campaigns.wizard.preview',
                                                )}
                                                ws={ws}
                                                headers={headers}
                                                view={{
                                                    ...definitionView(
                                                        s.template,
                                                        {
                                                            header: s.values
                                                                .header,
                                                            body: s.values.body,
                                                        },
                                                    ),
                                                    ...(s.headerAsset
                                                        ? {
                                                              mediaSrc:
                                                                  libraryAssetUrl(
                                                                      ws,
                                                                      s
                                                                          .headerAsset
                                                                          .id,
                                                                  ),
                                                              mediaName:
                                                                  s.headerAsset
                                                                      .name,
                                                          }
                                                        : {}),
                                                }}
                                            />
                                        </View>
                                    </RNHostView>
                                </FormSection>
                            ) : null}
                        </>
                    ) : null}

                    {step === 'schedule' ? (
                        <>
                            {readOnly ? (
                                <FormNotice
                                    tone="warning"
                                    title={t('campaigns.readOnly')}
                                />
                            ) : null}
                            {problems[0] ? (
                                <FormNotice
                                    testID="wizard-problem"
                                    tone="danger"
                                    title={t(
                                        `campaigns.wizard.missing.${problems[0].reason}`,
                                    )}
                                    action={
                                        <NoticeAction
                                            testID="wizard-problem-fix"
                                            tone="danger"
                                            label={t('ui.fix')}
                                            onPress={showProblem}
                                        />
                                    }
                                />
                            ) : create.isError ? (
                                <FormNotice
                                    testID="wizard-failed"
                                    tone="danger"
                                    title={errorMessage(t, create.error)}
                                />
                            ) : null}
                            <FormSection title={stepLabel}>
                                <FormSwitch
                                    testID="wizard-later"
                                    label={t('campaigns.wizard.sendLater')}
                                    value={later}
                                    onValueChange={(v) => {
                                        errors.clear();
                                        setLater(v);
                                        if (v && !when)
                                            setWhen(
                                                whenPresets[0]!.at.toISOString(),
                                            );
                                    }}
                                />
                                {later ? (
                                    <FormDateTimeField
                                        testID="wizard-when"
                                        label={t('campaigns.wizard.when')}
                                        value={when}
                                        onChange={setWhen}
                                        min={new Date()}
                                        presets={whenPresets}
                                        {...errors.field('schedule')}
                                    />
                                ) : null}
                            </FormSection>
                            <FormSection
                                title={t('campaigns.wizard.preflight')}
                            >
                                {preflight.isFetching && !preflight.data ? (
                                    <FormItem
                                        title={t('campaigns.wizard.checking')}
                                    />
                                ) : preflight.isError ? (
                                    <FormItem
                                        tone="destructive"
                                        title={errorMessage(t, preflight.error)}
                                    />
                                ) : preflight.data ? (
                                    <>
                                        <FormItem
                                            testID="preflight-eligible"
                                            title={t(
                                                'campaigns.wizard.eligible',
                                            )}
                                            trailing={count(
                                                preflight.data.eligible,
                                                intl,
                                            )}
                                        />
                                        {preflight.data.warned ? (
                                            <FormItem
                                                title={t(
                                                    'campaigns.wizard.warned',
                                                )}
                                                trailing={count(
                                                    preflight.data.warned,
                                                    intl,
                                                )}
                                            />
                                        ) : null}
                                        {preflight.data.blocked ? (
                                            <FormItem
                                                title={t(
                                                    'campaigns.wizard.blocked',
                                                )}
                                                subtitle={preflight.data.blocked_reasons
                                                    .map(
                                                        (r) =>
                                                            `${t(`campaigns.wizard.reason.${r.reason}`)} ${count(r.count, intl)}`,
                                                    )
                                                    .join(' · ')}
                                                trailing={count(
                                                    preflight.data.blocked,
                                                    intl,
                                                )}
                                            />
                                        ) : null}
                                    </>
                                ) : null}
                                {forecast.data?.duration_seconds ? (
                                    <FormItem
                                        title={t('campaigns.wizard.estimate')}
                                        subtitle={
                                            forecast.data.finish_at
                                                ? t(
                                                      'campaigns.wizard.finishAt',
                                                      {
                                                          when: tz.format(
                                                              forecast.data
                                                                  .finish_at,
                                                          ),
                                                      },
                                                  )
                                                : undefined
                                        }
                                        trailing={
                                            formatEta(
                                                forecast.data.duration_seconds,
                                                {
                                                    h: t('campaigns.units.h'),
                                                    min: t(
                                                        'campaigns.units.min',
                                                    ),
                                                    s: t('campaigns.units.s'),
                                                },
                                            ) ?? '–'
                                        }
                                    />
                                ) : null}
                            </FormSection>
                            <FormSection title={t('campaigns.details')}>
                                <FormItem
                                    title={t('campaigns.wizard.name')}
                                    trailing={s.name || '–'}
                                />
                                <FormItem
                                    title={t('campaigns.number')}
                                    subtitle={
                                        number
                                            ? `${number.verified_name || number.account_name} · ${number.display_phone_number}`
                                            : '–'
                                    }
                                />
                                <FormItem
                                    title={t('campaigns.template')}
                                    subtitle={
                                        s.template
                                            ? `${s.template.name} (${s.template.language})`
                                            : '–'
                                    }
                                />
                            </FormSection>
                            <FormSection>
                                <FormItem
                                    testID="wizard-draft"
                                    title={
                                        create.isPending &&
                                        create.variables?.start === false
                                            ? `${t('campaigns.wizard.saveDraft')}…`
                                            : t('campaigns.wizard.saveDraft')
                                    }
                                    leading={
                                        <Save
                                            size={20}
                                            color={colors.primary}
                                        />
                                    }
                                    tone="accent"
                                    onPress={
                                        create.isPending
                                            ? undefined
                                            : () => submit(false)
                                    }
                                />
                            </FormSection>
                        </>
                    ) : null}
                </Form>
            </View>
            {mediaKind ? (
                <LibraryPicker
                    visible={picker}
                    onClose={() => setPicker(false)}
                    kinds={[mediaKind]}
                    onPick={(a) => {
                        errors.clear('header');
                        update({
                            headerAsset: {
                                id: a.id,
                                kind: mediaKind,
                                name: a.name,
                            },
                        });
                    }}
                />
            ) : null}
        </>
    );
}
