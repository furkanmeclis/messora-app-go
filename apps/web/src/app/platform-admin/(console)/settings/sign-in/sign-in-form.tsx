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
        <div className="grid max-w-4xl gap-6">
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
