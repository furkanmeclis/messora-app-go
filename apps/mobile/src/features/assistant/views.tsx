import { useRouter } from 'expo-router';
import {
    ArrowDown,
    ArrowUp,
    ChartColumn,
    ChevronLeft,
    ChevronRight,
    Download,
    Table2,
    type LucideIcon,
} from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import {
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
    type LayoutChangeEvent,
    type TextStyle,
} from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { touchSlop } from '@/design/tokens';
import { seriesColor, seriesDash } from '@/features/campaigns/compare-series';
import { useI18n } from '@/i18n/i18n';
import { fold } from '@/i18n/text';
import { routeForPath } from '@/navigation/deep-links';
import { MAX_FONT_SCALE, SheetButton, systemType, useToast } from '@/ui/kit';

import { ChartPicture, sharePicture } from './chart-picture';
import { valueWord } from './facts';
import {
    chartTable,
    formatValue,
    isFigure,
    nextSort,
    PAGE_SIZE,
    recordHref,
    viewRows,
    type AssistantChart,
    type AssistantTable,
    type Sort,
    type ViewFormat,
} from './view';

/** Values of charts and tables in the app's language, on this phone's clock. */
function useViewFormat(): ViewFormat {
    const { t, intl } = useI18n();
    return useMemo(() => {
        const number = (v: number, o: Intl.NumberFormatOptions = {}) =>
            new Intl.NumberFormat(intl, o).format(v);
        const date = (iso: string, o: Intl.DateTimeFormatOptions) =>
            new Intl.DateTimeFormat(intl, o).format(new Date(iso));
        return {
            number: (v) => number(v),
            percent: (v) =>
                number(v, { style: 'percent', maximumFractionDigits: 1 }),
            amount: (v, currency) =>
                `${number(v, { maximumFractionDigits: 4 })}${currency ? ` ${currency}` : ''}`,
            date: (iso, wholeDay) =>
                date(iso, {
                    dateStyle: 'medium',
                    ...(wholeDay ? { timeZone: 'UTC' } : {}),
                }),
            dateTime: (iso) =>
                date(iso, { dateStyle: 'medium', timeStyle: 'short' }),
            yes: t('common.yes'),
            no: t('common.no'),
            word: (v) => valueWord(t, v),
        };
    }, [t, intl]);
}

function Words({
    children,
    role = 'footnote',
    muted,
    style,
    lines,
}: {
    children: ReactNode;
    role?: keyof typeof systemType;
    muted?: boolean;
    style?: TextStyle;
    lines?: number;
}) {
    const { colors } = useTheme();
    return (
        <Text
            numberOfLines={lines}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                systemType[role],
                { color: muted ? colors.textMuted : colors.text },
                style,
            ]}
        >
            {children}
        </Text>
    );
}

/** A small icon button of a view. */
function ViewButton({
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
    testID?: string;
}) {
    const { colors } = useTheme();
    const color = disabled ? colors.textMuted : colors.primary;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                minHeight: 44,
                minWidth: 44,
                opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
            })}
        >
            <Icon color={color} size={18} />
        </Pressable>
    );
}

