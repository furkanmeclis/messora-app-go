import { randomUUID } from 'expo-crypto';
import { Check, FileImage, LayoutTemplate } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe, useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { useTemplates } from '@/features/inbox/api';
import { emptyValues, templatePreview } from '@/features/inbox/template-params';
import {
    parseComponents,
    slotsOf,
    templateKey,
} from '@/features/inbox/templates';
import { useDebounced } from '@/features/contacts/parts';
import { LibraryPicker } from '@/features/library/picker';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Banner,
    Button,
    Chip,
    ChipRow,
    ListRow,
    Section,
    SegmentedControl,
    Text,
    TextField,
    useToast,
} from '@/ui';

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

function SelectRow({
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
        <ListRow
            testID={testID}
            title={title}
            subtitle={subtitle}
            selected={selected}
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
 * The campaign wizard: basics (name, sending number), audience (everyone,
 * a tag, a group or a segment), an approved template with its variables and
 * header file from the library, then a review with the preflight and the
 * forecast, and send now, schedule or save a draft.
 */
export function CampaignWizard({ onDone }: { onDone: (c: Campaign) => void }) {
    const { t, intl } = useI18n();
    const { spacing, colors } = useTheme();
    const toast = useToast();
    const can = useCan();
    const me = useMe();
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

    return (
        <ScrollView
            testID="campaign-wizard"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: spacing.xxl }}
        >
            <View style={{ paddingHorizontal: spacing.lg, gap: spacing.xs }}>
                <Text variant="caption" color="textMuted">
                    {t('campaigns.wizard.step', {
                        index: idx + 1,
                        count: STEPS.length,
                    })}
                </Text>
                <Text variant="heading" role="heading">
                    {t(`campaigns.wizard.steps.${step}`)}
                </Text>
            </View>

            {step === 'basics' ? (
                <>
                    <View style={{ padding: spacing.lg }}>
                        <TextField
                            testID="wizard-name"
                            label={t('campaigns.wizard.name')}
                            placeholder={t('campaigns.wizard.namePlaceholder')}
                            value={s.name}
                            maxLength={120}
                            onChangeText={(name) => update({ name })}
                        />
                    </View>
                    <Section title={t('campaigns.wizard.number')}>
                        {numbers.isPending ? (
                            <ActivityIndicator style={{ margin: spacing.md }} />
                        ) : numbers.data?.length ? (
                            numbers.data.map((n) => (
                                <SelectRow
                                    key={n.id}
                                    testID={`wizard-number-${n.id}`}
                                    title={n.verified_name || n.account_name}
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
                            <View style={{ padding: spacing.md }}>
                                <Text color="textMuted">
                                    {t('campaigns.wizard.noNumbers')}
                                </Text>
                            </View>
                        )}
                    </Section>
                </>
            ) : null}

            {step === 'audience' ? (
                <>
                    <View style={{ padding: spacing.lg }}>
                        <SegmentedControl<AudienceKind>
                            testID="wizard-audience"
                            label={t('campaigns.wizard.audienceKind')}
                            value={s.audienceKind}
                            onChange={(audienceKind) =>
                                update({ audienceKind, audienceId: undefined })
                            }
                            options={[
                                {
                                    value: 'tag',
                                    label: t('campaigns.wizard.pickTag'),
                                },
                                {
                                    value: 'group',
                                    label: t('campaigns.wizard.pickGroup'),
                                },
                                {
                                    value: 'segment',
                                    label: t('campaigns.wizard.pickSegment'),
                                },
                                {
                                    value: 'all',
                                    label: t('campaigns.audienceAll'),
                                },
                            ]}
                        />
                    </View>
                    {s.audienceKind !== 'all' ? (
                        <Section>
                            {loadingOptions ? (
                                <ActivityIndicator
                                    style={{ margin: spacing.md }}
                                />
                            ) : audienceOptions.length === 0 ? (
                                <View style={{ padding: spacing.md }}>
                                    <Text color="textMuted">
                                        {t('campaigns.wizard.noOptions')}
                                    </Text>
                                </View>
                            ) : (
                                audienceOptions.map((o) => (
                                    <SelectRow
                                        key={o.id}
                                        testID={`wizard-audience-${o.id}`}
                                        title={o.name}
                                        subtitle={
                                            typeof o.members === 'number'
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
                        </Section>
                    ) : null}
                </>
            ) : null}

            {step === 'template' ? (
                <>
                    <Section title={t('campaigns.wizard.template')}>
                        {templates.isPending ? (
                            <ActivityIndicator style={{ margin: spacing.md }} />
                        ) : templates.data?.length ? (
                            templates.data.map((tpl) => (
                                <SelectRow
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
                            <View style={{ padding: spacing.md }}>
                                <Text color="textMuted">
                                    {t('campaigns.wizard.noTemplates')}
                                </Text>
                            </View>
                        )}
                    </Section>
                    {s.template && mediaKind ? (
                        <Section title={t('campaigns.wizard.mediaHeader')}>
                            <ListRow
                                testID="wizard-media"
                                title={
                                    s.headerAsset?.name ??
                                    t('campaigns.wizard.pickMedia')
                                }
                                subtitle={t('campaigns.wizard.mediaHeaderHint')}
                                leading={
                                    <FileImage
                                        size={20}
                                        color={colors.primary}
                                    />
                                }
                                chevron
                                onPress={() => setPicker(true)}
                            />
                        </Section>
                    ) : null}
                    {s.template && slots ? (
                        slots.header.length ||
                        slots.body.length ||
                        slots.urlButtons.length ? (
                            <View
                                style={{
                                    padding: spacing.lg,
                                    gap: spacing.md,
                                }}
                            >
                                <Text variant="overline" color="textMuted">
                                    {t('campaigns.wizard.values')}
                                </Text>
                                <Text variant="caption" color="textMuted">
                                    {t('campaigns.wizard.valuesHint')}
                                </Text>
                                {slots.header.map((k) => (
                                    <TextField
                                        key={`h-${k}`}
                                        testID={`wizard-header-${k}`}
                                        label={t('campaigns.wizard.header', {
                                            name: `{{${k}}}`,
                                        })}
                                        value={s.values.header[k] ?? ''}
                                        onChangeText={(v) =>
                                            update({
                                                values: {
                                                    ...s.values,
                                                    header: {
                                                        ...s.values.header,
                                                        [k]: v,
                                                    },
                                                },
                                            })
                                        }
                                    />
                                ))}
                                {slots.body.map((k) => (
                                    <TextField
                                        key={`b-${k}`}
                                        testID={`wizard-body-${k}`}
                                        label={t('campaigns.wizard.body', {
                                            name: `{{${k}}}`,
                                        })}
                                        value={s.values.body[k] ?? ''}
                                        onChangeText={(v) =>
                                            update({
                                                values: {
                                                    ...s.values,
                                                    body: {
                                                        ...s.values.body,
                                                        [k]: v,
                                                    },
                                                },
                                            })
                                        }
                                    />
                                ))}
                                {slots.urlButtons.map((i) => (
                                    <TextField
                                        key={`u-${i}`}
                                        label={t('campaigns.wizard.button', {
                                            text:
                                                parsed?.buttons[i]?.text ?? '',
                                        })}
                                        value={s.values.buttons[i] ?? ''}
                                        autoCapitalize="none"
                                        onChangeText={(v) =>
                                            update({
                                                values: {
                                                    ...s.values,
                                                    buttons: {
                                                        ...s.values.buttons,
                                                        [i]: v,
                                                    },
                                                },
                                            })
                                        }
                                    />
                                ))}
                            </View>
                        ) : null
                    ) : null}
                    {s.template ? (
                        <Section title={t('campaigns.wizard.preview')}>
                            <View
                                style={{
                                    padding: spacing.md,
                                    flexDirection: 'row',
                                    gap: spacing.sm,
                                }}
                            >
                                <LayoutTemplate
                                    size={18}
                                    color={colors.textMuted}
                                />
                                <Text style={{ flex: 1 }}>
                                    {templatePreview(s.template, s.values)}
                                </Text>
                            </View>
                        </Section>
                    ) : null}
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
            ) : null}

            {step === 'schedule' ? (
                <>
                    <View style={{ padding: spacing.lg, gap: spacing.md }}>
                        <SegmentedControl<'now' | 'later'>
                            testID="wizard-when"
                            label={t('campaigns.wizard.when')}
                            value={later ? 'later' : 'now'}
                            onChange={(v) => {
                                setLater(v === 'later');
                                if (v === 'later' && !date) {
                                    const p = presets()[0]!.at;
                                    setDate(formatLocalDate(p));
                                    setTime(formatLocalTime(p));
                                }
                            }}
                            options={[
                                {
                                    value: 'now',
                                    label: t('campaigns.wizard.now'),
                                },
                                {
                                    value: 'later',
                                    label: t('campaigns.wizard.later'),
                                },
                            ]}
                        />
                        {later ? (
                            <>
                                <ChipRow>
                                    {presets().map((p) => (
                                        <Chip
                                            key={p.key}
                                            label={t(
                                                p.key === 'hour'
                                                    ? 'campaigns.wizard.inAnHour'
                                                    : 'campaigns.wizard.tomorrowMorning',
                                            )}
                                            onPress={() => {
                                                setDate(formatLocalDate(p.at));
                                                setTime(formatLocalTime(p.at));
                                            }}
                                        />
                                    ))}
                                </ChipRow>
                                <TextField
                                    label={t('campaigns.wizard.date')}
                                    value={date}
                                    onChangeText={setDate}
                                    keyboardType="numbers-and-punctuation"
                                    error={
                                        problem === 'schedule'
                                            ? t('campaigns.wizard.badDate')
                                            : undefined
                                    }
                                />
                                <TextField
                                    label={t('campaigns.wizard.time')}
                                    value={time}
                                    onChangeText={setTime}
                                    keyboardType="numbers-and-punctuation"
                                />
                            </>
                        ) : null}
                    </View>
                    <Section title={t('campaigns.wizard.preflight')}>
                        {preflight.isFetching && !preflight.data ? (
                            <View style={{ padding: spacing.md }}>
                                <Text color="textMuted">
                                    {t('campaigns.wizard.checking')}
                                </Text>
                            </View>
                        ) : preflight.isError ? (
                            <View style={{ padding: spacing.md }}>
                                <Text color="danger">
                                    {errorMessage(t, preflight.error)}
                                </Text>
                            </View>
                        ) : preflight.data ? (
                            <>
                                <ListRow
                                    testID="preflight-eligible"
                                    title={count(preflight.data.eligible, intl)}
                                    subtitle={t('campaigns.wizard.eligible')}
                                />
                                {preflight.data.warned ? (
                                    <ListRow
                                        title={count(
                                            preflight.data.warned,
                                            intl,
                                        )}
                                        subtitle={t('campaigns.wizard.warned')}
                                    />
                                ) : null}
                                {preflight.data.blocked ? (
                                    <ListRow
                                        title={count(
                                            preflight.data.blocked,
                                            intl,
                                        )}
                                        subtitle={[
                                            t('campaigns.wizard.blocked'),
                                            ...preflight.data.blocked_reasons.map(
                                                (r) =>
                                                    `${t(`campaigns.wizard.reason.${r.reason}`)} ${count(r.count, intl)}`,
                                            ),
                                        ].join(' · ')}
                                    />
                                ) : null}
                            </>
                        ) : null}
                        {forecast.data?.duration_seconds ? (
                            <ListRow
                                title={
                                    formatEta(forecast.data.duration_seconds, {
                                        h: t('campaigns.units.h'),
                                        min: t('campaigns.units.min'),
                                        s: t('campaigns.units.s'),
                                    }) ?? '–'
                                }
                                subtitle={
                                    forecast.data.finish_at
                                        ? `${t('campaigns.wizard.estimate')} · ${t(
                                              'campaigns.wizard.finishAt',
                                              {
                                                  when: formatWhen(
                                                      forecast.data.finish_at,
                                                      intl,
                                                  ),
                                              },
                                          )}`
                                        : t('campaigns.wizard.estimate')
                                }
                            />
                        ) : null}
                    </Section>
                    <Section title={t('campaigns.details')}>
                        <ListRow
                            title={s.name || '–'}
                            subtitle={t('campaigns.wizard.name')}
                        />
                        <ListRow
                            title={
                                number
                                    ? `${number.verified_name || number.account_name} · ${number.display_phone_number}`
                                    : '–'
                            }
                            subtitle={t('campaigns.number')}
                        />
                        <ListRow
                            title={
                                s.template
                                    ? `${s.template.name} (${s.template.language})`
                                    : '–'
                            }
                            subtitle={t('campaigns.template')}
                        />
                    </Section>
                    {readOnly ? (
                        <View style={{ padding: spacing.lg }}>
                            <Banner
                                tone="warning"
                                title={t('campaigns.readOnly')}
                            />
                        </View>
                    ) : null}
                    {problem ? (
                        <View
                            style={{
                                paddingHorizontal: spacing.lg,
                                paddingTop: spacing.md,
                            }}
                        >
                            <Banner
                                tone="info"
                                title={t(
                                    `campaigns.wizard.missing.${problem}` as MessageKey,
                                )}
                            />
                        </View>
                    ) : null}
                    <View style={{ padding: spacing.lg, gap: spacing.sm }}>
                        {can('campaigns.start') && !readOnly ? (
                            <Button
                                testID="wizard-submit"
                                block
                                size="lg"
                                label={
                                    later
                                        ? t('campaigns.wizard.schedule')
                                        : t('campaigns.wizard.startNow')
                                }
                                loading={
                                    create.isPending &&
                                    create.variables?.start === true
                                }
                                disabled={create.isPending}
                                onPress={() => submit(true)}
                            />
                        ) : null}
                        <Button
                            testID="wizard-draft"
                            block
                            variant="secondary"
                            label={t('campaigns.wizard.saveDraft')}
                            loading={
                                create.isPending &&
                                create.variables?.start === false
                            }
                            disabled={create.isPending}
                            onPress={() => submit(false)}
                        />
                    </View>
                </>
            ) : null}

            <View
                style={{
                    flexDirection: 'row',
                    gap: spacing.sm,
                    paddingHorizontal: spacing.lg,
                    paddingTop: spacing.lg,
                }}
            >
                {idx > 0 ? (
                    <Button
                        testID="wizard-back"
                        variant="ghost"
                        label={t('campaigns.wizard.back')}
                        onPress={() => setStep(STEPS[idx - 1]!)}
                    />
                ) : null}
                <View style={{ flex: 1 }} />
                {idx < STEPS.length - 1 ? (
                    <Button
                        testID="wizard-next"
                        label={t('campaigns.wizard.next')}
                        onPress={() => setStep(STEPS[idx + 1]!)}
                    />
                ) : null}
            </View>
        </ScrollView>
    );
}
