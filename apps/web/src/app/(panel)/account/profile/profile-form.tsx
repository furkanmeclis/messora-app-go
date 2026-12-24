'use client';

import {
    useEffect,
    useState,
    useSyncExternalStore,
    useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Monitor, Moon, Sun } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { notify } from '@/components/notify';
import { useT } from '@/i18n/client';
import { isLocale, type Locale } from '@/i18n/config';
import { formatTime, prefsFor } from '@/lib/format';
import type { User } from '@/lib/types';
import { updateProfileAction } from '../../actions';
import { LocaleField, TimezoneField } from '../../settings/fields';
import { EmailChange } from './email-change';
import { RegionField } from './region-field';
import { Section } from '../../settings/section';

export function ProfileForm({ user }: { user: User }) {
    const t = useT();
    const router = useRouter();
    const initial = {
        name: user.name,
        timezone: user.timezone,
        locale: (isLocale(user.locale) ? user.locale : 'en') as Locale,
        country: user.country ?? '',
    };
    const [saved, setSaved] = useState(initial);
    const [v, setV] = useState(initial);
    const [saving, start] = useTransition();
    const [now, setNow] = useState<string | null>(null);

    useEffect(() => {
        const tick = () => setNow(new Date().toISOString());
        tick();
        const id = setInterval(tick, 30_000);
        return () => clearInterval(id);
    }, []);

    const save = () =>
        start(async () => {
            const form = new FormData();
            form.set('name', v.name.trim());
            form.set('timezone', v.timezone);
            form.set('locale', v.locale);
            if (v.country) form.set('country', v.country);
            const r = await updateProfileAction(null, form);
            if (notify(r)) {
                setSaved(v);
                router.refresh();
            }
        });
    const dirtyPersonal = v.name !== saved.name;
    const dirtyRegional =
        v.timezone !== saved.timezone ||
        v.locale !== saved.locale ||
        v.country !== saved.country;

    return (
        <>
            <Section
                title={t('account.profile.personalDetails')}
                dirty={dirtyPersonal}
                saving={saving}
                onSave={save}
                onReset={() => setV({ ...v, name: saved.name })}
            >
                <Field label={t('account.profile.name')} htmlFor="profile-name">
                    <Input
                        id="profile-name"
                        value={v.name}
                        maxLength={120}
                        autoComplete="name"
                        onChange={(e) => setV({ ...v, name: e.target.value })}
                    />
                </Field>
                <Field
                    label={t('account.profile.email')}
                    hint={t('account.profile.emailHint')}
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="min-w-0 text-sm font-medium break-all">
                            {user.email}
                        </span>
                        <EmailChange current={user.email} />
                    </div>
                </Field>
            </Section>
            <Section
                title={t('account.profile.regional')}
                description={t('account.profile.regionalHint')}
                dirty={dirtyRegional}
                saving={saving}
                onSave={save}
                onReset={() =>
                    setV({
                        ...v,
                        timezone: saved.timezone,
                        locale: saved.locale,
                        country: saved.country,
                    })
                }
            >
                <Field label={t('account.profile.language')}>
                    <LocaleField
                        value={v.locale}
                        onChange={(locale) => setV({ ...v, locale })}
                    />
                </Field>
                <Field
                    label={t('account.profile.timezone')}
                    hint={
                        now
                            ? t('account.profile.localTime', {
                                  time: formatTime(
                                      now,
                                      prefsFor(v.timezone, v.locale),
                                  ),
                              })
                            : undefined
                    }
                >
                    <TimezoneField
                        value={v.timezone}
                        onChange={(timezone) => setV({ ...v, timezone })}
                    />
                </Field>
                <Field
                    label={t('account.profile.country')}
                    hint={t('account.profile.countryHint')}
                    htmlFor="profile-country"
                >
                    <RegionField
                        value={v.country}
                        onChange={(country) => setV({ ...v, country })}
                        locale={v.locale}
                        timezone={v.timezone}
                        offer={v.country !== saved.country}
                        onUseDefaults={(d) => setV({ ...v, ...d })}
                    />
                </Field>
            </Section>
            <Appearance />
        </>
    );
}

/** A form row: what it is on the left, its field on the right. */
function Field({
    label,
    hint,
    htmlFor,
    children,
}: {
    label: string;
    hint?: string;
    htmlFor?: string;
    children: React.ReactNode;
}) {
    return (
        <div className="grid gap-2 sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-6">
            <div className="space-y-1">
                <label htmlFor={htmlFor} className="text-sm font-medium">
                    {label}
                </label>
                {hint && (
                    <p className="text-xs text-muted-foreground">{hint}</p>
                )}
            </div>
            <div className="min-w-0">{children}</div>
        </div>
    );
}

/** The person's colour scheme on this device; it applies at once. */
function Appearance() {
    const t = useT();
    const { theme, setTheme } = useTheme();
    // The stored theme is known only in the browser.
    const mounted = useSyncExternalStore(
        () => () => {},
        () => true,
        () => false,
    );
    return (
        <Section
            title={t('account.profile.personalTheme')}
            description={t('account.profile.personalThemeHint')}
        >
            <Segmented
                aria-label={t('account.profile.personalTheme')}
                value={mounted ? (theme ?? 'system') : 'system'}
                onValueChange={setTheme}
                className="w-full max-w-md [&>*]:flex-1 [&>*]:justify-center"
                options={[
                    { value: 'light', label: t('common.light'), icon: <Sun /> },
                    { value: 'dark', label: t('common.dark'), icon: <Moon /> },
                    {
                        value: 'system',
                        label: t('common.system'),
                        icon: <Monitor />,
                    },
                ]}
            />
        </Section>
    );
}
