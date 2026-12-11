'use client';

import { useEffect, useState, useTransition } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useT, useNumbers } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    mobileVersionImpactAction,
    updateMobileVersionsAction,
} from '../../../mobile-app-actions';
import { compareVersions, parseVersion } from './semver';

type Platform = Schemas['MobilePlatform'];
type Input = Schemas['PlatformMobilePlatformInput'];
type Impact = Schemas['PlatformMobileVersionImpact'];

const PLATFORMS: Platform[] = ['ios', 'android'];

function toInput(c: Schemas['MobileAppPlatformConfig']): Input {
    return {
        latest_version: c.latest_version,
        minimum_version: c.minimum_version,
        store_url: c.store_url,
        message_tr: c.message_tr,
        message_en: c.message_en,
    };
}

export function VersionsForm({
    versions,
}: {
    versions: Schemas['PlatformMobileVersions'];
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const [saved, setSaved] = useState(versions);
    const [form, setForm] = useState<Record<Platform, Input>>({
        ios: toInput(versions.ios),
        android: toInput(versions.android),
    });
    const [pending, start] = useTransition();
    const set = (p: Platform, patch: Partial<Input>) =>
        setForm((f) => ({ ...f, [p]: { ...f[p], ...patch } }));
    const invalid = PLATFORMS.some((p) =>
        (['latest_version', 'minimum_version'] as const).some(
            (k) => form[p][k].trim() !== '' && !parseVersion(form[p][k]),
        ),
    );
    const save = () =>
        start(async () => {
            const r = await updateMobileVersionsAction({
                ios: trimmed(form.ios),
                android: trimmed(form.android),
            });
            if (notify(r)) {
                setSaved(r.data);
                setForm({
                    ios: toInput(r.data.ios),
                    android: toInput(r.data.android),
                });
            }
        });
    return (
        <div className="grid max-w-5xl gap-6" data-testid="mobile-versions">
            <div className="grid gap-6 lg:grid-cols-2">
                {PLATFORMS.map((p) => (
                    <PlatformCard
                        key={p}
                        platform={p}
                        value={form[p]}
                        savedMinimum={saved[p].minimum_version}
                        onChange={(patch) => set(p, patch)}
                    />
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
                <Button
                    onClick={save}
                    disabled={pending || invalid}
                    data-testid="mobile-versions-save"
                >
                    {t('common.save')}
                </Button>
                <p className="text-xs text-muted-foreground">
                    {t('mobileApp.versions.audited')}
                    {saved.updated_at
                        ? ' ' +
                          t('mobileApp.versions.updatedAt', {
                              time: fmt(saved.updated_at),
                          })
                        : ''}
                </p>
            </div>
        </div>
    );
}

function trimmed(i: Input): Input {
    return {
        latest_version: i.latest_version.trim(),
        minimum_version: i.minimum_version.trim(),
        store_url: (i.store_url ?? '').trim(),
        message_tr: (i.message_tr ?? '').trim(),
        message_en: (i.message_en ?? '').trim(),
    };
}

function PlatformCard({
    platform: p,
    value: v,
    savedMinimum,
    onChange,
}: {
    platform: Platform;
    value: Input;
    savedMinimum: string;
    onChange: (patch: Partial<Input>) => void;
}) {
    const t = useT();
    const id = (k: string) => `mobile-${p}-${k}`;
    const latestBad =
        v.latest_version.trim() !== '' && !parseVersion(v.latest_version);
    const minimumBad =
        v.minimum_version.trim() !== '' && !parseVersion(v.minimum_version);
    const aboveLatest =
        !latestBad &&
        !minimumBad &&
        v.latest_version.trim() !== '' &&
        v.minimum_version.trim() !== '' &&
        compareVersions(v.minimum_version, v.latest_version) > 0;
    const minimum = v.minimum_version.trim();
    const changed = minimum !== savedMinimum && minimum !== '' && !minimumBad;
    return (
        <Card data-testid={`mobile-versions-${p}`}>
            <CardHeader>
                <CardTitle>{t(`mobileApp.platform.${p}`)}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                        <Label htmlFor={id('latest')}>
                            {t('mobileApp.versions.latest')}
                        </Label>
                        <Input
                            id={id('latest')}
                            value={v.latest_version}
                            placeholder="1.0.1"
                            aria-invalid={latestBad || undefined}
                            onChange={(e) =>
                                onChange({ latest_version: e.target.value })
                            }
                        />
                        <p className="text-xs text-muted-foreground">
                            {t('mobileApp.versions.latestHint')}
                        </p>
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor={id('minimum')}>
                            {t('mobileApp.versions.minimum')}
                        </Label>
                        <Input
                            id={id('minimum')}
                            value={v.minimum_version}
                            placeholder="1.0.0"
                            aria-invalid={minimumBad || undefined}
                            onChange={(e) =>
                                onChange({ minimum_version: e.target.value })
                            }
                        />
                        <p className="text-xs text-muted-foreground">
                            {t('mobileApp.versions.minimumHint')}
                        </p>
                    </div>
                </div>
                {(latestBad || minimumBad) && (
                    <p className="text-sm text-destructive">
                        {t('mobileApp.versions.badVersion')}
                    </p>
                )}
                {aboveLatest && (
                    <Alert data-testid={`mobile-${p}-above-latest`}>
                        <AlertTriangle className="text-warning" />
                        <AlertDescription>
                            {t('mobileApp.versions.aboveLatest')}
                        </AlertDescription>
                    </Alert>
                )}
                {changed && <ImpactNote platform={p} minimum={minimum} />}
                <div className="grid gap-1.5">
                    <Label htmlFor={id('store')}>
                        {t('mobileApp.versions.storeUrl')}
                    </Label>
                    <Input
                        id={id('store')}
                        type="url"
                        value={v.store_url ?? ''}
                        onChange={(e) =>
                            onChange({ store_url: e.target.value })
                        }
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor={id('message-tr')}>
                        {t('mobileApp.versions.messageTr')}
                    </Label>
                    <Textarea
                        id={id('message-tr')}
                        rows={2}
                        maxLength={300}
                        value={v.message_tr ?? ''}
                        onChange={(e) =>
                            onChange({ message_tr: e.target.value })
                        }
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor={id('message-en')}>
                        {t('mobileApp.versions.messageEn')}
                    </Label>
                    <Textarea
                        id={id('message-en')}
                        rows={2}
                        maxLength={300}
                        value={v.message_en ?? ''}
                        onChange={(e) =>
                            onChange({ message_en: e.target.value })
                        }
                    />
                    <p className="text-xs text-muted-foreground">
                        {t('mobileApp.versions.messageHint')}
                    </p>
                </div>
            </CardContent>
        </Card>
    );
}

/** How many active devices the new minimum would send to the store. */
function ImpactNote({
    platform,
    minimum,
}: {
    platform: Platform;
    minimum: string;
}) {
    const t = useT();
    const { number } = useNumbers();
    const [impact, setImpact] = useState<Impact | null>(null);
    useEffect(() => {
        let live = true;
        const timer = setTimeout(async () => {
            const r = await mobileVersionImpactAction(platform, minimum);
            if (live && r.ok) setImpact(r.data);
        }, 400);
        return () => {
            live = false;
            clearTimeout(timer);
        };
    }, [platform, minimum]);
    const current =
        impact && impact.minimum_version === minimum ? impact : null;
    return (
        <Alert data-testid={`mobile-${platform}-impact`}>
            <Info />
            <AlertDescription>
                {current ? (
                    <>
                        {t('mobileApp.versions.impact', {
                            below: number(current.below),
                            total: number(current.total),
                        })}
                        {current.unknown > 0 &&
                            ' ' +
                                t('mobileApp.versions.impactUnknown', {
                                    count: number(current.unknown),
                                })}
                        {current.versions.length > 0 && (
                            <span className="mt-1 block text-xs text-muted-foreground">
                                {current.versions
                                    .slice(0, 8)
                                    .map(
                                        (x) =>
                                            `${x.version || t('mobileApp.versions.noVersion')}: ${number(x.devices)}`,
                                    )
                                    .join(' · ')}
                            </span>
                        )}
                    </>
                ) : (
                    t('mobileApp.versions.impactLoading')
                )}
            </AlertDescription>
        </Alert>
    );
}
