'use client';

import { useState, useTransition } from 'react';
import { CircleAlert, CircleCheck, KeyRound } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FileDrop } from '@/components/ui/file-drop';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { GoogleService } from '@/lib/google';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    testGoogleAction,
    updateGoogleSettingsAction,
} from '../../../google-actions';
import { CopyField } from '../../copy-field';

type Config = Schemas['PlatformGoogleSettings'];
type Update = Schemas['UpdatePlatformGoogleSettingsRequest'];
type Key =
    | 'ga4_property_id'
    | 'ga4_measurement_id'
    | 'search_console_site'
    | 'gtm_account_id'
    | 'gtm_container_id';

/** A service account's key file, also as base64; the API checks the key. */
function looksLikeKey(raw: string): boolean {
    try {
        const text = raw.trim().startsWith('{')
            ? raw
            : atob(raw.replace(/\s/g, ''));
        const v = JSON.parse(text) as Record<string, unknown>;
        return v.type === 'service_account' && !!v.private_key;
    } catch {
        return false;
    }
}

export function GoogleForm({ config }: { config: Config }) {
    return (
        <div className="grid max-w-3xl gap-6">
            <Account config={config} />
            <Service
                config={config}
                service="analytics"
                fields={['ga4_property_id', 'ga4_measurement_id']}
            />
            <ApiSecret config={config} />
            <Service
                config={config}
                service="search_console"
                fields={['search_console_site']}
            />
            <Service
                config={config}
                service="tag_manager"
                fields={['gtm_account_id', 'gtm_container_id']}
            />
        </div>
    );
}

