import { RNHostView } from '@expo/ui';
import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Clock,
    Globe,
    Minus,
    Plus,
    type LucideIcon,
} from 'lucide-react-native';
import {
    useImperativeHandle,
    useRef,
    useState,
    type ComponentRef,
    type ReactNode,
    type Ref,
} from 'react';
import { Pressable, Text, View } from 'react-native';

import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';

import { SheetButton } from '../kit/button';
import { FilterChip } from '../kit/chips';
import type { FieldHandle } from '../kit/form-errors';
import { useReveal } from '../kit/reveal';
import { NativeSheet } from '../kit/sheet';
import { SheetText } from '../kit/sheet-parts';
import { FieldError, FieldFrame, fieldBox } from '../kit/text-field';
import { MAX_FONT_SCALE, systemType } from '../kit/type';

import { useTimeZone } from './use-time-zone';
import {
    addDays,
    compareDays,
    formatIn,
    fromWall,
    monthGrid,
    monthTitle,
    offsetMinutes,
    safeTimeZone,
    timeLabel,
    toWall,
    weekdays,
    zoneLabel,
    type Wall,
} from './zoned';

export type DatePreset = { key: string; label: string; at: Date };

export type DateTimeFieldProps = {
    label: string;
    /** An ISO instant, or null while nothing is chosen. */
    value: string | null;
    onChange: (iso: string | null) => void;
    optional?: boolean;
    /** Only a day is chosen; the value is its midnight in the person's zone. */
    dateOnly?: boolean;
    /** Nothing earlier can be chosen (a start in the past). */
    min?: Date;
    /** Quick choices above the calendar ("Tomorrow 09:00"). */
    presets?: DatePreset[];
    error?: string | null;
    hint?: string;
    /** The zone whose clock is picked; the person's own when left out. */
    zone?: string;
    onEdited?: () => void;
    ref?: Ref<FieldHandle>;
    testID?: string;
};

/**
 * A date with a time, chosen in a sheet with a calendar and a clock; no
 * typing. The value is an ISO instant. Days and hours are those of the
 * person's own time zone, which the field names under the value; when the
 * phone is in another zone the sheet also says what its clock will show.
 *
 * For React Native content. In a native `Form` use `FormDateTimeField`.
 */
export function DateTimeField({
    label,
    value,
    onChange,
    optional,
    dateOnly,
    min,
    presets,
    error,
    hint,
    zone: given,
    onEdited,
    ref,
    testID,
}: DateTimeFieldProps) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const tz = useTimeZone();
    const zone = given ? safeTimeZone(given) : tz.zone;
    const [open, setOpen] = useState(false);
    const box = useRef<ComponentRef<typeof View>>(null);
    const reveal = useReveal();
    useImperativeHandle(
        ref,
        () => ({
            // A native form cannot be scrolled to a row: open the picker,
            // which repeats the message.
            focus: () => (reveal ? reveal(box) : setOpen(true)),
        }),
        [reveal],
    );
    const shown = value
        ? formatIn(value, zone, intl, dateOnly ? DAY : undefined)
        : '';
    return (
        <View ref={box} collapsable={false}>
            <FieldFrame
                label={label}
                optional={optional}
                error={error}
                hint={
                    hint ??
                    (value && !dateOnly
                        ? zoneLabel(new Date(value), zone, intl)
                        : undefined)
                }
                errorTestID={testID ? `${testID}-error` : undefined}
            >
                <Pressable
                    testID={testID}
                    role="button"
                    accessibilityLabel={`${label}, ${
                        shown || t('ui.date.choose')
                    }`}
                    accessibilityHint={error ?? undefined}
                    accessibilityState={{ expanded: open }}
                    onPress={() => setOpen(true)}
                    style={[
                        fieldBox(colors, {
                            focused: open,
                            error: Boolean(error),
                        }),
                        {
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            minHeight: 46,
                            paddingHorizontal: spacing.md,
                            paddingVertical: 10,
                        },
                    ]}
                >
                    <CalendarDays
                        size={18}
                        color={error ? colors.danger : colors.primary}
                    />
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.body,
                            {
                                flex: 1,
                                color: shown ? colors.text : colors.placeholder,
                            },
                        ]}
                    >
                        {shown || t('ui.date.choose')}
                    </Text>
                    <ChevronRight size={18} color={colors.textMuted} />
                </Pressable>
            </FieldFrame>
            {open ? (
                <DateTimeSheet
                    title={label}
                    value={value}
                    zone={zone}
                    device={tz.device}
                    dateOnly={dateOnly}
                    min={min}
                    presets={presets}
                    error={error}
                    onClose={() => setOpen(false)}
                    onRemove={
                        optional && value
                            ? () => {
                                  onEdited?.();
                                  onChange(null);
                                  setOpen(false);
                              }
                            : undefined
                    }
                    onDone={(iso) => {
                        onEdited?.();
                        onChange(iso);
                        setOpen(false);
                    }}
                    testID={testID ? `${testID}-sheet` : undefined}
                />
            ) : null}
        </View>
    );
}

