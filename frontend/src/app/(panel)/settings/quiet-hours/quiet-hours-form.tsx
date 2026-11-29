'use client';

import { useState, useTransition } from 'react';
import { MoonStar } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { saveQuietHoursAction } from '../actions';
import { Row, Section } from '../section';

type QuietHours = Schemas['QuietHours'];
type Weekday = Schemas['QuietHoursWeekday'];
type Input = Schemas['QuietHoursSettings'];

const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** Half-hour slots of a day ("00:00" … "23:30"), plus a stored value. */
const SLOTS = Array.from(
    { length: 48 },
    (_, i) =>
        `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
);
const slotsWith = (v: string) =>
    SLOTS.includes(v) ? SLOTS : [...SLOTS, v].sort();

const inputOf = (s: QuietHours): Input => ({
    enabled: s.enabled,
    start: s.start,
    end: s.end,
    weekdays: WEEKDAYS.filter((d) => s.weekdays.includes(d)),
});

/** Settings › Quiet hours: the window campaigns and automations wait out. */
export function QuietHoursForm({
    settings,
    readOnly,
}: {
    settings: QuietHours;
    readOnly: boolean;
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const [current, setCurrent] = useState(settings);
    const [v, setV] = useState(() => inputOf(settings));
    const [saving, start] = useTransition();
    const saved = inputOf(current);
    const dirty = JSON.stringify(v) !== JSON.stringify(saved);
    const save = () =>
        start(async () => {
            const r = await saveQuietHoursAction(v);
            if (notify(r)) {
                setCurrent(r.data);
                setV(inputOf(r.data));
            }
        });
    const toggleDay = (d: Weekday) =>
        setV((p) => ({
            ...p,
            weekdays: WEEKDAYS.filter((x) =>
                x === d ? !p.weekdays.includes(d) : p.weekdays.includes(x),
            ),
        }));
    const clock = (k: 'start' | 'end') => (
        <div className="grid gap-1.5 text-xs text-muted-foreground">
            {t(`settings.quietHours.${k}`)}
            <Select
                value={v[k]}
                disabled={readOnly || !v.enabled}
                onValueChange={(x) => setV((p) => ({ ...p, [k]: x }))}
            >
                <SelectTrigger
                    className="w-32"
                    aria-label={t(`settings.quietHours.${k}`)}
                    data-testid={`quiet-hours-${k}`}
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {slotsWith(v[k]).map((s) => (
                        <SelectItem key={s} value={s}>
                            {s}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );

    // What the stored setting does now (computed by the server).
    let status: string;
    if (!current.next_window_end) {
        status = t('settings.quietHours.never');
    } else if (current.active) {
        status = t('settings.quietHours.activeNow', {
            end: fmt(current.next_window_end),
        });
        if (current.next_window_start)
            status +=
                ' ' +
                t('settings.quietHours.nextAfter', {
                    start: fmt(current.next_window_start),
                });
    } else {
        status = t('settings.quietHours.nextStart', {
            start: fmt(current.next_window_start),
            end: fmt(current.next_window_end),
        });
    }

    return (
        <Section
            title={t('settings.quietHours.title')}
            description={t('settings.quietHours.description', {
                timezone: current.timezone,
            })}
            readOnly={readOnly}
            dirty={dirty}
            saving={saving}
            onSave={save}
            onReset={() => setV(saved)}
        >
            <Alert role="status" data-testid="quiet-hours-status">
                <MoonStar />
                <AlertDescription className="text-foreground">
                    {status}
                </AlertDescription>
            </Alert>
            <label className="flex items-center justify-between gap-4 text-sm">
                <span>{t('settings.quietHours.enabled')}</span>
                <Switch
                    checked={v.enabled}
                    disabled={readOnly}
                    onCheckedChange={(on) =>
                        setV((p) => ({ ...p, enabled: on }))
                    }
                    data-testid="quiet-hours-enabled"
                />
            </label>
            <div className="flex flex-wrap items-end gap-4">
                {clock('start')}
                {clock('end')}
            </div>
            {v.enabled && v.start === v.end && (
                <p className="text-sm text-muted-foreground">
                    {t('settings.quietHours.empty')}
                </p>
            )}
            <Row label={t('settings.quietHours.weekdays')}>
                <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label={t('settings.quietHours.weekdays')}
                >
                    {WEEKDAYS.map((d) => {
                        const on = v.weekdays.includes(d);
                        return (
                            <Button
                                key={d}
                                type="button"
                                size="sm"
                                variant={on ? 'default' : 'outline'}
                                aria-pressed={on}
                                disabled={readOnly || !v.enabled}
                                onClick={() => toggleDay(d)}
                                data-testid={`quiet-hours-day-${d}`}
                            >
                                {t(`settings.quietHours.days.${d}`)}
                            </Button>
                        );
                    })}
                </div>
            </Row>
            <Separator />
            <p className="text-sm text-muted-foreground">
                {t('settings.quietHours.affects')}
            </p>
        </Section>
    );
}