function Account({ config }: { config: Config }) {
    const t = useT();
    const ask = useConfirm();
    const [key, setKey] = useState('');
    const [pending, start] = useTransition();
    const a = config.service_account;
    const invalid = key.trim() !== '' && !looksLikeKey(key);
    const save = (value: string) =>
        start(async () => {
            if (
                notify(
                    await updateGoogleSettingsAction({
                        service_account_json: value,
                    }),
                )
            )
                setKey('');
        });
    return (
        <Card data-testid="google-account">
            <CardHeader className="flex items-center justify-between gap-3">
                <CardTitle className="text-base">
                    {t('google.settings.account')}
                </CardTitle>
                <Badge variant={a.source === 'none' ? 'outline' : 'secondary'}>
                    {t(`google.settings.source.${a.source}`)}
                </Badge>
            </CardHeader>
            <CardContent className="grid gap-4">
                {a.client_email ? (
                    <div className="grid gap-1">
                        <CopyField value={a.client_email} />
                        <p className="text-xs text-muted-foreground">
                            {a.project_id &&
                                `${t('google.settings.project', { id: a.project_id })} · `}
                            {a.source === 'panel'
                                ? t('google.settings.accountPanel')
                                : t('google.settings.accountEnvironment')}
                        </p>
                    </div>
                ) : (
                    <p className="text-sm text-muted-foreground">
                        {t('google.settings.accountNone')}
                    </p>
                )}
                {a.error && (
                    <p role="alert" className="text-sm text-destructive">
                        {t('google.settings.accountBroken', {
                            detail: a.error,
                        })}
                    </p>
                )}
                <div className="grid gap-1.5">
                    <Label htmlFor="google-key">
                        {a.source === 'none'
                            ? t('google.settings.key')
                            : t('google.settings.keyReplace')}
                    </Label>
                    <Textarea
                        id="google-key"
                        value={key}
                        rows={3}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={t('google.settings.keyPlaceholder')}
                        aria-invalid={invalid}
                        aria-describedby="google-key-note"
                        className="max-h-40 font-mono text-xs [-webkit-text-security:disc]"
                        onChange={(e) => setKey(e.target.value)}
                        data-testid="google-key"
                    />
                    <p
                        id="google-key-note"
                        className={
                            invalid
                                ? 'text-xs text-destructive'
                                : 'text-xs text-muted-foreground'
                        }
                    >
                        {invalid
                            ? t('google.settings.keyInvalid')
                            : t('google.settings.keyHint')}
                    </p>
                </div>
                <FileDrop
                    compact
                    accept="application/json,.json"
                    file={null}
                    disabled={pending}
                    hint="JSON"
                    onFile={async (f) => {
                        if (f && f.size < 20_000) setKey(await f.text());
                    }}
                />
                <div className="flex flex-wrap gap-2">
                    <Button
                        disabled={pending || !key.trim() || invalid}
                        onClick={() => save(key)}
                        data-testid="google-key-save"
                    >
                        <KeyRound aria-hidden />
                        {t('google.settings.save')}
                    </Button>
                    {a.source === 'panel' && (
                        <Button
                            variant="ghost"
                            className="text-destructive"
                            disabled={pending}
                            onClick={async () => {
                                if (
                                    await ask({
                                        title: t('google.settings.remove'),
                                        description: t(
                                            'google.settings.removeText',
                                        ),
                                        confirmLabel: t(
                                            'google.settings.remove',
                                        ),
                                        destructive: true,
                                    })
                                )
                                    save('');
                            }}
                        >
                            {t('google.settings.remove')}
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

/** The Measurement Protocol's secret: written here, never shown again. */
function ApiSecret({ config }: { config: Config }) {
    const t = useT();
    const ask = useConfirm();
    const [secret, setSecret] = useState('');
    const [error, setError] = useState<string>();
    const [pending, start] = useTransition();
    const s = config.ga4_api_secret;
    const save = (value: string) =>
        start(async () => {
            const r = await updateGoogleSettingsAction({
                ga4_api_secret: value,
            });
            setError(r.ok ? undefined : r.fieldErrors?.ga4_api_secret);
            if (notify(r)) setSecret('');
        });
    return (
        <Card data-testid="google-api-secret">
            <CardHeader className="flex items-center justify-between gap-3">
                <CardTitle className="text-base">
                    {t('google.settings.signups')}
                </CardTitle>
                <Badge variant={s.source === 'none' ? 'outline' : 'secondary'}>
                    {t(`google.settings.source.${s.source}`)}
                </Badge>
            </CardHeader>
            <CardContent>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (secret.trim()) save(secret.trim());
                    }}
                >
                    <p className="text-sm text-muted-foreground">
                        {t('google.settings.signupsText')}
                    </p>
                    {s.error && (
                        <p role="alert" className="text-sm text-destructive">
                            {t('google.settings.accountBroken', {
                                detail: s.error,
                            })}
                        </p>
                    )}
                    <div className="grid gap-1.5">
                        <Label htmlFor="ga4_api_secret">
                            {s.source === 'none'
                                ? t('google.settings.secret')
                                : t('google.settings.secretReplace')}
                        </Label>
                        <Input
                            id="ga4_api_secret"
                            type="password"
                            value={secret}
                            autoComplete="new-password"
                            spellCheck={false}
                            className="font-mono"
                            aria-invalid={!!error}
                            aria-describedby="ga4_api_secret-note"
                            onChange={(e) => setSecret(e.target.value)}
                        />
                        {error && (
                            <p className="text-xs text-destructive">{error}</p>
                        )}
                        <p
                            id="ga4_api_secret-note"
                            className="text-xs text-muted-foreground"
                        >
                            {t('google.settings.secretHint')}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="submit"
                            disabled={pending || !secret.trim()}
                        >
                            {t('google.settings.save')}
                        </Button>
                        {s.source === 'panel' && (
                            <Button
                                type="button"
                                variant="ghost"
                                className="text-destructive"
                                disabled={pending}
                                onClick={async () => {
                                    if (
                                        await ask({
                                            title: t(
                                                'google.settings.secretRemove',
                                            ),
                                            description: t(
                                                'google.settings.secretRemoveText',
                                            ),
                                            confirmLabel: t(
                                                'google.settings.secretRemove',
                                            ),
                                            destructive: true,
                                        })
                                    )
                                        save('');
                                }}
                            >
                                {t('google.settings.secretRemove')}
                            </Button>
                        )}
                    </div>
                </form>
            </CardContent>
        </Card>
    );
}

const NAMES: Record<GoogleService, 'analytics' | 'search' | 'tags'> = {
    analytics: 'analytics',
    search_console: 'search',
    tag_manager: 'tags',
};

function Service({
    config,
    service,
    fields,
}: {
    config: Config;
    service: GoogleService;
    fields: Key[];
}) {
    const t = useT();
    const saved = (k: Key) =>
        config[k].source === 'panel' ? config[k].value : '';
    const [values, setValues] = useState<Partial<Record<Key, string>>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [pending, start] = useTransition();
    const value = (k: Key) => values[k] ?? saved(k);
    const changed = fields.filter((k) => value(k).trim() !== saved(k));
    const ready = config.configured.includes(service);
    const check = config.checks.find((c) => c.service === service);
    const format = useFormatDateTime();
    const text: Record<Key, { label: string; hint?: string; example: string }> =
        {
            ga4_property_id: {
                label: t('google.settings.property'),
                hint: t('google.settings.propertyHint'),
                example: '123456789',
            },
            ga4_measurement_id: {
                label: t('google.settings.measurement'),
                hint: t('google.settings.measurementHint'),
                example: 'G-ABC1234567',
            },
            search_console_site: {
                label: t('google.settings.site'),
                hint: t('google.settings.siteHint'),
                example: 'sc-domain:example.com',
            },
            gtm_account_id: {
                label: t('google.settings.gtmAccount'),
                example: '1234567890',
            },
            gtm_container_id: {
                label: t('google.settings.gtmContainer'),
                hint: t('google.settings.gtmHint'),
                example: '123456789',
            },
        };
    return (
        <Card data-testid={`google-${service}`}>
            <CardHeader className="flex items-center justify-between gap-3">
                <CardTitle className="text-base">
                    {t(`google.nav.${NAMES[service]}`)}
                </CardTitle>
                {check ? (
                    <Badge
                        variant="outline"
                        className={
                            check.ok
                                ? 'border-success/40 bg-success/10 text-success'
                                : 'border-destructive/40 bg-destructive/10 text-destructive'
                        }
                        data-testid={`state-${service}`}
                        data-state={check.ok ? 'verified' : 'broken'}
                    >
                        {check.ok ? (
                            <CircleCheck aria-hidden />
                        ) : (
                            <CircleAlert aria-hidden />
                        )}
                        {check.ok
                            ? t('google.settings.verified')
                            : t('google.settings.broken')}
                    </Badge>
                ) : (
                    <Badge
                        variant={ready ? 'secondary' : 'outline'}
                        data-testid={`state-${service}`}
                        data-state={ready ? 'configured' : 'incomplete'}
                    >
                        {ready
                            ? t('google.settings.ready')
                            : t('google.settings.notReady')}
                    </Badge>
                )}
            </CardHeader>
            <CardContent className="grid gap-4">
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!changed.length) return;
                        const body: Update = {};
                        for (const k of changed) body[k] = value(k).trim();
                        start(async () => {
                            const r = await updateGoogleSettingsAction(body);
                            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
                            if (notify(r)) setValues({});
                        });
                    }}
                >
                    {fields.map((k) => (
                        <div key={k} className="grid gap-1.5">
                            <Label htmlFor={k}>{text[k].label}</Label>
                            <Input
                                id={k}
                                value={value(k)}
                                placeholder={
                                    config[k].source === 'environment'
                                        ? config[k].value
                                        : text[k].example
                                }
                                autoComplete="off"
                                spellCheck={false}
                                className={cn(
                                    'font-mono',
                                    // The value in effect, not an example.
                                    config[k].source === 'environment' &&
                                        'placeholder:text-foreground/80',
                                )}
                                aria-invalid={!!errors[k]}
                                onChange={(e) =>
                                    setValues({
                                        ...values,
                                        [k]: e.target.value,
                                    })
                                }
                            />
                            {errors[k] && (
                                <p className="text-xs text-destructive">
                                    {errors[k]}
                                </p>
                            )}
                            {config[k].source === 'environment' && (
                                <p className="text-xs text-muted-foreground">
                                    {t('google.settings.environmentHint')}
                                </p>
                            )}
                            {text[k].hint && (
                                <p className="text-xs text-muted-foreground">
                                    {text[k].hint}
                                </p>
                            )}
                        </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="submit"
                            disabled={pending || !changed.length}
                        >
                            {t('google.settings.save')}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={pending || !ready || !!changed.length}
                            title={
                                changed.length
                                    ? t('google.settings.unsaved')
                                    : undefined
                            }
                            onClick={() =>
                                start(async () => {
                                    notify(await testGoogleAction(service));
                                })
                            }
                            data-testid={`test-${service}`}
                        >
                            {t('google.settings.test')}
                        </Button>
                    </div>
                </form>
                {check && (
                    <p
                        role="status"
                        className="flex items-start gap-2 text-sm"
                        data-testid={`result-${service}`}
                        data-ok={check.ok}
                    >
                        {check.ok ? (
                            <CircleCheck
                                aria-hidden
                                className="mt-0.5 size-4 shrink-0 text-success"
                            />
                        ) : (
                            <CircleAlert
                                aria-hidden
                                className="mt-0.5 size-4 shrink-0 text-destructive"
                            />
                        )}
                        <span className="min-w-0 break-words">
                            {check.ok
                                ? check.detail
                                    ? t('google.settings.testOk', {
                                          detail: check.detail,
                                      })
                                    : t('google.settings.answered')
                                : `${t('google.settings.testFailed')}: ${check.detail ?? ''}`}
                            <span
                                className="block text-xs text-muted-foreground"
                                suppressHydrationWarning
                            >
                                {t('google.settings.checkedAt', {
                                    time: format(check.checked_at),
                                })}
                            </span>
                        </span>
                    </p>
                )}
            </CardContent>
        </Card>
    );
}