/** The frame of a chart or a table. */
function ViewCard({
    title,
    description,
    partial,
    children,
    testID,
    actions,
}: {
    title: string;
    description?: string;
    partial: boolean;
    children: ReactNode;
    testID: string;
    /** Small buttons beside the title. */
    actions?: ReactNode;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    return (
        <View
            testID={testID}
            style={{
                gap: spacing.md,
                padding: spacing.lg,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 18,
                backgroundColor: colors.surface,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'flex-start',
                    gap: spacing.sm,
                }}
            >
                <View style={{ flex: 1, minWidth: 140, gap: 2 }}>
                    <Words role="bodyStrong">{title}</Words>
                    {description ? <Words muted>{description}</Words> : null}
                </View>
                {actions}
            </View>
            {children}
            {partial ? (
                <Words muted>{t('assistant.view.partial')}</Words>
            ) : null}
        </View>
    );
}

// ── Table ────────────────────────────────────────────────────────────────

const ROOM = 8;

/** Rows to sort, search and page; wide tables scroll sideways. */
export function TableView({ table }: { table: AssistantTable }) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const router = useRouter();
    const f = useViewFormat();
    const [q, setQ] = useState('');
    const [sort, setSort] = useState<Sort | null>(null);
    const [page, setPage] = useState(1);
    const rows = useMemo(() => {
        const collator = new Intl.Collator(intl, {
            numeric: true,
            sensitivity: 'base',
        });
        return viewRows(table, f, {
            q,
            sort,
            fold,
            compare: (a, b) => collator.compare(a, b),
        });
    }, [table, f, q, sort, intl]);
    const widths = useMemo(
        () =>
            table.columns.map((c, i) =>
                Math.min(
                    220,
                    Math.max(
                        88,
                        c.label.length * ROOM + 44,
                        ...table.rows.map(
                            (r) =>
                                formatValue(f, r.cells[i], c.kind, c.currency)
                                    .length *
                                    ROOM +
                                24,
                        ),
                    ),
                ),
            ),
        [table, f],
    );
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const at = Math.min(page, pages);
    const shown = rows.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE);
    const open = (href: string | undefined) => {
        const path = recordHref(href);
        if (!path) return undefined;
        // The app's own extension page is not among the panel's links.
        const to = path.startsWith('/market/')
            ? { href: path, native: true }
            : routeForPath(path);
        return to.native ? () => router.push(to.href as never) : undefined;
    };
    const align = (i: number): TextStyle => ({
        textAlign: isFigure(table.columns[i]!.kind) ? 'right' : 'left',
    });
    return (
        <View testID="assistant-table" style={{ gap: spacing.sm }}>
            {table.rows.length > 5 ? (
                <TextInput
                    testID="assistant-table-search"
                    value={q}
                    onChangeText={(v) => {
                        setQ(v);
                        setPage(1);
                    }}
                    placeholder={t('assistant.view.search')}
                    placeholderTextColor={colors.textMuted}
                    accessibilityLabel={t('assistant.view.search')}
                    maxLength={100}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    selectionColor={colors.primary}
                    cursorColor={colors.primary}
                    style={[
                        systemType.subhead,
                        {
                            minHeight: 44,
                            color: colors.text,
                            backgroundColor: colors.surfaceSunken,
                            borderRadius: 12,
                            paddingHorizontal: 12,
                        },
                    ]}
                />
            ) : null}
            <ScrollView
                horizontal
                nestedScrollEnabled
                style={{
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 12,
                }}
            >
                <View>
                    <View
                        style={{
                            flexDirection: 'row',
                            backgroundColor: colors.surfaceSunken,
                        }}
                    >
                        {table.columns.map((c, i) => {
                            const on = sort?.column === i;
                            const Icon = on && sort.desc ? ArrowDown : ArrowUp;
                            const order = on
                                ? t(
                                      sort.desc
                                          ? 'assistant.view.descending'
                                          : 'assistant.view.ascending',
                                  )
                                : '';
                            return (
                                <Pressable
                                    key={i}
                                    testID={`assistant-table-sort-${i}`}
                                    role="button"
                                    accessibilityLabel={[
                                        t('assistant.view.sort', {
                                            column: c.label,
                                        }),
                                        order,
                                    ]
                                        .filter(Boolean)
                                        .join(', ')}
                                    accessibilityState={{ selected: on }}
                                    onPress={() => {
                                        setSort(nextSort(sort, i));
                                        setPage(1);
                                    }}
                                    style={{
                                        width: widths[i],
                                        minHeight: 44,
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        justifyContent: isFigure(c.kind)
                                            ? 'flex-end'
                                            : 'flex-start',
                                        gap: 4,
                                        paddingHorizontal: 10,
                                    }}
                                >
                                    <Words
                                        lines={2}
                                        style={{
                                            fontWeight: '600',
                                            flexShrink: 1,
                                        }}
                                    >
                                        {c.label}
                                    </Words>
                                    {on ? (
                                        <Icon
                                            color={colors.primary}
                                            size={13}
                                        />
                                    ) : null}
                                </Pressable>
                            );
                        })}
                    </View>
                    {shown.map((r, k) => {
                        const go = open(r.href);
                        const cells = table.columns.map((c, i) =>
                            formatValue(f, r.cells[i], c.kind, c.currency),
                        );
                        return (
                            <Pressable
                                key={k}
                                testID="assistant-table-row"
                                role={go ? 'link' : undefined}
                                accessible
                                accessibilityLabel={table.columns
                                    .map((c, i) => `${c.label}: ${cells[i]}`)
                                    .join(', ')}
                                accessibilityHint={
                                    go ? t('assistant.view.open') : undefined
                                }
                                disabled={!go}
                                onPress={go}
                                style={({ pressed }) => ({
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    minHeight: 44,
                                    borderTopWidth: 1,
                                    borderTopColor: colors.border,
                                    backgroundColor: pressed
                                        ? colors.surfaceSunken
                                        : 'transparent',
                                })}
                            >
                                {cells.map((v, i) => (
                                    <View
                                        key={i}
                                        style={{
                                            width: widths[i],
                                            paddingHorizontal: 10,
                                            paddingVertical: 6,
                                        }}
                                    >
                                        <Words
                                            style={{
                                                ...align(i),
                                                ...(i === 0 && go
                                                    ? {
                                                          color: colors.primary,
                                                          fontWeight: '600',
                                                      }
                                                    : {}),
                                            }}
                                        >
                                            {v}
                                        </Words>
                                    </View>
                                ))}
                            </Pressable>
                        );
                    })}
                    {shown.length === 0 ? (
                        <View style={{ padding: spacing.md }}>
                            <Words muted>{t('assistant.view.noMatch')}</Words>
                        </View>
                    ) : null}
                </View>
            </ScrollView>
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                }}
            >
                <Words muted>
                    {t('assistant.view.rows', { count: rows.length })}
                </Words>
                {pages > 1 ? (
                    <View
                        style={{ flexDirection: 'row', alignItems: 'center' }}
                    >
                        <ViewButton
                            testID="assistant-table-previous"
                            icon={ChevronLeft}
                            label={t('assistant.view.previous')}
                            disabled={at <= 1}
                            onPress={() => setPage(at - 1)}
                        />
                        <Words muted>
                            {t('assistant.view.page', { page: at, pages })}
                        </Words>
                        <ViewButton
                            testID="assistant-table-next"
                            icon={ChevronRight}
                            label={t('assistant.view.next')}
                            disabled={at >= pages}
                            onPress={() => setPage(at + 1)}
                        />
                    </View>
                ) : null}
            </View>
        </View>
    );
}

