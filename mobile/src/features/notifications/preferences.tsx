import { useRouter } from 'expo-router';
import { Check, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useHaptics } from '@/design/haptics';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import type { Translate } from '@/i18n/translate';
import {
    Button,
    Card,
    ErrorState,
    LoadingState,
    PressableScale,
    Screen,
    Section,
    SegmentedControl,
    SwitchRow,
    Text,
    useToast,
} from '@/ui';

import { useNotificationPreferences, useSavePreferences } from './api';
import {
    CHANNELS,
    categoryLabel,
    channelLabel,
    groupEvents,
    isLocked,
    kindLabel,
    toggleChannel,
    validQuietHours,
    type Channel,
    type EventPreference,
    type Preferences,
} from './model';
import { PushPermissionBanner } from './push-banner';
import { TimeStepper } from './time-stepper';

type Digest = Preferences['email_digest'];

function digestLabel(t: Translate, d: Digest) {
    return d === 'immediate'
        ? t('notifications.digestImmediate')
        : d === 'hourly'
          ? t('notifications.digestHourly')
          : t('notifications.digestDaily');
}

/**
 * Where each event reaches the person (the panel's matrix with the phone
 * column), message previews on the lock screen, quiet hours and the
 * e-mail digest. Every change is saved at once and rolled back on failure.
 */
export function NotificationPreferencesScreen() {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const { spacing } = useTheme();
    const { size } = useLayout();
    const prefs = useNotificationPreferences();
    const save = useSavePreferences({
        onFailed: (err) =>
            toast.show(
                `${t('notifications.saveFailed')} ${errorMessage(t, err)}`,
                'error',
            ),
    });
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/notifications');

    if (prefs.isPending)
        return (
            <Screen title={t('notifications.prefsTitle')} onBack={back}>
                <LoadingState />
            </Screen>
        );
    if (!prefs.data)
        return (
            <Screen title={t('notifications.prefsTitle')} onBack={back}>
                <ErrorState
                    body={errorMessage(t, prefs.error)}
                    onRetry={() => void prefs.refetch()}
                />
            </Screen>
        );
    const p = prefs.data;
    const set = (next: Preferences) => save.mutate(next);

    return (
        <Screen
            title={t('notifications.prefsTitle')}
            onBack={back}
            scroll={false}
            testID="notification-preferences"
        >
            <ScrollView
                contentContainerStyle={{
                    paddingBottom: spacing.xxxl,
                    width: '100%',
                    maxWidth: size === 'compact' ? undefined : 720,
                    alignSelf: 'center',
                }}
            >
                <PushPermissionBanner />
                <Text
                    color="textMuted"
                    style={{
                        paddingHorizontal: spacing.xl,
                        paddingTop: spacing.md,
                    }}
                >
                    {t('notifications.prefsIntro')}
                </Text>
                <Section>
                    <SwitchRow
                        testID="prefs-previews"
                        title={t('notifications.previews')}
                        subtitle={t('notifications.previewsHint')}
                        value={p.mobile_previews}
                        onValueChange={(v) => set({ ...p, mobile_previews: v })}
                    />
                </Section>
                <QuietHoursCard
                    key={`${p.quiet_hours.enabled}-${p.quiet_hours.start}-${p.quiet_hours.end}`}
                    value={p.quiet_hours}
                    timezone={p.timezone}
                    saving={save.isPending}
                    onSave={(q) =>
                        save.mutate(
                            { ...p, quiet_hours: q },
                            {
                                onSuccess: () =>
                                    toast.show(
                                        t('notifications.saved'),
                                        'success',
                                    ),
                            },
                        )
                    }
                />
                <Section title={t('notifications.digest')}>
                    <View style={{ padding: spacing.md, gap: spacing.sm }}>
                        <Text variant="caption" color="textMuted">
                            {t('notifications.digestHint')}
                        </Text>
                        <SegmentedControl<Digest>
                            testID="prefs-digest"
                            label={t('notifications.digest')}
                            value={p.email_digest}
                            onChange={(d) => set({ ...p, email_digest: d })}
                            options={(
                                ['immediate', 'hourly', 'daily'] as Digest[]
                            ).map((d) => ({
                                value: d,
                                label: digestLabel(t, d),
                            }))}
                        />
                        {p.email_digest !== p.email_digest_default ? (
                            <Text variant="caption" color="textMuted">
                                {t('notifications.digestDefault', {
                                    value: digestLabel(
                                        t,
                                        p.email_digest_default,
                                    ),
                                })}
                            </Text>
                        ) : null}
                    </View>
                </Section>
                {groupEvents(p.events).map((g) => (
                    <Section
                        key={g.category}
                        title={categoryLabel(t, g.category)}
                    >
                        {g.events.map((e) => (
                            <EventRow
                                key={e.kind}
                                event={e}
                                onToggle={(c) =>
                                    set(toggleChannel(p, e.kind, c))
                                }
                            />
                        ))}
                    </Section>
                ))}
            </ScrollView>
        </Screen>
    );
}