/** `DateTimeField` as a row of a native `FormSection`. */
export function FormDateTimeField(props: DateTimeFieldProps) {
    return (
        <RNHostView matchContents={{ vertical: true }}>
            <View style={{ paddingVertical: 4 }}>
                <DateTimeField {...props} />
            </View>
        </RNHostView>
    );
}

/** A day without its time. */
const DAY: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
};

/** The next full hour, the picker's start when nothing is chosen. */
function nextHour(from: Date): Date {
    return new Date(
        Math.ceil((from.getTime() + 60_000) / 3_600_000) * 3_600_000,
    );
}

function DateTimeSheet({
    title,
    value,
    zone,
    device,
    dateOnly,
    min,
    presets,
    error,
    onClose,
    onRemove,
    onDone,
    testID,
}: {
    title: string;
    value: string | null;
    zone: string;
    device: string;
    dateOnly?: boolean;
    min?: Date;
    presets?: DatePreset[];
    error?: string | null;
    onClose: () => void;
    onRemove?: () => void;
    onDone: (iso: string) => void;
    testID?: string;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const haptics = useHaptics();
    const [now] = useState(() => new Date());
    const [wall, setWall] = useState<Wall>(() => {
        const at = value ? new Date(value) : null;
        const start = at && !Number.isNaN(at.getTime()) ? at : null;
        return toWall(start ?? nextHour(min && min > now ? min : now), zone);
    });
    const [month, setMonth] = useState({ year: wall.year, month: wall.month });
    const [pane, setPane] = useState<'date' | 'time'>('date');
    const at = fromWall(
        dateOnly ? { ...wall, hour: 0, minute: 0 } : wall,
        zone,
    );
    const early = Boolean(min && at < min);
    const pick = (next: Wall) => {
        haptics.selection();
        setWall(next);
    };
    const elsewhere = offsetMinutes(at, device) !== offsetMinutes(at, zone);

    return (
        <NativeSheet
            visible
            onClose={onClose}
            title={title}
            testID={testID}
            action={{
                testID: 'date-done',
                label: t('common.done'),
                disabled: early,
                onPress: () => onDone(at.toISOString()),
            }}
        >
            {error ? <FieldError>{error}</FieldError> : null}
            {presets?.length ? (
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                    }}
                >
                    {presets.map((p) => (
                        <FilterChip
                            key={p.key}
                            testID={`date-preset-${p.key}`}
                            label={p.label}
                            selected={at.getTime() === p.at.getTime()}
                            onPress={() => {
                                const w = toWall(p.at, zone);
                                pick(w);
                                setMonth({ year: w.year, month: w.month });
                            }}
                        />
                    ))}
                </View>
            ) : null}
            {dateOnly ? null : (
                <View
                    style={{ flexDirection: 'row', gap: spacing.sm }}
                    role="tablist"
                >
                    <PaneTab
                        testID="date-tab-date"
                        icon={CalendarDays}
                        label={t('ui.date.date')}
                        value={formatIn(at, zone, intl, {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                        })}
                        selected={pane === 'date'}
                        onPress={() => setPane('date')}
                        grow={3}
                    />
                    <PaneTab
                        testID="date-tab-time"
                        icon={Clock}
                        label={t('ui.date.time')}
                        value={timeLabel(wall)}
                        selected={pane === 'time'}
                        onPress={() => setPane('time')}
                        grow={2}
                    />
                </View>
            )}
            <View
                style={{
                    minHeight: 330,
                    borderRadius: 16,
                    padding: spacing.sm,
                    backgroundColor: colors.sheetCard,
                }}
            >
                {pane === 'date' ? (
                    <Calendar
                        month={month}
                        onMonth={setMonth}
                        selected={wall}
                        today={toWall(now, zone)}
                        min={min ? toWall(min, zone) : undefined}
                        onPick={(d) => pick({ ...wall, ...d })}
                    />
                ) : (
                    <ClockPane
                        value={wall}
                        onPick={pick}
                        allowed={(w) => {
                            if (!min) return true;
                            const end = fromWall({ ...w, minute: 59 }, zone);
                            return end >= min;
                        }}
                    />
                )}
            </View>
            {early && !error ? (
                <FieldError testID="date-past">{t('ui.date.past')}</FieldError>
            ) : null}
            <View accessible style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ paddingTop: 2 }}>
                    <Globe color={colors.textMuted} size={16} />
                </View>
                <View style={{ flex: 1 }}>
                    <SheetText kind="note" testID="date-zone">
                        {t('ui.date.zone', { zone: zoneLabel(at, zone, intl) })}
                    </SheetText>
                    {elsewhere && !dateOnly ? (
                        <SheetText kind="note" testID="date-device-zone">
                            {t('ui.date.deviceZone', {
                                time: formatIn(at, device, intl, {
                                    weekday: 'short',
                                    day: 'numeric',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                }),
                                zone: zoneLabel(at, device, intl),
                            })}
                        </SheetText>
                    ) : null}
                </View>
            </View>
            {onRemove ? (
                <SheetButton
                    testID="date-remove"
                    plain
                    destructive
                    label={t('ui.date.remove')}
                    onPress={onRemove}
                />
            ) : null}
        </NativeSheet>
    );
}

