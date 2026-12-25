'use client';

import * as React from 'react';
import { cn } from 'cn';
import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Clock,
    Globe,
} from 'lucide-react';
import { useDisplayPrefs } from '@/components/display-preferences';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { utcToZoned, zonedToUtc, zoneLabel } from '@/lib/timezone';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

/** Calendar dates as YYYY-MM-DD, free of time zones. */
type Ymd = { y: number; m: number; d: number };
const pad = (n: number) => String(n).padStart(2, '0');
const fmt = ({ y, m, d }: Ymd) => `${y}-${pad(m + 1)}-${pad(d)}`;
function parse(v: string | undefined | null): Ymd | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? '');
    return m ? { y: +m[1]!, m: +m[2]! - 1, d: +m[3]! } : null;
}
/** Today on the calendar of the user's time zone (not the browser's). */
function useToday(): Ymd {
    const { timeZone } = useDisplayPrefs();
    return parse(utcToZoned(new Date(), timeZone))!;
}
/** The first time at or after `min` whose minutes are a multiple of step. */
function nextStep(min: string, step: number): string {
    const d = new Date(`${min.slice(0, 16)}:00Z`);
    d.setUTCMinutes(Math.ceil(d.getUTCMinutes() / step) * step);
    return d.toISOString().slice(0, 16);
}
const same = (a: Ymd | null, b: Ymd | null) =>
    !!a && !!b && a.y === b.y && a.m === b.m && a.d === b.d;
const cmp = (a: Ymd, b: Ymd) => fmt(a).localeCompare(fmt(b));

