import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getCalendars } from 'expo-localization';
import { Clock } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { unwrap, type Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { qk } from '@/api/keys';
import { useApi, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { localeNames, locales, type Locale } from '@/i18n/config';
import { useT } from '@/i18n/i18n';
import {
    Button,
    Chip,
    ErrorState,
    LoadingState,
    Screen,
    Section,
    SegmentedControl,
    Text,
    TextField,
    useToast,
} from '@/ui';

import { InfoRow, useBack, useContentStyle } from './common';

/** The device's IANA time zone ("Europe/Istanbul"), if known. */
export function deviceTimezone(): string | null {
    try {
        return (
            getCalendars()[0]?.timeZone ??
            Intl.DateTimeFormat().resolvedOptions().timeZone ??
            null
        );
    } catch {
        return null;
    }
}

/** What changed between the stored profile and the form. */
export function profileChanges(
    user: Pick<Schemas['User'], 'name' | 'locale' | 'timezone'>,
    form: { name: string; locale: string; timezone: string },
): Schemas['UpdateMeRequest'] {
    const out: Schemas['UpdateMeRequest'] = {};
    if (form.name.trim() !== user.name) out.name = form.name.trim();
    if (form.locale !== user.locale) out.locale = form.locale;
    if (form.timezone.trim() !== user.timezone)
        out.timezone = form.timezone.trim();
    return out;
}

/** Name, account language (e-mails and notifications) and time zone. */
export function ProfileScreen() {
    const t = useT();
    const back = useBack();
    const me = useMe();
    const content = useContentStyle();
    if (me.isPending)
        return (
            <Screen title={t('settings.profile')} onBack={back}>
                <LoadingState />
            </Screen>
        );
    if (!me.data)
        return (
            <Screen title={t('settings.profile')} onBack={back}>
                <ErrorState
                    body={errorMessage(t, me.error)}
                    onRetry={() => void me.refetch()}
                />
            </Screen>
        );
    return (
        <Screen
            title={t('settings.profile')}
            onBack={back}
            testID="settings-profile-screen"
            contentContainerStyle={content}
        >
            <ProfileForm user={me.data.user} onDone={back} />
        </Screen>
    );
}

function ProfileForm({
    user,
    onDone,
}: {
    user: Schemas['User'];
    onDone: () => void;
}) {
    const t = useT();
    const toast = useToast();
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const { spacing } = useTheme();
    const [name, setName] = useState(user.name);
    const [locale, setLocale] = useState<Locale>(
        user.locale === 'tr' ? 'tr' : 'en',
    );
    const [timezone, setTimezone] = useState(user.timezone);
    const device = deviceTimezone();
    const changes = profileChanges(user, { name, locale, timezone });
    const save = useMutation({
        mutationFn: async () =>
            (await unwrap(api.PATCH('/me', { body: changes }))).data,
        onSuccess: (data) => {
            queryClient.setQueryData(qk.me(ws.id), data);
            toast.show(t('settings.profileSaved'), 'success');
            onDone();
        },
        onError: (err) => toast.show(errorMessage(t, err), 'error'),
    });
    const nameError = name.trim() ? null : t('settings.nameInvalid');

    return (
        <>
            <View style={{ padding: spacing.lg, gap: spacing.lg }}>
                <TextField
                    testID="profile-name"
                    label={t('settings.name')}
                    value={name}
                    onChangeText={setName}
                    autoComplete="name"
                    textContentType="name"
                    error={nameError}
                    maxLength={100}
                />
                <View style={{ gap: spacing.xs }}>
                    <Text variant="label">{t('settings.accountLanguage')}</Text>
                    <SegmentedControl<Locale>
                        testID="profile-locale"
                        label={t('settings.accountLanguage')}
                        value={locale}
                        onChange={setLocale}
                        options={locales.map((l) => ({
                            value: l,
                            label: localeNames[l],
                        }))}
                    />
                </View>
                <View style={{ gap: spacing.sm }}>
                    <TextField
                        testID="profile-timezone"
                        label={t('settings.timezone')}
                        hint={t('settings.timezoneHint')}
                        value={timezone}
                        onChangeText={setTimezone}
                        autoCapitalize="none"
                        autoCorrect={false}
                    />
                    {device && device !== timezone ? (
                        <View style={{ flexDirection: 'row' }}>
                            <Chip
                                icon={Clock}
                                label={t('settings.timezoneDevice', {
                                    timezone: device,
                                })}
                                onPress={() => setTimezone(device)}
                            />
                        </View>
                    ) : null}
                </View>
                <Button
                    testID="profile-save"
                    label={t('common.save')}
                    block
                    size="lg"
                    loading={save.isPending}
                    disabled={
                        Boolean(nameError) || Object.keys(changes).length === 0
                    }
                    onPress={() => save.mutate()}
                />
            </View>
            <Section>
                <InfoRow label={t('settings.email')} value={user.email} />
                <InfoRow label={t('settings.role')} value={user.role.name} />
            </Section>
            <Text
                variant="caption"
                color="textMuted"
                style={{
                    paddingHorizontal: spacing.xl,
                    paddingTop: spacing.sm,
                }}
            >
                {t('settings.emailHint')}
            </Text>
        </>
    );
}