export function TablePart({ table }: { table: AssistantTable }) {
    return (
        <ViewCard
            testID="assistant-table-card"
            title={table.title}
            description={table.description}
            partial={table.partial}
        >
            <TableView table={table} />
        </ViewCard>
    );
}

// ── Chart ────────────────────────────────────────────────────────────────

/** How many bars a phone shows before the table is the better reading. */
const BARS = 12;
const PLOT = 160;

type Drawn = {
    chart: AssistantChart;
    names: string[];
    value: (v: number | null | undefined) => string;
};

function Swatch({ i, line }: { i: number; line?: boolean }) {
    const { scheme } = useTheme();
    const color = seriesColor(i, scheme);
    if (!line)
        return (
            <View
                style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    flexShrink: 0,
                    backgroundColor: color,
                }}
            />
        );
    return (
        <Svg width={18} height={4}>
            <Line
                x1={0}
                x2={18}
                y1={2}
                y2={2}
                stroke={color}
                strokeWidth={2.5}
                strokeDasharray={seriesDash(i)}
            />
        </Svg>
    );
}

/** The series' names beside their marks. */
function Names({ chart, line }: { chart: AssistantChart; line?: boolean }) {
    const { spacing } = useTheme();
    if (chart.series.length < 2) return null;
    return (
        <View
            style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                columnGap: spacing.md,
                rowGap: 4,
            }}
        >
            {chart.series.map((s, i) => (
                <View
                    key={i}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                    }}
                >
                    <Swatch i={i} line={line} />
                    <Words muted>{s.label}</Words>
                </View>
            ))}
        </View>
    );
}

