'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import { ProviderIcon } from '@/app/(auth)/_components/alt-sign-in';
import { PROVIDER_LABELS, type Provider } from '@/lib/auth/providers';
import type { Schemas } from '@/lib/types';
import { CopyField } from '../../copy-field';
import { updateSignInSettingsAction } from '../../../sign-in-actions';
import { AppleCard } from './apple-card';

type Patch = Schemas['PlatformSignInProviderPatch'];

/** "a, b\nc" → ["a", "b", "c"] */
const idList = (v: string) =>
    v
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

function ProviderCard({
    p,
    onSave,
    pending,
}: {
    p: Schemas['PlatformSignInProvider'];
    onSave: (patch: Patch) => void;
    pending: boolean;
}) {
    const t = useT();
    const provider = p.provider as Provider;
    const [enabled, setEnabled] = useState(p.enabled);
    const [clientId, setClientId] = useState(p.client_id ?? '');
    const [secret, setSecret] = useState('');
    // Google only: the mobile app's client IDs (docs/MOBILE.md).
    const mobile = provider === 'google';
    const [android, setAndroid] = useState(
        (p.android_client_ids ?? []).join(', '),
    );
    const [ios, setIos] = useState((p.ios_client_ids ?? []).join(', '));
    return (
        <Card data-testid={`provider-${provider}`}>
            <CardHeader className="flex flex-row items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl border">
                    <ProviderIcon provider={provider} />
                </span>
                <div className="flex-1">
                    <CardTitle>{PROVIDER_LABELS[provider]}</CardTitle>
                    <CardDescription>
                        {p.client_secret_set
                            ? t('signin.admin.secretSet')
                            : t('signin.admin.secretUnset')}
                    </CardDescription>
                </div>
                <Label className="flex items-center gap-2">
                    <Switch checked={enabled} onCheckedChange={setEnabled} />
                    {t('signin.admin.enabled')}
                </Label>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="space-y-1.5">
                    <Label htmlFor={`${provider}-id`}>
                        {t('signin.admin.clientId')}
                    </Label>
                    <Input
                        id={`${provider}-id`}
                        value={clientId}
                        onChange={(e) => setClientId(e.target.value)}
                        autoComplete="off"
                    />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor={`${provider}-secret`}>
                        {t('signin.admin.clientSecret')}
                    </Label>
                    <Input
                        id={`${provider}-secret`}
                        type="password"
                        value={secret}
                        placeholder={
                            p.client_secret_set ? '••••••••' : undefined
                        }
                        onChange={(e) => setSecret(e.target.value)}
                        autoComplete="new-password"
                    />
                </div>
                <div className="space-y-1.5">
                    <Label>{t('signin.admin.callbackUrl')}</Label>
                    <CopyField value={p.callback_url} />
                    <p className="text-xs text-muted-foreground">
                        {t('signin.admin.callbackHint')}
                    </p>
                </div>
                {mobile && (
                    <fieldset className="space-y-3 rounded-xl border p-3">
                        <legend className="px-1 text-sm font-medium">
                            {t('signin.admin.mobileTitle')}
                        </legend>
                        <p className="text-xs text-muted-foreground">
                            {t('signin.admin.mobileHint')}
                        </p>
                        <div className="space-y-1.5">
                            <Label htmlFor={`${provider}-android`}>
                                {t('signin.admin.androidClientIds')}
                            </Label>
                            <Input
                                id={`${provider}-android`}
                                value={android}
                                onChange={(e) => setAndroid(e.target.value)}
                                placeholder="1234-abc.apps.googleusercontent.com"
                                autoComplete="off"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor={`${provider}-ios`}>
                                {t('signin.admin.iosClientIds')}
                            </Label>
                            <Input
                                id={`${provider}-ios`}
                                value={ios}
                                onChange={(e) => setIos(e.target.value)}
                                placeholder="1234-def.apps.googleusercontent.com"
                                autoComplete="off"
                            />
                        </div>
                    </fieldset>
                )}
                <div className="flex flex-wrap gap-2">
                    <Button
                        disabled={pending}
                        onClick={() => {
                            onSave({
                                enabled,
                                client_id: clientId.trim(),
                                ...(mobile
                                    ? {
                                          android_client_ids: idList(android),
                                          ios_client_ids: idList(ios),
                                      }
                                    : {}),
                                ...(secret.trim()
                                    ? { client_secret: secret.trim() }
                                    : {}),
                            });
                            setSecret('');
                        }}
                    >
                        {t('signin.admin.save')}
                    </Button>
                    {p.client_secret_set && (
                        <Button
                            variant="ghost"
                            className="text-destructive"
                            disabled={pending}
                            onClick={() =>
                                onSave({ enabled: false, clear_secret: true })
                            }
                        >
                            {t('signin.admin.clearSecret')}
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

type SwitchCard = {
    settings: Schemas['PlatformSignInSettings'];
    pending: boolean;
    save: (body: Schemas['UpdatePlatformSignInSettingsRequest']) => void;
};

function SwitchRow({
    label,
    hint,
    notes = [],
    checked,
    disabled,
    onChange,
}: {
    label: string;
    hint: string;
    /** The state behind the switch, below the hint. */
    notes?: string[];
    checked: boolean;
    disabled: boolean;
    onChange: (v: boolean) => void;
}) {
    return (
        <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
                <p className="font-medium">{label}</p>
                <p className="text-sm text-muted-foreground">{hint}</p>
                {notes.map((n) => (
                    <p key={n} className="text-sm font-medium">
                        {n}
                    </p>
                ))}
            </div>
            <Switch
                aria-label={label}
                checked={checked}
                disabled={disabled}
                onCheckedChange={onChange}
            />
        </div>
    );
}

const PLATFORM_NAMES = { ios: 'iOS', android: 'Android' } as const;

/** The code sent by e-mail on new devices (docs/SIGN_IN.md). */
function NewDeviceCard({ settings, pending, save }: SwitchCard) {
    const t = useT();
    const s = settings.email_code;
    return (
        <Card data-testid="email-code-settings">
            <CardContent className="space-y-5">
                <SwitchRow
                    label={t('signin.admin.emailCode')}
                    hint={t('signin.admin.emailCodeHint')}
                    notes={s.mail_ready ? [] : [t('signin.admin.mailMissing')]}
                    checked={s.enabled}
                    disabled={pending || (!s.enabled && !s.mail_ready)}
                    onChange={(v) => save({ email_code: v })}
                />
                <SwitchRow
                    label={t('signin.admin.olderApps')}
                    hint={t('signin.admin.olderAppsHint', {
                        version: s.app_version,
                    })}
                    notes={
                        !s.enabled
                            ? []
                            : [
                                  s.older_apps_open.length > 0
                                      ? t('signin.admin.olderOpen', {
                                            platforms: s.older_apps_open
                                                .map((p) => PLATFORM_NAMES[p])
                                                .join(', '),
                                        })
                                      : t('signin.admin.olderClosed'),
                              ]
                    }
                    checked={s.allow_older_apps}
                    disabled={pending}
                    onChange={(v) => save({ email_code_older_apps: v })}
                />
            </CardContent>
        </Card>
    );
}

/** Passkeys in the mobile app. */
function AppPasskeysCard({ settings, pending, save }: SwitchCard) {
    const t = useT();
    const s = settings.app_passkeys;
    const missing = [
        ...(s.ios_configured ? [] : ['MOBILE_APPLE_APP_IDS']),
        ...(s.android_configured ? [] : ['MOBILE_ANDROID_CERT_SHA256']),
    ];
    return (
        <Card data-testid="app-passkeys-settings">
            <CardContent>
                <SwitchRow
                    label={t('signin.admin.appPasskeys')}
                    hint={t('signin.admin.appPasskeysHint')}
                    notes={
                        missing.length > 0
                            ? [
                                  t('signin.admin.appPasskeysMissing', {
                                      missing: missing.join(', '),
                                  }),
                              ]
                            : []
                    }
                    checked={s.enabled}
                    disabled={pending || (!s.enabled && missing.length > 0)}
                    onChange={(v) => save({ app_passkeys: v })}
                />
            </CardContent>
        </Card>
    );
}

/** The providers' settings and the sign-up switch. */
export function SignInSettingsForm({
    settings,
}: {
    settings: Schemas['PlatformSignInSettings'];
}) {
    const t = useT();
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const save = (body: Schemas['UpdatePlatformSignInSettingsRequest']) =>
        startTransition(async () => {
            if (notify(await updateSignInSettingsAction(body)))
                router.refresh();
        });
    return (
        <div className="grid gap-6">
            <Card>
                <CardContent className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                        <p className="font-medium">
                            {t('signin.admin.allowSignup')}
                        </p>
                        <p className="text-sm text-muted-foreground">
                            {t('signin.admin.allowSignupHint')}
                        </p>
                    </div>
                    <Switch
                        aria-label={t('signin.admin.allowSignup')}
                        checked={settings.allow_signup}
                        disabled={pending}
                        onCheckedChange={(v) => save({ allow_signup: v })}
                    />
                </CardContent>
            </Card>
            <NewDeviceCard settings={settings} pending={pending} save={save} />
            <AppPasskeysCard
                settings={settings}
                pending={pending}
                save={save}
            />
            <div className="grid gap-6 lg:grid-cols-2">
                {settings.providers.map((p) => {
                    const ProviderForm =
                        p.provider === 'apple' ? AppleCard : ProviderCard;
                    return (
                        <ProviderForm
                            key={`${p.provider}-${p.updated_at ?? ''}`}
                            p={p}
                            pending={pending}
                            onSave={(patch) => save({ [p.provider]: patch })}
                        />
                    );
                })}
            </div>
        </div>
    );
}