function Calendar({
    selected,
    end,
    onSelect,
    min,
    max,
}: {
    selected: Ymd | null;
    /** The last day of a range that starts at `selected`. */
    end?: Ymd | null;
    onSelect: (d: Ymd) => void;
    min?: Ymd | null;
    max?: Ymd | null;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const today = useToday();
    const [view, setView] = React.useState(() => {
        const s = end ?? selected ?? today;
        return { y: s.y, m: s.m };
    });
    const [focus, setFocus] = React.useState<Ymd>(selected ?? today);
    const grid = React.useRef<HTMLDivElement>(null);

    // Monday-first weeks (en-GB and tr-TR).
    const first = new Date(Date.UTC(view.y, view.m, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
    const cells: (Ymd | null)[] = [
        ...Array.from({ length: offset }, () => null),
        ...Array.from({ length: days }, (_, i) => ({
            y: view.y,
            m: view.m,
            d: i + 1,
        })),
    ];
    const weekdays = Array.from({ length: 7 }, (_, i) =>
        new Intl.DateTimeFormat(locale, {
            weekday: 'short',
            timeZone: 'UTC',
        }).format(new Date(Date.UTC(2024, 0, 1 + i))),
    );
    const title = new Intl.DateTimeFormat(locale, {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(first);
    const disabled = (d: Ymd) =>
        (!!min && cmp(d, min) < 0) || (!!max && cmp(d, max) > 0);
    const between = (d: Ymd) =>
        !!selected && !!end && cmp(d, selected) > 0 && cmp(d, end) < 0;
    const shift = (months: number) =>
        setView((v) => {
            const dt = new Date(Date.UTC(v.y, v.m + months, 1));
            return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() };
        });

    const move = (days: number) => {
        const dt = new Date(Date.UTC(focus.y, focus.m, focus.d + days));
        const next = {
            y: dt.getUTCFullYear(),
            m: dt.getUTCMonth(),
            d: dt.getUTCDate(),
        };
        setFocus(next);
        setView({ y: next.y, m: next.m });
        requestAnimationFrame(() =>
            grid.current
                ?.querySelector<HTMLButtonElement>(`[data-day="${fmt(next)}"]`)
                ?.focus(),
        );
    };

    return (
        <div className="w-64 select-none">
            <div className="mb-2 flex items-center justify-between">
                <button
                    type="button"
                    aria-label={t('common.previousMonth')}
                    onClick={() => shift(-1)}
                    className="flex size-7 items-center justify-center rounded-md hover:bg-accent"
                >
                    <ChevronLeft className="size-4" />
                </button>
                <span className="text-sm font-medium capitalize">{title}</span>
                <button
                    type="button"
                    aria-label={t('common.nextMonth')}
                    onClick={() => shift(1)}
                    className="flex size-7 items-center justify-center rounded-md hover:bg-accent"
                >
                    <ChevronRight className="size-4" />
                </button>
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] text-muted-foreground">
                {weekdays.map((w) => (
                    <span key={w} className="py-1 capitalize">
                        {w}
                    </span>
                ))}
            </div>
            <div
                ref={grid}
                role="grid"
                className="grid grid-cols-7 gap-0.5"
                onKeyDown={(e) => {
                    const k = {
                        ArrowLeft: -1,
                        ArrowRight: 1,
                        ArrowUp: -7,
                        ArrowDown: 7,
                    }[e.key];
                    if (k) {
                        e.preventDefault();
                        move(k);
                    }
                }}
            >
                {cells.map((c, i) =>
                    c ? (
                        <button
                            key={fmt(c)}
                            type="button"
                            data-day={fmt(c)}
                            tabIndex={same(c, focus) ? 0 : -1}
                            disabled={disabled(c)}
                            aria-pressed={
                                same(c, selected) ||
                                same(c, end ?? null) ||
                                between(c)
                            }
                            onClick={() => onSelect(c)}
                            className={cn(
                                'flex h-8 items-center justify-center rounded-md text-sm tabular-nums transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30',
                                same(c, today) && 'font-semibold text-primary',
                                between(c) &&
                                    'rounded-none bg-primary/10 text-foreground',
                                (same(c, selected) || same(c, end ?? null)) &&
                                    'bg-primary text-primary-foreground hover:bg-primary',
                            )}
                        >
                            {c.d}
                        </button>
                    ) : (
                        <span key={`e${i}`} />
                    ),
                )}
            </div>
        </div>
    );
}

/**
 * A range of days on one calendar: the first press starts a range, the
 * second ends it (in either order).
 */
function RangeCalendar({
    from,
    to,
    max,
    onChange,
}: {
    from: string;
    to: string;
    max?: string;
    onChange: (from: string, to: string) => void;
}) {
    const [start, setStart] = React.useState<Ymd | null>(null);
    return (
        <Calendar
            selected={start ?? parse(from)}
            end={start ? null : parse(to)}
            max={parse(max)}
            onSelect={(d) => {
                if (!start) {
                    setStart(d);
                    return;
                }
                const [a, b] = cmp(d, start) < 0 ? [d, start] : [start, d];
                setStart(null);
                onChange(fmt(a), fmt(b));
            }}
        />
    );
}

const triggerClass =
    'flex h-8 w-full items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 text-left text-sm transition-colors outline-none hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30';

/** Date field (YYYY-MM-DD), submitted under `name`. */
function DatePicker({
    name,
    value,
    defaultValue,
    onValueChange,
    min,
    max,
    id,
    className,
    disabled,
    placeholder,
}: {
    name?: string;
    value?: string;
    defaultValue?: string;
    onValueChange?: (v: string) => void;
    min?: string;
    max?: string;
    id?: string;
    className?: string;
    disabled?: boolean;
    placeholder?: string;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const today = useToday();
    const [open, setOpen] = React.useState(false);
    const [inner, setInner] = React.useState(defaultValue ?? '');
    const current = value ?? inner;
    const sel = parse(current);
    const set = (v: string) => {
        if (value === undefined) setInner(v);
        onValueChange?.(v);
    };
    const label = sel
        ? new Intl.DateTimeFormat(locale, {
              dateStyle: 'medium',
              timeZone: 'UTC',
          }).format(new Date(Date.UTC(sel.y, sel.m, sel.d)))
        : (placeholder ?? t('common.selectDate'));
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    id={id}
                    disabled={disabled}
                    className={cn(triggerClass, className)}
                >
                    <CalendarDays className="size-4 text-muted-foreground" />
                    <span
                        className={cn(
                            'truncate',
                            !sel && 'text-muted-foreground',
                        )}
                    >
                        {label}
                    </span>
                </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto">
                <Calendar
                    selected={sel}
                    min={parse(min)}
                    max={parse(max)}
                    onSelect={(d) => {
                        set(fmt(d));
                        setOpen(false);
                    }}
                />
                <div className="mt-2 flex justify-between border-t pt-2">
                    <button
                        type="button"
                        className="text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => {
                            set('');
                            setOpen(false);
                        }}
                    >
                        {t('common.clear')}
                    </button>
                    <button
                        type="button"
                        className="text-xs font-medium text-primary"
                        onClick={() => {
                            set(fmt(today));
                            setOpen(false);
                        }}
                    >
                        {t('common.today')}
                    </button>
                </div>
            </PopoverContent>
            {name && <input type="hidden" name={name} value={current} />}
        </Popover>
    );
}

/**
 * Date and time field. The value has the datetime-local shape
 * (YYYY-MM-DDTHH:mm), submitted under `name`, and is a wall-clock time in
 * the user's time zone (the profile's), which the popover names. Convert it
 * with `zonedToUtc`/`utcToZoned` and `useDisplayPrefs().timeZone`, never
 * with `new Date(value)`: that reads it in the browser's zone. Times before
 * `min` (same shape) cannot be picked.
 */
function DateTimePicker({
    name,
    value,
    defaultValue,
    onValueChange,
    min,
    id,
    className,
    disabled,
    minuteStep = 5,
}: {
    name?: string;
    value?: string;
    defaultValue?: string;
    onValueChange?: (v: string) => void;
    min?: string;
    id?: string;
    className?: string;
    disabled?: boolean;
    minuteStep?: number;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const prefs = useDisplayPrefs();
    const today = useToday();
    const [open, setOpen] = React.useState(false);
    const [inner, setInner] = React.useState(defaultValue ?? '');
    const current = value ?? inner;
    const sel = parse(current);
    const time = /T(\d{2}):(\d{2})/.exec(current);
    const hh = time ? +time[1]! : 9;
    const mm = time ? +time[2]! : 0;
    const set = (d: Ymd | null, h: number, m: number) => {
        const day = d ?? sel ?? today;
        let v = `${fmt(day)}T${pad(h)}:${pad(m)}`;
        // The earliest day starts at the earliest time.
        if (min && v < min) v = nextStep(min, minuteStep);
        if (value === undefined) setInner(v);
        onValueChange?.(v);
    };
    const label = sel
        ? new Intl.DateTimeFormat(locale, {
              dateStyle: 'medium',
              timeStyle: 'short',
              hour12: prefs.timeFormat === '12h',
              timeZone: 'UTC',
          }).format(new Date(Date.UTC(sel.y, sel.m, sel.d, hh, mm)))
        : t('common.selectDate');
    const day = fmt(sel ?? today);
    const tooEarly = (h: number, m: number) =>
        !!min && `${day}T${pad(h)}:${pad(m)}` < min.slice(0, 16);
    const hours = Array.from({ length: 24 }, (_, i) => i);
    const minutes = [
        ...new Set([
            ...Array.from(
                { length: Math.ceil(60 / minuteStep) },
                (_, i) => i * minuteStep,
            ),
            mm,
        ]),
    ].sort((a, b) => a - b);
    const hourLabel = (h: number) =>
        prefs.timeFormat === '12h'
            ? new Intl.DateTimeFormat('en-US', {
                  hour: 'numeric',
                  hour12: true,
                  timeZone: 'UTC',
              }).format(Date.UTC(2024, 0, 1, h))
            : pad(h);
    const column = (
        label: string,
        values: number[],
        now: number,
        pick: (n: number) => void,
        off: (n: number) => boolean,
        text: (n: number) => string = pad,
    ) => (
        <div
            role="group"
            aria-label={label}
            className="flex h-64 min-w-12 flex-col overflow-y-auto rounded-md border p-0.5"
        >
            {values.map((n) => (
                <button
                    key={n}
                    type="button"
                    disabled={off(n)}
                    aria-pressed={n === now}
                    onClick={() => pick(n)}
                    ref={(el) => {
                        // Only the column moves; scrollIntoView would
                        // move the page with it.
                        const box = el?.parentElement;
                        if (el && box && n === now)
                            box.scrollTop =
                                el.offsetTop -
                                box.offsetTop -
                                (box.clientHeight - el.offsetHeight) / 2;
                    }}
                    className={cn(
                        'shrink-0 rounded px-1.5 py-1 text-sm whitespace-nowrap tabular-nums hover:bg-accent disabled:pointer-events-none disabled:opacity-30',
                        n === now &&
                            'bg-primary text-primary-foreground hover:bg-primary',
                    )}
                >
                    {text(n)}
                </button>
            ))}
        </div>
    );
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    id={id}
                    disabled={disabled}
                    className={cn(triggerClass, className)}
                >
                    <Clock className="size-4 text-muted-foreground" />
                    <span
                        className={cn(
                            'truncate',
                            !sel && 'text-muted-foreground',
                        )}
                    >
                        {label}
                    </span>
                </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto">
                <div className="flex gap-3">
                    <Calendar
                        selected={sel}
                        min={parse(min)}
                        onSelect={(d) => set(d, hh, mm)}
                    />
                    <div className="flex gap-1">
                        {column(
                            t('common.hour'),
                            hours,
                            hh,
                            (h) => set(null, h, mm),
                            (h) => tooEarly(h, 59),
                            hourLabel,
                        )}
                        {column(
                            t('common.minute'),
                            minutes,
                            mm,
                            (m) => set(null, hh, m),
                            (m) => tooEarly(hh, m),
                        )}
                    </div>
                </div>
                <p
                    className="mt-2 flex items-center gap-1.5 border-t pt-2 text-xs text-muted-foreground"
                    data-testid="date-zone"
                >
                    <Globe className="size-3.5" />
                    {t('common.timeZone', {
                        zone: zoneLabel(
                            zonedToUtc(current, prefs.timeZone) ?? new Date(),
                            prefs.timeZone,
                        ),
                    })}
                </p>
            </PopoverContent>
            {name && <input type="hidden" name={name} value={current} />}
        </Popover>
    );
}

export { RangeCalendar, Calendar, DatePicker, DateTimePicker };
