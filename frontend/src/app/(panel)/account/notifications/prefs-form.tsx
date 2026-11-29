'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Segmented } from '@/components/ui/segmented';
import {
    NotificationMatrix,
    type Channel,
    type MatrixRow,
} from '@/components/notification-matrix';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { savePreferencesAction } from './actions';

type Prefs = Schemas['NotificationPreferences'];
type Digest = Schemas['NotificationDigest'];

/** Half-hour slots of a day ("00:00" … "23:30"), plus a stored value. */
const SLOTS = Array.from(
    { length: 48 },
    (_, i) =>
        `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
);
const slotsWith = (v: string) =>
    SLOTS.includes(v) ? SLOTS : [...SLOTS, v].sort();

function rowsOf(p: Prefs): MatrixRow[] {
    return p.events.map((e) => ({
        kind: e.kind,
        category: e.category,
        in_app: e.in_app,
        push: e.push,
        mobile_push: e.mobile_push,
        email: e.email,
        defaults: e.defaults,
        locked: e.locked,
    }));
}

/** The person's matrix, e-mail digest and quiet hours. */
export function PreferencesForm({ prefs }: { prefs: Prefs }) {
    const t = useT();
    const [rows, setRows] = useState(() => rowsOf(prefs));
    const [digest, setDigest] = useState<Digest | 'default'>(
        prefs.email_digest === prefs.email_digest_default
            ? 'default'
            : prefs.email_digest,
    );
    const [quiet, setQuiet] = useState(prefs.quiet_hours);
    const [previews, setPreviews] = useState(prefs.mobile_previews);
    const [pending, start] = useTransition();

    const change = (kind: string, c: Channel, on: boolean) =>
        setRows((rs) =>
            rs.map((r) => (r.kind === kind ? { ...r, [c]: on } : r)),
        );

    const save = (reset = false) =>
        start(async () => {
            const res = await savePreferencesAction({
                events: reset
                    ? []
                    : rows.map((r) => ({
                          kind: r.kind,
                          in_app: r.in_app,
                          push: r.push,
                          mobile_push: r.mobile_push,
                          email: r.email,
                      })),
                email_digest: digest === 'default' ? null : digest,
                quiet_hours: quiet,
                mobile_previews: previews,
            });
            if (!res.ok) return void toast.error(res.message);
            toast.success(res.message);
            setRows(rowsOf(res.data));
        });

    const digests: { value: Digest | 'default'; label: string }[] = [
        {
            value: 'default',
            label: t('notifications.prefs.digest.default', {
                value: t(
                    `notifications.prefs.digest.${prefs.email_digest_default}`,
                ),
            }),
        },
        {
            value: 'immediate',
            label: t('notifications.prefs.digest.immediate'),
        },
        { value: 'hourly', label: t('notifications.prefs.digest.hourly') },
        { value: 'daily', label: t('notifications.prefs.digest.daily') },
    ];

    return (
        <div className="grid gap-6">
            <Card>
                <CardHeader>
                    <CardTitle>{t('notifications.prefs.matrix')}</CardTitle>
                    <CardDescription>
                        {t('notifications.prefs.matrixHint')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <NotificationMatrix
                        rows={rows}
                        onChange={change}
                        disabled={pending}
                    />
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>
                        {t('notifications.prefs.previews.title')}
                    </CardTitle>
                    <CardDescription>
                        {t('notifications.prefs.previews.hint')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <label className="flex items-center gap-3 text-sm">
                        <Switch
                            checked={previews}
                            onCheckedChange={setPreviews}
                            disabled={pending}
                            data-testid="mobile-previews"
                        />
                        {t('notifications.prefs.previews.enable')}
                    </label>
                </CardContent>
            </Card>
            <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>
                            {t('notifications.prefs.digest.title')}
                        </CardTitle>
                        <CardDescription>
                            {t('notifications.prefs.digest.hint')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Segmented
                            aria-label={t('notifications.prefs.digest.title')}
                            options={digests}
                            value={digest}
                            onValueChange={setDigest}
                            className="flex-wrap"
                        />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>
                            {t('notifications.prefs.quiet.title')}
                        </CardTitle>
                        <CardDescription>
                            {t('notifications.prefs.quiet.hint', {
                                timezone: prefs.timezone,
                            })}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <label className="flex items-center gap-3 text-sm">
                            <Switch
                                checked={quiet.enabled}
                                onCheckedChange={(v) =>
                                    setQuiet((q) => ({ ...q, enabled: v }))
                                }
                                data-testid="quiet-hours"
                            />
                            {t('notifications.prefs.quiet.enable')}
                        </label>
                        <div className="flex flex-wrap items-end gap-4">
                            <div className="grid gap-1.5 text-xs text-muted-foreground">
                                {t('notifications.prefs.quiet.from')}
                                <Select
                                    value={quiet.start}
                                    disabled={!quiet.enabled}
                                    onValueChange={(v) =>
                                        setQuiet((q) => ({ ...q, start: v }))
                                    }
                                >
                                    <SelectTrigger
                                        className="w-32"
                                        aria-label={t(
                                            'notifications.prefs.quiet.from',
                                        )}
                                        data-testid="quiet-start"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {slotsWith(quiet.start).map((s) => (
                                            <SelectItem key={s} value={s}>
                                                {s}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-1.5 text-xs text-muted-foreground">
                                {t('notifications.prefs.quiet.to')}
                                <Select
                                    value={quiet.end}
                                    disabled={!quiet.enabled}
                                    onValueChange={(v) =>
                                        setQuiet((q) => ({ ...q, end: v }))
                                    }
                                >
                                    <SelectTrigger
                                        className="w-32"
                                        aria-label={t(
                                            'notifications.prefs.quiet.to',
                                        )}
                                        data-testid="quiet-end"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {slotsWith(quiet.end).map((s) => (
                                            <SelectItem key={s} value={s}>
                                                {s}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button onClick={() => save()} disabled={pending}>
                    {t('notifications.prefs.save')}
                </Button>
                <Button
                    variant="outline"
                    onClick={() => save(true)}
                    disabled={pending}
                >
                    {t('notifications.prefs.reset')}
                </Button>
            </div>
        </div>
    );
}