function EventRow({
    event,
    onToggle,
}: {
    event: EventPreference;
    onToggle: (c: Channel) => void;
}) {
    const t = useT();
    const { spacing } = useTheme();
    return (
        <View
            testID={`prefs-event-${event.kind}`}
            style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                gap: spacing.sm,
            }}
        >
            <Text variant="bodyStrong">{kindLabel(t, event.kind)}</Text>
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: spacing.sm,
                }}
            >
                {CHANNELS.map((c) => (
                    <ChannelToggle
                        key={c}
                        testID={`prefs-${event.kind}-${c}`}
                        label={channelLabel(t, c)}
                        on={event[c]}
                        locked={isLocked(event, c)}
                        onPress={() => onToggle(c)}
                    />
                ))}
            </View>
        </View>
    );
}

function ChannelToggle({
    label,
    on,
    locked,
    onPress,
    testID,
}: {
    label: string;
    on: boolean;
    locked: boolean;
    onPress: () => void;
    testID?: string;
}) {
    const t = useT();
    const haptics = useHaptics();
    const { colors, spacing, radius } = useTheme();
    const fg = on ? colors.onPrimarySoft : colors.textMuted;
    return (
        <PressableScale
            testID={testID}
            role="checkbox"
            accessibilityLabel={label}
            accessibilityHint={locked ? t('notifications.locked') : undefined}
            accessibilityState={{ checked: on, disabled: locked }}
            disabled={locked}
            onPress={() => {
                haptics.selection();
                onPress();
            }}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.xs + 2,
                minHeight: 40,
                paddingHorizontal: spacing.md,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: on ? colors.primarySoft : colors.border,
                backgroundColor: on ? colors.primarySoft : colors.surface,
                opacity: locked ? 0.7 : 1,
            }}
        >
            {locked ? (
                <Lock color={fg} size={13} />
            ) : on ? (
                <Check color={fg} size={14} strokeWidth={2.6} />
            ) : null}
            <Text
                variant="label"
                maxFontSizeMultiplier={1.5}
                style={{
                    color: on ? colors.onPrimarySoft : colors.text,
                    textDecorationLine: on ? 'none' : 'line-through',
                }}
            >
                {label}
            </Text>
        </PressableScale>
    );
}

function QuietHoursCard({
    value,
    timezone,
    saving,
    onSave,
}: {
    value: Preferences['quiet_hours'];
    timezone: string;
    saving: boolean;
    onSave: (q: Preferences['quiet_hours']) => void;
}) {
    const t = useT();
    const { spacing } = useTheme();
    const [draft, setDraft] = useState(value);
    const dirty =
        draft.enabled !== value.enabled ||
        draft.start !== value.start ||
        draft.end !== value.end;
    const valid = !draft.enabled || validQuietHours(draft);
    return (
        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.lg }}>
            <Text
                variant="overline"
                color="textMuted"
                style={{
                    paddingHorizontal: spacing.xs,
                    marginBottom: spacing.sm,
                }}
            >
                {t('notifications.quietHours')}
            </Text>
            <Card testID="prefs-quiet" style={{ padding: spacing.xs }}>
                <SwitchRow
                    testID="prefs-quiet-enabled"
                    title={t('notifications.quietHoursOn')}
                    subtitle={t('notifications.quietHoursHint', { timezone })}
                    value={draft.enabled}
                    onValueChange={(enabled) => setDraft({ ...draft, enabled })}
                />
                <View
                    style={{
                        flexDirection: 'row',
                        gap: spacing.md,
                        paddingHorizontal: spacing.md,
                        paddingBottom: spacing.md,
                    }}
                >
                    <TimeStepper
                        testID="prefs-quiet-start"
                        label={t('notifications.quietStart')}
                        value={draft.start}
                        disabled={!draft.enabled}
                        onChange={(start) => setDraft({ ...draft, start })}
                    />
                    <TimeStepper
                        testID="prefs-quiet-end"
                        label={t('notifications.quietEnd')}
                        value={draft.end}
                        disabled={!draft.enabled}
                        onChange={(end) => setDraft({ ...draft, end })}
                    />
                </View>
                {!valid ? (
                    <Text
                        variant="caption"
                        color="danger"
                        role="alert"
                        style={{
                            paddingHorizontal: spacing.lg,
                            paddingBottom: spacing.sm,
                        }}
                    >
                        {t('notifications.quietInvalid')}
                    </Text>
                ) : null}
                {dirty ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            justifyContent: 'flex-end',
                            gap: spacing.sm,
                            padding: spacing.sm,
                        }}
                    >
                        <Button
                            label={t('common.cancel')}
                            variant="ghost"
                            onPress={() => setDraft(value)}
                        />
                        <Button
                            testID="prefs-quiet-save"
                            label={t('common.save')}
                            loading={saving}
                            disabled={!valid}
                            onPress={() => onSave(draft)}
                        />
                    </View>
                ) : null}
            </Card>
        </View>
    );
}
