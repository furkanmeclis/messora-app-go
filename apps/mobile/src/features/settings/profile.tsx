import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, Smartphone } from 'lucide-react-native';
import { useState } from 'react';

import { unwrap, type Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { qk } from '@/api/keys';
import { useApi, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { isLocale, localeNames, locales, type Locale } from '@/i18n/config';
import { useI18n, useT } from '@/i18n/i18n';
import { deviceTimeZone, formatIn, offsetLabel, safeTimeZone } from '@/ui/date';
import {
    Form,
    FormItem,
    FormNotice,
    FormSection,
    FormTextField,
    HeaderTextButton,
    StateView,
    useFormErrors,
    useToast,
} from '@/ui/kit';

import { InfoRow, SettingsPage, useBack } from './common';
import { Flag, LanguageSheet } from './language-sheet';
import { TimeZoneSheet } from './time-zone-sheet';
import { zoneCity } from './time-zones';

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
    const { t, intl, locale: uiLocale } = useI18n();
    const toast = useToast();
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const { colors } = useTheme();
    const [name, setName] = useState(user.name);
    const [locale, setLocale] = useState<Locale>(
        isLocale(user.locale) ? user.locale : 'en',
    );
    const [timezone, setTimezone] = useState(user.timezone);
    const [picking, setPicking] = useState<'language' | 'zone' | null>(null);
    const [now] = useState(() => new Date());
    const device = deviceTimeZone();
    const zone = safeTimeZone(timezone);
    const changes = profileChanges(user, { name, locale, timezone });
    const errors = useFormErrors<'name'>();
    const save = useMutation({
        mutationFn: async () =>
            (await unwrap(api.PATCH('/me', { body: changes }))).data,
        onSuccess: (data) => {
            queryClient.setQueryData(qk.me(ws.id), data);
            toast.show(t('settings.profileSaved'), 'success');
            onDone();
        },
        onError: (err) => errors.fromApi(err, ['name']),
    });
    const submit = () => {
        const ok = errors.check({
            name: !name.trim() && t('settings.nameInvalid'),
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
                <FormSection
                    title={t('settings.accountLanguage')}
                    footer={t('settings.accountLanguageHint')}
                >
                    <FormItem
                        testID="profile-locale"
                        title={localeNames[locale]}
                        leading={<Flag code={locale} />}
                        chevron
                        onPress={() => setPicking('language')}
                    />
                </FormSection>
                <FormSection
                    title={t('settings.timezone')}
                    footer={t('settings.timezoneHint')}
                >
                    <FormItem
                        testID="profile-timezone"
                        title={zoneCity(timezone, uiLocale)}
                        subtitle={`${offsetLabel(now, zone)} · ${formatIn(now, zone, intl, { hour: '2-digit', minute: '2-digit' })}`}
                        leading={<Clock color={colors.primary} size={20} />}
                        chevron
                        onPress={() => setPicking('zone')}
                    />
                    {device !== timezone ? (
                        <FormItem
                            testID="profile-timezone-device"
                            title={t('settings.timezoneDevice', {
                                timezone: zoneCity(device, uiLocale),
                            })}
                            tone="accent"
                            leading={
                                <Smartphone color={colors.primary} size={20} />
                            }
                            onPress={() => setTimezone(device)}
                        />
                    ) : null}
                </FormSection>
                <FormSection footer={t('settings.emailHint')}>
                    <InfoRow label={t('settings.email')} value={user.email} />
                    <InfoRow
                        label={t('settings.role')}
                        value={t(`team.roles.${user.role.key}`)}
                    />
                </FormSection>
            </Form>
            <LanguageSheet<Locale>
                visible={picking === 'language'}
                title={t('settings.accountLanguage')}
                value={locale}
                options={locales}
                onClose={() => setPicking(null)}
                onPick={setLocale}
            />
            <TimeZoneSheet
                visible={picking === 'zone'}
                value={timezone}
                onClose={() => setPicking(null)}
                onPick={setTimezone}
            />
        </SettingsPage>
    );
}
