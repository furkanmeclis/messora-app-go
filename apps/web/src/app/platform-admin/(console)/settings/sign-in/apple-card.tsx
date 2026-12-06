'use client';

import { useState, useTransition } from 'react';
import { CircleCheck, CircleHelp, CircleX } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { ProviderIcon } from '@/app/(auth)/_components/alt-sign-in';
import type { Schemas } from '@/lib/types';
import { CopyField } from '../../copy-field';
import { testAppleSignInAction } from '../../../sign-in-actions';

type Check = Schemas['PlatformAppleSignInCheck'];

/** Apple's identifiers, its private key and a check of both. */
export function AppleCard({
    p,
    onSave,
    pending,
}: {
    p: Schemas['PlatformSignInProvider'];
    onSave: (patch: Schemas['PlatformSignInProviderPatch']) => void;
    pending: boolean;
}) {
    const t = useT();
    const [enabled, setEnabled] = useState(p.enabled);
    const [servicesId, setServicesId] = useState(p.client_id ?? '');
    const [teamId, setTeamId] = useState(p.team_id ?? '');
    const [keyId, setKeyId] = useState(p.key_id ?? '');
    const [bundleId, setBundleId] = useState(p.bundle_id ?? '');
    const [key, setKey] = useState('');
    const [testing, startTest] = useTransition();
    const [result, setResult] = useState<
        Schemas['PlatformAppleSignInTest'] | null
    >(null);

    const field = (
        id: string,
        label: string,
        value: string,
        set: (v: string) => void,
        placeholder: string,
    ) => (
        <div className="space-y-1.5">
            <Label htmlFor={`apple-${id}`}>{label}</Label>
            <Input
                id={`apple-${id}`}
                value={value}
                onChange={(e) => set(e.target.value)}
                placeholder={placeholder}
                autoComplete="off"
                spellCheck={false}
            />
        </div>
    );
    const line = (check: Check, id: string) => {
        const Icon = {
            accepted: CircleCheck,
            refused: CircleX,
            unknown: CircleHelp,
        }[check];
        return (
            <li className="flex items-start gap-2">
                <Icon
                    aria-hidden
                    className={`mt-0.5 size-4 shrink-0 ${check === 'refused' ? 'text-destructive' : check === 'accepted' ? 'text-success' : 'text-muted-foreground'}`}
                />
                <span className="min-w-0 break-words">
                    {t(`signin.admin.apple.check.${check}`, { id })}
                </span>
            </li>
        );
    };

    return (
        <Card data-testid="provider-apple" className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl border">
                    <ProviderIcon provider="apple" />
                </span>
                <div className="flex-1">
                    <CardTitle>Apple</CardTitle>
                    <CardDescription>
                        {p.client_secret_set
                            ? t('signin.admin.apple.keySet')
                            : t('signin.admin.apple.keyUnset')}
                    </CardDescription>
                </div>
                <Label className="flex items-center gap-2">
                    <Switch checked={enabled} onCheckedChange={setEnabled} />
                    {t('signin.admin.enabled')}
                </Label>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                    {field(
                        'services-id',
                        t('signin.admin.apple.servicesId'),
                        servicesId,
                        setServicesId,
                        'com.example.web',
                    )}
                    {field(
                        'team-id',
                        t('signin.admin.apple.teamId'),
                        teamId,
                        setTeamId,
                        'ABCDE12345',
                    )}
                    {field(
                        'key-id',
                        t('signin.admin.apple.keyId'),
                        keyId,
                        setKeyId,
                        'ABCDE12345',
                    )}
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="apple-key">
                        {t('signin.admin.apple.key')}
                    </Label>
                    <Textarea
                        id="apple-key"
                        value={key}
                        onChange={(e) => setKey(e.target.value)}
                        placeholder={
                            p.client_secret_set
                                ? '••••••••'
                                : '-----BEGIN PRIVATE KEY-----'
                        }
                        className="max-h-40 font-mono text-xs"
                        autoComplete="off"
                        spellCheck={false}
                    />
                    <p className="text-xs text-muted-foreground">
                        {t('signin.admin.apple.keyHint')}
                    </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                        <Label>{t('signin.admin.apple.returnUrl')}</Label>
                        <CopyField value={p.callback_url} />
                        <p className="text-xs text-muted-foreground">
                            {t('signin.admin.apple.returnUrlHint', {
                                domain: new URL(p.callback_url).hostname,
                            })}
                        </p>
                    </div>
                    {p.notification_url && (
                        <div className="space-y-1.5">
                            <Label>
                                {t('signin.admin.apple.notificationUrl')}
                            </Label>
                            <CopyField value={p.notification_url} />
                            <p className="text-xs text-muted-foreground">
                                {t('signin.admin.apple.notificationHint')}
                            </p>
                        </div>
                    )}
                </div>
                <fieldset className="space-y-3 rounded-xl border p-3">
                    <legend className="px-1 text-sm font-medium">
                        {t('signin.admin.mobileTitle')}
                    </legend>
                    {field(
                        'bundle-id',
                        t('signin.admin.apple.bundleId'),
                        bundleId,
                        setBundleId,
                        'com.example.app',
                    )}
                    <p className="text-xs text-muted-foreground">
                        {t('signin.admin.apple.bundleHint')}
                    </p>
                </fieldset>
                {result && (
                    <ul
                        role="status"
                        data-testid="apple-test"
                        className="space-y-1.5 rounded-xl border p-3 text-sm"
                    >
                        {result.signed ? (
                            <>
                                {line(result.services_id, p.client_id ?? '')}
                                {result.bundle_id &&
                                    line(result.bundle_id, p.bundle_id ?? '')}
                            </>
                        ) : (
                            <li>{t('signin.admin.apple.notSigned')}</li>
                        )}
                    </ul>
                )}
                <div className="flex flex-wrap gap-2">
                    <Button
                        disabled={pending}
                        onClick={() => {
                            onSave({
                                enabled,
                                client_id: servicesId.trim(),
                                team_id: teamId.trim(),
                                key_id: keyId.trim(),
                                bundle_id: bundleId.trim(),
                                ...(key.trim()
                                    ? { client_secret: key.trim() }
                                    : {}),
                            });
                        }}
                    >
                        {t('signin.admin.save')}
                    </Button>
                    {p.client_secret_set && (
                        <>
                            <Button
                                variant="outline"
                                disabled={pending || testing}
                                onClick={() =>
                                    startTest(async () => {
                                        setResult(null);
                                        const r = await testAppleSignInAction();
                                        if (r.ok) setResult(r.data);
                                        else notify(r);
                                    })
                                }
                            >
                                {t('signin.admin.apple.test')}
                            </Button>
                            <Button
                                variant="ghost"
                                className="text-destructive"
                                disabled={pending}
                                onClick={() =>
                                    onSave({
                                        enabled: false,
                                        clear_secret: true,
                                    })
                                }
                            >
                                {t('signin.admin.apple.removeKey')}
                            </Button>
                        </>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