/** A bar per item, its name above and its value beside it. */
function Bars({ chart, names, value }: Drawn) {
    const { colors, scheme, spacing } = useTheme();
    const stacked = chart.type === 'stacked_bar';
    const shown = names.slice(0, BARS);
    const sum = (i: number) =>
        chart.series.reduce((a, s) => a + (s.values[i] ?? 0), 0);
    const max = Math.max(
        ...shown.map((_, i) =>
            stacked
                ? sum(i)
                : Math.max(
                      ...chart.series.map((s) => Math.abs(s.values[i] ?? 0)),
                  ),
        ),
    );
    const width = (v: number) =>
        `${max > 0 ? (Math.abs(v) / max) * 100 : 0}%` as const;
    return (
        <View style={{ gap: spacing.md }}>
            <Names chart={chart} />
            {shown.map((name, i) => (
                <View
                    key={i}
                    accessible
                    accessibilityLabel={`${name}: ${chart.series
                        .map((s) => `${s.label} ${value(s.values[i])}`)
                        .join(', ')}`}
                    style={{ gap: 4 }}
                >
                    <Words lines={2} style={{ fontWeight: '600' }}>
                        {name}
                    </Words>
                    {stacked ? (
                        <>
                            <View
                                style={{
                                    flexDirection: 'row',
                                    gap: 2,
                                    height: 14,
                                }}
                            >
                                {chart.series.map((s, k) => (
                                    <View
                                        key={k}
                                        style={{
                                            width: width(s.values[i] ?? 0),
                                            flexShrink: 1,
                                            borderRadius: 3,
                                            backgroundColor: seriesColor(
                                                k,
                                                scheme,
                                            ),
                                        }}
                                    />
                                ))}
                            </View>
                            <Words muted>
                                {chart.series
                                    .map((s) => value(s.values[i]))
                                    .join(' · ')}
                            </Words>
                        </>
                    ) : (
                        chart.series.map((s, k) => (
                            <View
                                key={k}
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 8,
                                }}
                            >
                                <View
                                    style={{
                                        flex: 1,
                                        height: 10,
                                        borderRadius: 5,
                                        backgroundColor: colors.surfaceSunken,
                                        overflow: 'hidden',
                                    }}
                                >
                                    <View
                                        style={{
                                            width: width(s.values[i] ?? 0),
                                            height: 10,
                                            borderRadius: 5,
                                            backgroundColor: seriesColor(
                                                k,
                                                scheme,
                                            ),
                                        }}
                                    />
                                </View>
                                <Words
                                    style={{ minWidth: 56, textAlign: 'right' }}
                                >
                                    {value(s.values[i])}
                                </Words>
                            </View>
                        ))
                    )}
                </View>
            ))}
            {names.length > BARS ? <Words muted>…</Words> : null}
        </View>
    );
}

/**
 * Values over time: lines, or columns for a bar chart. The figures above
 * are those of the marked point; a finger or a screen reader picks another.
 */