/** The chosen day or time; a tap shows its calendar or clock. */
function PaneTab({
    icon: Icon,
    label,
    value,
    selected,
    onPress,
    grow,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    value: string;
    selected: boolean;
    onPress: () => void;
    grow: number;
    testID: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="tab"
            accessibilityLabel={`${label}, ${value}`}
            accessibilityState={{ selected }}
            onPress={onPress}
            style={{
                flexGrow: grow,
                flexBasis: 0,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                minHeight: 52,
                paddingHorizontal: spacing.md,
                borderRadius: 12,
                borderWidth: 2,
                borderColor: selected ? colors.primary : 'transparent',
                backgroundColor: selected
                    ? colors.primarySoft
                    : colors.sheetCard,
            }}
        >
            <Icon
                size={18}
                color={selected ? colors.onPrimarySoft : colors.textMuted}
            />
            <View style={{ flex: 1 }}>
                <Text
                    maxFontSizeMultiplier={1.2}
                    style={[
                        systemType.caption,
                        {
                            color: selected
                                ? colors.onPrimarySoft
                                : colors.textMuted,
                        },
                    ]}
                >
                    {label}
                </Text>
                <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    maxFontSizeMultiplier={1.2}
                    style={[
                        systemType.headline,
                        {
                            color: selected
                                ? colors.onPrimarySoft
                                : colors.text,
                            fontVariant: ['tabular-nums'],
                        },
                    ]}
                >
                    {value}
                </Text>
            </View>
        </Pressable>
    );
}

