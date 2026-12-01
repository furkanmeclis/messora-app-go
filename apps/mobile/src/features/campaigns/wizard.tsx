import { RNHostView } from '@expo/ui';
import { randomUUID } from 'expo-crypto';
import { Stack } from 'expo-router';
import { Check, Clock, FileImage, Save } from 'lucide-react-native';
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
import { formatWhen } from '@/features/notifications/center';
import { TemplatePreviewBubble } from '@/features/templates/preview';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Form,
    FormItem,
    FormPicker,
    FormSection,
    FormSwitch,
    FormTextField,
    HeaderTextButton,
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
    wizardProblem,
    type AudienceKind,
    type Campaign,
    type WizardState,
    type WizardStep,
} from './model';
import { Notice } from './pills';
import {
    formatLocalDate,
    formatLocalTime,
    parseLocal,
    presets,
} from './schedule';

const STEPS: WizardStep[] = ['basics', 'audience', 'template', 'schedule'];

/** Which step a problem belongs to (to jump back to it). */
const PROBLEM_STEP: Record<string, WizardStep> = {
    name: 'basics',
    number: 'basics',
    audience: 'audience',
    template: 'template',
    header: 'template',
    values: 'template',
    schedule: 'schedule',
};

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
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    // Presets rewrite the date and time fields (they keep their own text).
    const [whenKey, setWhenKey] = useState(0);
    const [tried, setTried] = useState(false);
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
    const scheduledAt = later ? parseLocal(date, time) : null;
    const state: WizardState = {
        ...s,
        phoneNumberId,
        scheduledAt: scheduledAt ?? undefined,
    };
    const problem =
        wizardProblem(state) ?? (later && !scheduledAt ? 'schedule' : null);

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

    const submit = (start: boolean) => {
        setTried(true);
        if (problem) {
            toast.show(
                t(`campaigns.wizard.missing.${problem}` as MessageKey),
                'error',
            );
            setStep(PROBLEM_STEP[problem] ?? 'basics');
            return;
        }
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
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    };
    /** The inline message of a field's problem once a send was tried. */
    const issue = (p: string) =>
        tried && problem === p
            ? t(`campaigns.wizard.missing.${p}` as MessageKey)
            : undefined;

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
                                      onPress={() => setStep(STEPS[idx - 1]!)}
                                  />
                              )
                            : undefined,
                    headerRight: () =>
                        !last ? (
                            <HeaderTextButton
                                testID="wizard-next"
                                label={t('campaigns.wizard.next')}
                                prominent
                                onPress={() => setStep(STEPS[idx + 1]!)}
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
                                    error={issue('name')}
                                    onChangeText={(name) => update({ name })}
                                />
                            </FormSection>
                            <FormSection
                                title={t('campaigns.wizard.number')}
                                footer={issue('number')}
                            >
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
                                    footer={issue('audience')}
                                >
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
                                                onPress={() =>
                                                    update({ audienceId: o.id })
                                                }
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
                                footer={issue('template')}
                            >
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
                                            onPress={() =>
                                                update({
                                                    template: tpl,
                                                    values: emptyValues(),
                                                    headerAsset: undefined,
                                                })
                                            }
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
                                    footer={
                                        issue('header') ??
                                        t('campaigns.wizard.mediaHeaderHint')
                                    }
                                >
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
                                            error={
                                                tried &&
                                                problem === 'values' &&
                                                !s.values.header[k]?.trim()
                                                    ? t(
                                                          'campaigns.wizard.missing.values',
                                                      )
                                                    : undefined
                                            }
                                            onChangeText={(v) =>
                                                setValue('header', k, v)
                                            }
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
                                            error={
                                                tried &&
                                                problem === 'values' &&
                                                !s.values.body[k]?.trim()
                                                    ? t(
                                                          'campaigns.wizard.missing.values',
                                                      )
                                                    : undefined
                                            }
                                            onChangeText={(v) =>
                                                setValue('body', k, v)
                                            }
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
                                        />
                                    ))}
                                </FormSection>
                            ) : null}
                            {s.template ? (
                                <FormSection
                                    title={t('campaigns.wizard.preview')}
                                >
                                    <RNHostView matchContents>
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
                            <FormSection title={stepLabel}>
                                <FormSwitch
                                    testID="wizard-later"
                                    label={t('campaigns.wizard.sendLater')}
                                    value={later}
                                    onValueChange={(v) => {
                                        setLater(v);
                                        if (v && !date) {
                                            const p = presets()[0]!.at;
                                            setDate(formatLocalDate(p));
                                            setTime(formatLocalTime(p));
                                            setWhenKey((k) => k + 1);
                                        }
                                    }}
                                />
                                {later ? (
                                    <>
                                        {presets().map((p) => (
                                            <FormItem
                                                key={p.key}
                                                testID={`wizard-preset-${p.key}`}
                                                title={t(
                                                    p.key === 'hour'
                                                        ? 'campaigns.wizard.inAnHour'
                                                        : 'campaigns.wizard.tomorrowMorning',
                                                )}
                                                leading={
                                                    <Clock
                                                        size={20}
                                                        color={colors.primary}
                                                    />
                                                }
                                                tone="accent"
                                                onPress={() => {
                                                    setDate(
                                                        formatLocalDate(p.at),
                                                    );
                                                    setTime(
                                                        formatLocalTime(p.at),
                                                    );
                                                    setWhenKey((k) => k + 1);
                                                }}
                                            />
                                        ))}
                                        <FormTextField
                                            key={`d-${whenKey}`}
                                            testID="wizard-date"
                                            label={t('campaigns.wizard.date')}
                                            value={date}
                                            onChangeText={setDate}
                                            keyboardType="numbers-and-punctuation"
                                            error={
                                                problem === 'schedule'
                                                    ? t(
                                                          'campaigns.wizard.badDate',
                                                      )
                                                    : undefined
                                            }
                                        />
                                        <FormTextField
                                            key={`t-${whenKey}`}
                                            testID="wizard-time"
                                            label={t('campaigns.wizard.time')}
                                            value={time}
                                            onChangeText={setTime}
                                            keyboardType="numbers-and-punctuation"
                                        />
                                    </>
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
                                                          when: formatWhen(
                                                              forecast.data
                                                                  .finish_at,
                                                              intl,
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
                            {readOnly || problem ? (
                                <FormSection>
                                    <RNHostView matchContents>
                                        <View style={{ gap: 8 }}>
                                            {readOnly ? (
                                                <Notice
                                                    tone="warning"
                                                    title={t(
                                                        'campaigns.readOnly',
                                                    )}
                                                />
                                            ) : null}
                                            {problem ? (
                                                <Notice
                                                    testID="wizard-problem"
                                                    tone="info"
                                                    title={t(
                                                        `campaigns.wizard.missing.${problem}` as MessageKey,
                                                    )}
                                                />
                                            ) : null}
                                        </View>
                                    </RNHostView>
                                </FormSection>
                            ) : null}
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
                    onPick={(a) =>
                        update({
                            headerAsset: {
                                id: a.id,
                                kind: mediaKind,
                                name: a.name,
                            },
                        })
                    }
                />
            ) : null}
        </>
    );
}