function Plot({ chart, names, value }: Drawn) {
    const { colors, scheme, spacing } = useTheme();
    const [width, setWidth] = useState(300);
    const [picked, setPicked] = useState(names.length - 1);
    const n = names.length;
    const at = Math.min(picked, n - 1);
    const stacked = chart.type === 'stacked_bar';
    const line = chart.type === 'line';
    const all = chart.series.flatMap((s) => s.values.map((v) => v ?? 0));
    const max = stacked
        ? Math.max(
              ...names.map((_, i) =>
                  chart.series.reduce((a, s) => a + (s.values[i] ?? 0), 0),
              ),
          )
        : Math.max(0, ...all);
    const min = Math.min(0, ...all);
    const y = (v: number) =>
        PLOT - 2 - ((v - min) / (max - min || 1)) * (PLOT - 6);
    const step = width / n;
    const x = (i: number) => (i + 0.5) * step;
    const to = (i: number) => setPicked(Math.max(0, Math.min(n - 1, i)));
    /** A gap in the values is a gap in the line. */
    const path = (values: (number | null)[]) =>
        values
            .map((v, i) =>
                v === null
                    ? ''
                    : `${i > 0 && values[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`,
            )
            .join(' ');
    const bw = Math.max(
        1,
        Math.min(24, (step - 2) / (stacked ? 1 : chart.series.length)),
    );
    const words = chart.series
        .map((s) => `${s.label} ${value(s.values[at])}`)
        .join(', ');
    return (
        <View
            testID="assistant-plot"
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={chart.title}
            accessibilityValue={{ text: `${names[at]}: ${words}` }}
            accessibilityActions={[
                { name: 'increment' },
                { name: 'decrement' },
            ]}
            onAccessibilityAction={(e) =>
                to(at + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
            }
            style={{ gap: spacing.sm }}
        >
            <Words role="subhead" style={{ fontWeight: '600' }}>
                {names[at]}
            </Words>
            {chart.series.map((s, i) => (
                <View
                    key={i}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                    }}
                >
                    <Swatch i={i} line={line} />
                    <Words muted style={{ flex: 1 }}>
                        {s.label}
                    </Words>
                    <Words style={{ fontWeight: '600' }}>
                        {value(s.values[at])}
                    </Words>
                </View>
            ))}
            <View
                onLayout={(e: LayoutChangeEvent) =>
                    setWidth(Math.max(1, e.nativeEvent.layout.width))
                }
                // Taps and drags pick a point; scrolling the chat still wins.
                onStartShouldSetResponder={() => true}
                onResponderTerminationRequest={() => true}
                onResponderGrant={(e) =>
                    to(Math.floor(e.nativeEvent.locationX / step))
                }
                onResponderMove={(e) =>
                    to(Math.floor(e.nativeEvent.locationX / step))
                }
            >
                <Svg width={width} height={PLOT} pointerEvents="none">
                    <Rect
                        x={at * step}
                        y={0}
                        width={Math.max(2, step)}
                        height={PLOT}
                        fill={colors.borderStrong}
                        opacity={0.4}
                    />
                    <Line
                        x1={0}
                        x2={width}
                        y1={y(0)}
                        y2={y(0)}
                        stroke={colors.borderStrong}
                    />
                    {chart.series.map((s, k) => {
                        const color = seriesColor(k, scheme);
                        if (line)
                            return (
                                <G key={k}>
                                    <Path
                                        d={path(s.values)}
                                        stroke={color}
                                        strokeWidth={2}
                                        strokeDasharray={seriesDash(k)}
                                        strokeLinejoin="round"
                                        fill="none"
                                    />
                                    {s.values[at] != null ? (
                                        <Circle
                                            cx={x(at)}
                                            cy={y(s.values[at])}
                                            r={4}
                                            fill={color}
                                            stroke={colors.surface}
                                            strokeWidth={2}
                                        />
                                    ) : null}
                                </G>
                            );
                        return (
                            <G key={k}>
                                {s.values.map((v, i) => {
                                    if (!v) return null;
                                    const under = stacked
                                        ? chart.series
                                              .slice(0, k)
                                              .reduce(
                                                  (a, o) =>
                                                      a + (o.values[i] ?? 0),
                                                  0,
                                              )
                                        : 0;
                                    const top = y(under + v);
                                    const foot = y(under);
                                    return (
                                        <Rect
                                            key={i}
                                            x={
                                                stacked
                                                    ? x(i) - bw / 2
                                                    : x(i) +
                                                      (k -
                                                          chart.series.length /
                                                              2) *
                                                          bw
                                            }
                                            y={Math.min(top, foot)}
                                            width={Math.max(1, bw - 1)}
                                            height={Math.max(
                                                1,
                                                Math.abs(foot - top) -
                                                    (stacked ? 1 : 0),
                                            )}
                                            rx={Math.min(3, bw / 3)}
                                            fill={color}
                                        />
                                    );
                                })}
                            </G>
                        );
                    })}
                </Svg>
            </View>
            <View
                style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                }}
            >
                <Words role="caption" muted>
                    {names[0]}
                </Words>
                {n > 1 ? (
                    <Words role="caption" muted>
                        {names[n - 1]}
                    </Words>
                ) : null}
            </View>
        </View>
    );
}