/** One round cell of the calendar or the clock. */
function Cell({
    label,
    a11y,
    selected,
    marked,
    disabled,
    onPress,
    testID,
}: {
    label: string;
    a11y?: string;
    selected?: boolean;
    /** Today. */
    marked?: boolean;
    disabled?: boolean;
    onPress: () => void;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={a11y ?? label}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={onPress}
            style={{
                flex: 1,
                height: 44,
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            <View
                style={{
                    minWidth: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: marked && !selected ? 1.5 : 0,
                    borderColor: colors.primary,
                    backgroundColor: selected ? colors.primary : 'transparent',
                }}
            >
                <Text
                    maxFontSizeMultiplier={1.2}
                    style={[
                        systemType.callout,
                        {
                            color: selected
                                ? colors.onPrimary
                                : marked
                                  ? colors.primary
                                  : colors.text,
                            opacity: disabled ? 0.35 : 1,
                            fontWeight: selected || marked ? '600' : '400',
                            fontVariant: ['tabular-nums'],
                        },
                    ]}
                >
                    {label}
                </Text>
            </View>
        </Pressable>
    );
}

function Calendar({
    month,
    onMonth,
    selected,
    today,
    min,
    onPick,
}: {
    month: { year: number; month: number };
    onMonth: (m: { year: number; month: number }) => void;
    selected: Wall;
    today: Wall;
    min?: Wall;
    onPick: (d: Pick<Wall, 'year' | 'month' | 'day'>) => void;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const move = (by: number) => {
        const d = new Date(Date.UTC(month.year, month.month - 1 + by, 1));
        onMonth({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 });
    };
    // The last day of the month before: nothing to choose there.
    const before = addDays({ ...month, day: 1, hour: 0, minute: 0 }, -1);
    const blocked = Boolean(min && compareDays(before, min) < 0);
    const full = (day: number) =>
        new Intl.DateTimeFormat(intl, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            timeZone: 'UTC',
        }).format(new Date(Date.UTC(month.year, month.month - 1, day)));
    return (
        <View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Step
                    testID="date-prev-month"
                    icon={ChevronLeft}
                    label={t('ui.date.prevMonth')}
                    disabled={blocked}
                    onPress={() => move(-1)}
                />
                <Text
                    testID="date-month"
                    role="heading"
                    accessibilityLiveRegion="polite"
                    maxFontSizeMultiplier={1.3}
                    style={[
                        systemType.headline,
                        { flex: 1, textAlign: 'center', color: colors.text },
                    ]}
                >
                    {monthTitle(month.year, month.month, intl)}
                </Text>
                <Step
                    testID="date-next-month"
                    icon={ChevronRight}
                    label={t('ui.date.nextMonth')}
                    onPress={() => move(1)}
                />
            </View>
            <Week>
                {weekdays(intl).map((d) => (
                    <Text
                        key={d.long}
                        accessibilityLabel={d.long}
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.1}
                        style={[
                            systemType.caption,
                            {
                                flex: 1,
                                textAlign: 'center',
                                color: colors.textMuted,
                                paddingVertical: 4,
                            },
                        ]}
                    >
                        {d.short}
                    </Text>
                ))}
            </Week>
            {monthGrid(month.year, month.month).map((week, w) => (
                <Week key={w}>
                    {week.map((day, i) => {
                        if (!day) return <View key={i} style={{ flex: 1 }} />;
                        const d: Wall = { ...month, day, hour: 0, minute: 0 };
                        return (
                            <Cell
                                key={i}
                                testID={`date-day-${day}`}
                                label={String(day)}
                                a11y={full(day)}
                                selected={compareDays(d, selected) === 0}
                                marked={compareDays(d, today) === 0}
                                disabled={Boolean(
                                    min && compareDays(d, min) < 0,
                                )}
                                onPress={() => onPick({ ...month, day })}
                            />
                        );
                    })}
                </Week>
            ))}
        </View>
    );
}

const HOURS = [0, 6, 12, 18];
const MINUTES = [0, 30];

/** Hours and five-minute steps to tap; any minute with the two buttons. */
function ClockPane({
    value,
    onPick,
    allowed,
}: {
    value: Wall;
    onPick: (w: Wall) => void;
    /** Whether this hour still has a moment to choose. */
    allowed: (w: Wall) => boolean;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const two = (n: number) => String(n).padStart(2, '0');
    const title = (text: string) => (
        <Text
            role="heading"
            maxFontSizeMultiplier={1.3}
            style={[
                systemType.subhead,
                {
                    flex: 1,
                    color: colors.text,
                    fontWeight: '600',
                    paddingHorizontal: 8,
                },
            ]}
        >
            {text}
        </Text>
    );
    return (
        <View>
            <View style={{ paddingVertical: 6, flexDirection: 'row' }}>
                {title(t('ui.date.hour'))}
            </View>
            {HOURS.map((from) => (
                <Week key={from}>
                    {Array.from({ length: 6 }, (_, i) => from + i).map((h) => (
                        <Cell
                            key={h}
                            testID={`date-hour-${h}`}
                            label={two(h)}
                            a11y={`${t('ui.date.hour')} ${h}`}
                            selected={h === value.hour}
                            disabled={!allowed({ ...value, hour: h })}
                            onPress={() => onPick({ ...value, hour: h })}
                        />
                    ))}
                </Week>
            ))}
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    marginTop: 4,
                }}
            >
                {title(t('ui.date.minute'))}
                <Step
                    testID="date-minute-down"
                    icon={Minus}
                    label={t('ui.date.minuteDown')}
                    disabled={value.minute === 0}
                    onPress={() =>
                        onPick({ ...value, minute: value.minute - 1 })
                    }
                />
                <Text
                    maxFontSizeMultiplier={1.3}
                    style={[
                        systemType.headline,
                        {
                            minWidth: 28,
                            textAlign: 'center',
                            color: colors.text,
                            fontVariant: ['tabular-nums'],
                        },
                    ]}
                >
                    {two(value.minute)}
                </Text>
                <Step
                    testID="date-minute-up"
                    icon={Plus}
                    label={t('ui.date.minuteUp')}
                    disabled={value.minute === 59}
                    onPress={() =>
                        onPick({ ...value, minute: value.minute + 1 })
                    }
                />
            </View>
            {MINUTES.map((from) => (
                <Week key={from}>
                    {Array.from({ length: 6 }, (_, i) => from + i * 5).map(
                        (m) => (
                            <Cell
                                key={m}
                                testID={`date-minute-${m}`}
                                label={two(m)}
                                a11y={`${t('ui.date.minute')} ${m}`}
                                selected={m === value.minute}
                                onPress={() => onPick({ ...value, minute: m })}
                            />
                        ),
                    )}
                </Week>
            ))}
        </View>
    );
}

function Week({ children }: { children: ReactNode }) {
    return <View style={{ flexDirection: 'row' }}>{children}</View>;
}

function Step({
    icon: Icon,
    label,
    disabled,
    onPress,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    disabled?: boolean;
    onPress: () => void;
    testID: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: disabled ? 0.35 : 1,
                backgroundColor: pressed ? colors.primarySoft : 'transparent',
            })}
        >
            <Icon color={colors.primary} size={20} />
        </Pressable>
    );
}
