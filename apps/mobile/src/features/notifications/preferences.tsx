import { Stack } from 'expo-router';
import {
    Bell,
    Lock,
    Mail,
    MonitorSmartphone,
    Smartphone,
    type LucideIcon,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { useTakesQuestions } from '@/features/colleague-questions/api';
import { useI18n, useT } from '@/i18n/i18n';
import type { Translate } from '@/i18n/translate';
import { zoneCity } from '@/features/settings/time-zones';
import {
    Form,
    FormItem,
    FormPicker,
    FormSection,
    FormSwitch,
    NativeSheet,
    SheetIcon,
    SheetRow,
    SheetSection,
    StateView,
    useToast,
} from '@/ui/kit';
import { WidgetPrivacySection } from '@/widgets/privacy-setting';

import { useNotificationPreferences, useSavePreferences } from './api';
import { notificationLook } from './center';
import {
    CHANNELS,
    categoryLabel,
    channelLabel,
    groupEvents,
    isLocked,
    kindLabel,
    stepTime,
    toggleChannel,
    validQuietHours,
    type Preferences,
} from './model';
import { PushPermissionSection } from './push-banner';

const CHANNEL_ICON: Record<(typeof CHANNELS)[number], LucideIcon> = {
    in_app: Bell,
    mobile_push: Smartphone,
    push: MonitorSmartphone,
    email: Mail,
};

type Digest = Preferences['email_digest'];

function digestLabel(t: Translate, d: Digest) {
    return d === 'immediate'
        ? t('notifications.digestImmediate')
        : d === 'hourly'
          ? t('notifications.digestHourly')
          : t('notifications.digestDaily');
}

/** Every time of day in 15-minute steps, plus `extra` if it is off-step. */
function timeOptions(extra: string[]) {
    const out: string[] = [];
    let v = '00:00';
    do {
        out.push(v);
        v = stepTime(v, 15);
    } while (v !== '00:00' && out.length < 96);
    for (const e of extra) if (!out.includes(e)) out.push(e);
    return out.sort().map((x) => ({ value: x, label: x }));
}

/** The icon its notifications have; grey when the event reaches nobody. */
function EventIcon({
    kind,
    category,
    on,
}: {
    kind: string;
    category: string;
    on: boolean;
}) {
    const { icon, tone } = notificationLook(kind, category);
    return <SheetIcon icon={icon} tone={on ? tone : 'neutral'} />;
}

/**
 * Where each event reaches the person (the panel's matrix with the phone
 * column), message previews on the lock screen, quiet hours and the
 * e-mail digest, as a native settings form. Every change is saved at once
 * and rolled back on failure; quiet hours are saved together.
 */
export function NotificationPreferencesScreen() {
    const t = useT();
    const toast = useToast();
    const prefs = useNotificationPreferences();
    const [problem, setProblem] = useState<string | null>(null);
    const save = useSavePreferences({
        onFailed: (err) => {
            const text = `${t('notifications.saveFailed')} ${errorMessage(t, err)}`;
            setProblem(text);
            toast.show(text, 'error');
        },
    });
    const title = (
        <Stack.Screen options={{ title: t('notifications.prefsTitle') }} />
    );

    if (prefs.isPending)
        return (
            <>
                {title}
                <StateView kind="loading" />
            </>
        );
    if (!prefs.data)
        return (
            <>
                {title}
                <StateView
                    kind="error"
                    body={errorMessage(t, prefs.error)}
                    onRetry={() => void prefs.refetch()}
                />
            </>
        );
    return (
        <>
            {title}
            <Loaded
                p={prefs.data}
                saving={save.isPending}
                problem={problem}
                save={(next, done) => {
                    setProblem(null);
                    save.mutate(next, {
                        onSuccess: done
                            ? () =>
                                  toast.show(
                                      t('notifications.saved'),
                                      'success',
                                  )
                            : undefined,
                    });
                }}
            />
        </>
    );
}

function Loaded({
    p,
    saving,
    problem,
    save,
}: {
    p: Preferences;
    saving: boolean;
    /** Why the last change was not saved (shown in the open sheet). */
    problem: string | null;
    save: (next: Preferences, toast?: boolean) => void;
}) {
    const { t, locale } = useI18n();
    const haptics = useHaptics();
    const { colors } = useTheme();
    const [event, setEvent] = useState<string | null>(null);
    // Quiet hours are edited as a draft and saved together.
    const [quiet, setQuiet] = useState(p.quiet_hours);
    const [base, setBase] = useState(p.quiet_hours);
    if (
        base.enabled !== p.quiet_hours.enabled ||
        base.start !== p.quiet_hours.start ||
        base.end !== p.quiet_hours.end
    ) {
        setBase(p.quiet_hours);
        setQuiet(p.quiet_hours);
    }
    const dirty =
        quiet.enabled !== p.quiet_hours.enabled ||
        quiet.start !== p.quiet_hours.start ||
        quiet.end !== p.quiet_hours.end;
    const valid = !quiet.enabled || validQuietHours(quiet);
    const times = useMemo(
        () => timeOptions([quiet.start, quiet.end]),
        [quiet.start, quiet.end],
    );
    const groups = groupEvents(p.events);
    const open = p.events.find((e) => e.kind === event);
    const onChannels = (e: (typeof p.events)[number]) =>
        CHANNELS.filter((c) => e[c])
            .map((c) => channelLabel(t, c))
            .join(', ') || t('notifications.off');

    return (
        <View testID="notification-preferences" style={{ flex: 1 }}>
            <Form>
                <PushPermissionSection />
                <FormSection footer={t('notifications.previewsHint')}>
                    <FormSwitch
                        testID="prefs-previews"
                        label={t('notifications.previews')}
                        value={p.mobile_previews}
                        onValueChange={(v) =>
                            save({ ...p, mobile_previews: v })
                        }
                    />
                </FormSection>
                <WidgetPrivacySection previews={p.mobile_previews} />
                <FormSection
                    title={t('notifications.quietHours')}
                    footer={
                        !valid
                            ? t('notifications.quietInvalid')
                            : t('notifications.quietHoursHint', {
                                  timezone: zoneCity(p.timezone, locale),
                              })
                    }
                >
                    <FormSwitch
                        testID="prefs-quiet-enabled"
                        label={t('notifications.quietHoursOn')}
                        value={quiet.enabled}
                        onValueChange={(enabled) =>
                            setQuiet({ ...quiet, enabled })
                        }
                    />
                    {quiet.enabled ? (
                        <>
                            <FormItem
                                title={t('notifications.quietStart')}
                                trailing={
                                    <FormPicker
                                        testID="prefs-quiet-start"
                                        label={t('notifications.quietStart')}
                                        value={quiet.start}
                                        options={times}
                                        onChange={(start) =>
                                            setQuiet({ ...quiet, start })
                                        }
                                    />
                                }
                            />
                            <FormItem
                                title={t('notifications.quietEnd')}
                                trailing={
                                    <FormPicker
                                        testID="prefs-quiet-end"
                                        label={t('notifications.quietEnd')}
                                        value={quiet.end}
                                        options={times}
                                        onChange={(end) =>
                                            setQuiet({ ...quiet, end })
                                        }
                                    />
                                }
                            />
                        </>
                    ) : null}
                    {dirty ? (
                        <>
                            <FormItem
                                testID="prefs-quiet-save"
                                title={t('common.save')}
                                tone={valid && !saving ? 'accent' : 'default'}
                                onPress={
                                    valid && !saving
                                        ? () =>
                                              save(
                                                  { ...p, quiet_hours: quiet },
                                                  true,
                                              )
                                        : undefined
                                }
                            />
                            <FormItem
                                testID="prefs-quiet-cancel"
                                title={t('common.cancel')}
                                onPress={() => setQuiet(p.quiet_hours)}
                            />
                        </>
                    ) : null}
                </FormSection>
                <ColleagueQuestionsSection />
                <FormSection
                    title={t('notifications.digest')}
                    footer={
                        p.email_digest !== p.email_digest_default
                            ? `${t('notifications.digestHint')} ${t(
                                  'notifications.digestDefault',
                                  {
                                      value: digestLabel(
                                          t,
                                          p.email_digest_default,
                                      ),
                                  },
                              )}`
                            : t('notifications.digestHint')
                    }
                >
                    <FormPicker<Digest>
                        testID="prefs-digest"
                        label={t('notifications.digest')}
                        value={p.email_digest}
                        onChange={(d) => save({ ...p, email_digest: d })}
                        options={(
                            ['immediate', 'hourly', 'daily'] as Digest[]
                        ).map((d) => ({ value: d, label: digestLabel(t, d) }))}
                    />
                </FormSection>
                {groups.map((g, i) => (
                    <FormSection
                        key={g.category}
                        title={categoryLabel(t, g.category)}
                        footer={
                            i === 0 ? t('notifications.prefsIntro') : undefined
                        }
                    >
                        {g.events.map((e) => (
                            <FormItem
                                key={e.kind}
                                testID={`prefs-event-${e.kind}`}
                                strong
                                title={kindLabel(t, e.kind)}
                                subtitle={onChannels(e)}
                                leading={
                                    <EventIcon
                                        kind={e.kind}
                                        category={e.category}
                                        on={CHANNELS.some((c) => e[c])}
                                    />
                                }
                                chevron
                                onPress={() => setEvent(e.kind)}
                            />
                        ))}
                    </FormSection>
                ))}
            </Form>
            <NativeSheet
                visible={Boolean(open)}
                onClose={() => setEvent(null)}
                title={open ? kindLabel(t, open.kind) : undefined}
                subtitle={t('notifications.channelsTitle')}
                icon={
                    open
                        ? notificationLook(open.kind, open.category).icon
                        : undefined
                }
                testID="prefs-event-sheet"
                error={problem}
            >
                <SheetSection>
                    {open
                        ? CHANNELS.map((c) => {
                              const locked = isLocked(open, c);
                              return (
                                  <SheetRow
                                      key={c}
                                      testID={`prefs-${open.kind}-${c}`}
                                      icon={CHANNEL_ICON[c]}
                                      title={channelLabel(t, c)}
                                      subtitle={
                                          locked
                                              ? t('notifications.locked')
                                              : undefined
                                      }
                                      choice="checkbox"
                                      checked={open[c]}
                                      disabled={locked}
                                      trailing={
                                          locked ? (
                                              <Lock
                                                  color={colors.textMuted}
                                                  size={16}
                                              />
                                          ) : undefined
                                      }
                                      onPress={() => {
                                          haptics.selection();
                                          save(toggleChannel(p, open.kind, c));
                                      }}
                                  />
                              );
                          })
                        : null}
                </SheetSection>
            </NativeSheet>
        </View>
    );
}

/** Whether colleagues may ask through Ora; not there on an older server. */
function ColleagueQuestionsSection() {
    const t = useT();
    const toast = useToast();
    const { setting, change } = useTakesQuestions();
    if (!setting.data) return null;
    return (
        <FormSection
            title={t('colleagueQuestions.setting.title')}
            footer={t('colleagueQuestions.setting.hint')}
        >
            <FormSwitch
                testID="prefs-colleague-questions"
                label={t('colleagueQuestions.setting.label')}
                value={setting.data.takes_questions}
                onValueChange={(on) =>
                    change.mutate(on, {
                        onError: (err) =>
                            toast.show(errorMessage(t, err), 'error'),
                    })
                }
            />
        </FormSection>
    );
}
