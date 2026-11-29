'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Clock, Globe, MoonStar } from 'lucide-react';
import { notify } from '@/components/notify';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useLocale, useT } from '@/i18n/client';
import {
    dayLabels,
    isOvernight,
    QUIET_DAYS,
    quietStatus,
    slotsWith,
    sortDays,
} from '@/lib/quiet-hours';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { saveQuietHoursAction } from '../actions';
import { Row, Section } from '../section';

type QuietHours = Schemas['QuietHours'];
type Input = Schemas['QuietHoursSettings'];

const inputOf = (q: QuietHours): Input => ({
    enabled: q.enabled,
    start: q.start,
    end: q.end,
    days: sortDays(q.days),
});

/** Settings › Quiet hours: when campaign and automation sends wait. */
export function QuietHoursForm({
    quietHours,
    readOnly,
}: {
    quietHours: QuietHours;
    readOnly: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const labels = dayLabels(locale);
    const [server, setServer] = useState(quietHours);
    const [v, setV] = useState(() => inputOf(quietHours));
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, start] = useTransition();
    const dirty = JSON.stringify(v) !== JSON.stringify(inputOf(server));
    const save = () =>
        start(async () => {
            const r = await saveQuietHoursAction(v);
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setServer(r.data);
                setV(inputOf(r.data));
            }
        });
    const toggleDay = (d: Input['days'][number]) =>
        setV((p) => ({
            ...p,
            days: p.days.includes(d)
                ? p.days.filter((x) => x !== d)
                : sortDays([...p.days, d]),
        }));

    const status = quietStatus(server, locale);
    const statusText =
        status.kind === 'off'
            ? t('settings.quietHours.status.off')
            : status.kind === 'none'
              ? t('settings.quietHours.status.none')
              : status.kind === 'active'
                ? t('settings.quietHours.status.active', { end: status.end })
                : t('settings.quietHours.status.next', {
                      start: status.start,
                      end: status.end,
                  });

    const time = (k: 'start' | 'end') => (
        <div className="grid gap-1.5">
            <label
                htmlFor={`quiet-${k}`}
                className="text-xs text-muted-foreground"
            >
                {t(`settings.quietHours.${k}`)}
            </label>
            <Select
                value={v[k]}
                disabled={readOnly}
                onValueChange={(x) => setV((p) => ({ ...p, [k]: x }))}
            >
                <SelectTrigger
                    id={`quiet-${k}`}
                    className="w-32"
                    aria-invalid={!!errors[k] || undefined}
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
            {errors[k] && (
                <p role="alert" className="text-sm text-destructive">
                    {errors[k]}
                </p>
            )}
        </div>
    );

    return (
        <div className="space-y-6">
            <Section
                title={t('settings.quietHours.title')}
                description={t('settings.quietHours.description')}
                readOnly={readOnly}
                dirty={dirty}
                saving={saving}
                onSave={save}
                onReset={() => {
                    setV(inputOf(server));
                    setErrors({});
                }}
            >
                <div
                    className={cn(
                        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
                        server.active
                            ? 'border-primary/30 bg-primary/5'
                            : 'bg-muted/30',
                    )}
                    data-testid="quiet-hours-status"
                    aria-live="polite"
                >
                    <MoonStar
                        className={cn(
                            'mt-0.5 size-4 shrink-0',
                            server.active
                                ? 'text-primary'
                                : 'text-muted-foreground',
                        )}
                        aria-hidden
                    />
                    <span className="min-w-0 break-words">{statusText}</span>
                </div>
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
                <Separator />
                <div className="space-y-2">
                    <div className="flex flex-wrap items-end gap-4">
                        {time('start')}
                        {time('end')}
                    </div>
                    {isOvernight(v.start, v.end) && (
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Clock className="size-3.5" aria-hidden />
                            {t('settings.quietHours.overnight')}
                        </p>
                    )}
                </div>
                <Row
                    label={t('settings.quietHours.days')}
                    hint={t('settings.quietHours.daysHint')}
                >
                    <div
                        role="group"
                        aria-label={t('settings.quietHours.days')}
                        className="flex flex-wrap gap-1.5"
                    >
                        {QUIET_DAYS.map((d) => {
                            const on = v.days.includes(d);
                            return (
                                <button
                                    key={d}
                                    type="button"
                                    aria-pressed={on}
                                    disabled={readOnly}
                                    onClick={() => toggleDay(d)}
                                    data-testid={`quiet-hours-day-${d}`}
                                    className={cn(
                                        'inline-flex h-9 min-w-12 items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-60',
                                        on
                                            ? 'border-primary bg-primary text-primary-foreground'
                                            : 'bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                                    )}
                                >
                                    {labels[d]}
                                </button>
                            );
                        })}
                    </div>
                    {errors.days && (
                        <p role="alert" className="text-sm text-destructive">
                            {errors.days}
                        </p>
                    )}
                </Row>
                <Separator />
                <Row
                    label={t('settings.quietHours.timeZone')}
                    hint={t('settings.quietHours.timeZoneHint')}
                >
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                        <span
                            className="inline-flex items-center gap-1.5 font-medium"
                            data-testid="quiet-hours-time-zone"
                        >
                            <Globe
                                className="size-4 text-muted-foreground"
                                aria-hidden
                            />
                            {server.time_zone}
                        </span>
                        <Link
                            href="/settings/regional"
                            className="text-primary underline-offset-4 hover:underline"
                        >
                            {t('settings.quietHours.changeTimeZone')}
                        </Link>
                    </div>
                </Row>
            </Section>
            <section className="rounded-2xl border bg-card px-5 py-4 text-sm shadow-xs">
                <h2 className="font-semibold tracking-tight">
                    {t('settings.quietHours.whatWaits')}
                </h2>
                <p className="mt-2 text-muted-foreground">
                    {t('settings.quietHours.affected')}
                </p>
                <p className="mt-2 text-muted-foreground">
                    {t('settings.quietHours.notAffected')}
                </p>
            </section>
        </div>
    );
}