/** The parts of one whole, each with its value and share. */
function Ring({
    chart,
    names,
    value,
    percent,
}: Drawn & { percent: (v: number) => string }) {
    const { t } = useI18n();
    const { colors, scheme, spacing } = useTheme();
    const values = names.map((_, i) => chart.series[0]?.values[i] ?? 0);
    const total = values.reduce((a, v) => a + v, 0);
    const size = 132;
    const stroke = 18;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const before = (i: number) => values.slice(0, i).reduce((a, v) => a + v, 0);
    return (
        <View
            style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: spacing.lg,
            }}
        >
            <Svg width={size} height={size}>
                <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
                    <Circle
                        cx={size / 2}
                        cy={size / 2}
                        r={r}
                        stroke={colors.surfaceSunken}
                        strokeWidth={stroke}
                        fill="none"
                    />
                    {values.map((v, i) => {
                        if (total <= 0 || v <= 0) return null;
                        const len = Math.max(1, (v / total) * c - 2);
                        return (
                            <Circle
                                key={i}
                                cx={size / 2}
                                cy={size / 2}
                                r={r}
                                stroke={seriesColor(i, scheme)}
                                strokeWidth={stroke}
                                strokeDasharray={`${len} ${c - len}`}
                                strokeDashoffset={-(before(i) / total) * c}
                                fill="none"
                            />
                        );
                    })}
                </G>
            </Svg>
            <View style={{ flex: 1, minWidth: 160, gap: 6 }}>
                {names.map((name, i) => (
                    <View
                        key={i}
                        accessible
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                        }}
                    >
                        <Swatch i={i} />
                        <Words muted style={{ flex: 1 }}>
                            {name}
                        </Words>
                        <Words style={{ fontWeight: '600' }}>
                            {value(values[i])}
                        </Words>
                        {total > 0 ? (
                            <Words muted>{percent(values[i]! / total)}</Words>
                        ) : null}
                    </View>
                ))}
                <View accessible style={{ flexDirection: 'row', gap: 8 }}>
                    <Words style={{ flex: 1, fontWeight: '600' }}>
                        {t('assistant.view.total')}
                    </Words>
                    <Words style={{ fontWeight: '600' }}>{value(total)}</Words>
                </View>
            </View>
        </View>
    );
}

/** A chart of the assistant, and the same numbers as a table. */
export function ChartPart({ chart }: { chart: AssistantChart }) {
    const { t } = useI18n();
    const f = useViewFormat();
    const { colors } = useTheme();
    const toast = useToast();
    const [asTable, setAsTable] = useState(false);
    const [picture, setPicture] = useState(false);
    const Other = asTable ? ChartColumn : Table2;
    const drawn: Drawn = {
        chart,
        names: chart.categories.map((c) =>
            formatValue(f, c, chart.category_kind),
        ),
        value: (v) => formatValue(f, v, chart.unit, chart.currency),
    };
    const timed =
        chart.category_kind === 'date' || chart.category_kind === 'datetime';
    return (
        <ViewCard
            testID="assistant-chart"
            title={chart.title}
            description={chart.description}
            partial={chart.partial}
            actions={
                <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Pressable
                        testID="assistant-chart-table"
                        role="button"
                        accessibilityLabel={t(
                            asTable
                                ? 'assistant.view.showChart'
                                : 'assistant.view.showTable',
                        )}
                        hitSlop={{ ...touchSlop(38), left: 6 }}
                        onPress={() => setAsTable((v) => !v)}
                        style={({ pressed }) => ({
                            width: 42,
                            minHeight: 38,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: 12,
                            opacity: pressed ? 0.6 : 1,
                        })}
                    >
                        <Other color={colors.text} size={17} />
                    </Pressable>
                    <SheetButton
                        testID="assistant-chart-save"
                        plain
                        fit
                        size="compact"
                        icon={Download}
                        label={t('assistant.view.save')}
                        loading={picture}
                        onPress={() => setPicture(true)}
                    />
                </View>
            }
        >
            {asTable ? (
                <TableView
                    table={chartTable(chart, t('assistant.view.item'))}
                />
            ) : chart.type === 'donut' ? (
                <Ring {...drawn} percent={f.percent} />
            ) : chart.type === 'line' || timed ? (
                <Plot {...drawn} />
            ) : (
                <Bars {...drawn} />
            )}
            {picture ? (
                <ChartPicture
                    {...drawn}
                    onDone={(png) => {
                        const failed = () =>
                            toast.show(t('assistant.view.saveFailed'), 'error');
                        if (png)
                            sharePicture(png, chart.title)
                                .catch(failed)
                                .finally(() => setPicture(false));
                        else {
                            failed();
                            setPicture(false);
                        }
                    }}
                />
            ) : null}
        </ViewCard>
    );
}
