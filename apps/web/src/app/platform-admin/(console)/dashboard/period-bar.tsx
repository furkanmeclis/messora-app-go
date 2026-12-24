'use client';

import { useId } from 'react';
import { CalendarRange, Check, ChevronDown } from 'lucide-react';
import { useFormatDate } from '@/components/display-preferences';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import { dayOf } from '@/lib/admin-days';
import { PERIODS, type Period } from '@/lib/admin-period';
import { cn } from '@/lib/utils';
import { useUrlParams } from '../admin-table';

/**
 * The filter bar of a dashboard: a preset or two dates, and whether to
 * compare with the period before. All of it lives in the address.
 */
export function PeriodBar({ period: p }: { period: Period }) {
    const t = useT();
    const formatDate = useFormatDate();
    const { set, pending } = useUrlParams();
    const compareId = useId();
    const today = dayOf(new Date().toISOString());
    const day = (d: string) => formatDate(`${d}T12:00:00Z`);
    const custom = (from: string, to: string) =>
        set({ period: null, from, to });
    return (
        <div
            className={cn(
                'flex flex-wrap items-center gap-x-4 gap-y-2 transition-opacity',
                pending && 'opacity-60',
            )}
            aria-busy={pending}
            data-testid="period-bar"
        >
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="outline" data-testid="period-button">
                        <CalendarRange aria-hidden />
                        {p.preset === 'custom'
                            ? `${day(p.from)} – ${day(p.to)}`
                            : t(`dashboard.period.presets.${p.preset}`)}
                        <ChevronDown
                            aria-hidden
                            className="text-muted-foreground"
                        />
                    </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="grid w-72 gap-3">
                    <div
                        role="group"
                        aria-label={t('dashboard.period.label')}
                        className="grid"
                    >
                        {PERIODS.map((x) => (
                            <button
                                key={x}
                                type="button"
                                aria-pressed={p.preset === x}
                                onClick={() =>
                                    set({ period: x, from: null, to: null })
                                }
                                className="flex h-8 items-center justify-between rounded-lg px-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:font-medium"
                                data-testid={`period-${x}`}
                            >
                                {t(`dashboard.period.presets.${x}`)}
                                {p.preset === x && (
                                    <Check
                                        aria-hidden
                                        className="size-4 text-primary"
                                    />
                                )}
                            </button>
                        ))}
                    </div>
                    <div className="grid gap-3 border-t pt-3">
                        <span className="text-xs font-medium text-muted-foreground">
                            {t('dashboard.period.custom')}
                        </span>
                        <label className="grid gap-1 text-xs font-medium">
                            {t('admin.table.from')}
                            <DatePicker
                                value={p.from}
                                max={p.to}
                                onValueChange={(v) => v && custom(v, p.to)}
                            />
                        </label>
                        <label className="grid gap-1 text-xs font-medium">
                            {t('admin.table.to')}
                            <DatePicker
                                value={p.to}
                                min={p.from}
                                max={today}
                                onValueChange={(v) => v && custom(p.from, v)}
                            />
                        </label>
                    </div>
                </PopoverContent>
            </Popover>
            <div className="flex items-center gap-2">
                <Switch
                    id={compareId}
                    checked={p.compare}
                    onCheckedChange={(on) =>
                        set({ compare: on ? null : 'off' })
                    }
                    data-testid="period-compare"
                />
                <label
                    htmlFor={compareId}
                    className="cursor-pointer text-sm text-muted-foreground"
                >
                    {t('dashboard.period.compare')}
                </label>
            </div>
        </div>
    );
}
