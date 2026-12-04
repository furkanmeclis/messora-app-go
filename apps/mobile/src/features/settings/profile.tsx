import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getCalendars } from 'expo-localization';
import { Clock } from 'lucide-react-native';
import { useState } from 'react';

import { unwrap, type Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { qk } from '@/api/keys';
import { useApi, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { isLocale, localeNames, locales, type Locale } from '@/i18n/config';
import { useT } from '@/i18n/i18n';
import { safeTimeZone } from '@/ui/date';
import {
    Form,
    FormItem,
    FormNotice,
    FormPicker,
    FormSection,
    FormTextField,
    HeaderTextButton,
    StateView,
    useFormErrors,
    useToast,
} from '@/ui/kit';

import { InfoRow, SettingsPage, useBack } from './common';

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
    if (!me.data)
        return (
            <SettingsPage title={t('settings.profile')}>
                {me.isPending ? (
                    <StateView kind="loading" />
                ) : (
                    <StateView
                        kind="error"
                        body={errorMessage(t, me.error)}
                        onRetry={() => void me.refetch()}
                    />
                )}
            </SettingsPage>
        );
    return <ProfileForm user={me.data.user} onDone={back} />;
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
    const { colors } = useTheme();
    const [name, setName] = useState(user.name);
    const [locale, setLocale] = useState<Locale>(
        isLocale(user.locale) ? user.locale : 'en',
    );
    const [timezone, setTimezone] = useState(user.timezone);
    // The time zone field keeps its own text; a new key resets it.
    const [tzKey, setTzKey] = useState(0);
    const device = deviceTimezone();
    const changes = profileChanges(user, { name, locale, timezone });
    const errors = useFormErrors<'name' | 'timezone'>();
    const save = useMutation({
        mutationFn: async () =>
            (await unwrap(api.PATCH('/me', { body: changes }))).data,
        onSuccess: (data) => {
            queryClient.setQueryData(qk.me(ws.id), data);
            toast.show(t('settings.profileSaved'), 'success');
            onDone();
        },
        onError: (err) => errors.fromApi(err, ['name', 'timezone']),
    });
    const submit = () => {
        const ok = errors.check({
            name: !name.trim() && t('settings.nameInvalid'),
            timezone:
                timezone.trim() !== safeTimeZone(timezone.trim()) &&
                t('settings.timezoneInvalid'),
        });
        if (ok) save.mutate();
    };

    return (
        <SettingsPage
            title={t('settings.profile')}
            testID="settings-profile-screen"
            headerRight={() => (
                <HeaderTextButton
                    testID="profile-save"
                    label={t('common.save')}
                    prominent
                    disabled={Object.keys(changes).length === 0}
                    loading={save.isPending}
                    onPress={submit}
                />
            )}
        >
            <Form>
                {save.isError ? (
                    <FormNotice
                        testID="profile-error"
                        tone="danger"
                        title={errorMessage(t, save.error)}
                    />
                ) : null}
                <FormSection>
                    <FormTextField
                        testID="profile-name"
                        label={t('settings.name')}
                        value={name}
                        onChangeText={setName}
                        autoComplete="name"
                        maxLength={100}
                        {...errors.field('name')}
                    />
                </FormSection>
                <FormSection title={t('settings.accountLanguage')}>
                    <FormPicker<Locale>
                        testID="profile-locale"
                        label={t('settings.accountLanguage')}
                        value={locale}
                        onChange={setLocale}
                        options={locales.map((l) => ({
                            value: l,
                            label: localeNames[l],
                        }))}
                    />
                </FormSection>
                <FormSection>
                    <FormTextField
                        key={tzKey}
                        testID="profile-timezone"
                        label={t('settings.timezone')}
                        hint={t('settings.timezoneHint')}
                        value={timezone}
                        onChangeText={setTimezone}
                        autoCapitalize="none"
                        autoCorrect={false}
                        {...errors.field('timezone')}
                    />
                    {device && device !== timezone ? (
                        <FormItem
                            testID="profile-timezone-device"
                            title={t('settings.timezoneDevice', {
                                timezone: device,
                            })}
                            tone="accent"
                            leading={<Clock color={colors.primary} size={18} />}
                            onPress={() => {
                                errors.clear('timezone');
                                setTimezone(device);
                                setTzKey((k) => k + 1);
                            }}
                        />
                    ) : null}
                </FormSection>
                <FormSection footer={t('settings.emailHint')}>
                    <InfoRow label={t('settings.email')} value={user.email} />
                    <InfoRow
                        label={t('settings.role')}
                        value={user.role.name}
                    />
                </FormSection>
            </Form>
        </SettingsPage>
    );
}
