import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';

import { Text } from './text';

/**
 * A small chart kit on react-native-svg: KPI tiles, a stacked progress bar,
 * bars, a line and a donut. Each chart has an accessibility label that
 * reads its numbers, since screen readers cannot read the drawing.
 */

export type Tone = keyof Pick<
    Palette,
    'primary' | 'success' | 'warning' | 'danger' | 'ai' | 'textMuted'
>;

export function Kpi({
    label,
    value,
    hint,
    tone = 'text',
    testID,
}: {
    label: string;
    value: string;
    hint?: string;
    tone?: Tone | 'text';
    testID?: string;
}) {
    const { colors, spacing, radius } = useTheme();
    return (
        <View
            testID={testID}
            accessible
            accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ''}`}
            style={{
                flexGrow: 1,
                flexBasis: 140,
                minWidth: 120,
                padding: spacing.md,
                gap: spacing.xxs,
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
            }}
        >
            <Text variant="caption" color="textMuted" numberOfLines={1}>
                {label}
            </Text>
            <Text
                variant="title"
                numberOfLines={1}
                style={{ color: colors[tone] }}
            >
                {value}
            </Text>
            {hint ? (
                <Text variant="caption" color="textMuted" numberOfLines={2}>
                    {hint}
                </Text>
            ) : null}
        </View>
    );
}

/** A row of KPI tiles that wraps on narrow screens. */
export function KpiGrid({ children }: { children: React.ReactNode }) {
    const { spacing } = useTheme();
    return (
        <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}
        >
            {children}
        </View>
    );
}

export type Segment = { label: string; value: number; tone: Tone };

/** One horizontal bar split into segments (sent, delivered, failed…). */
export function StackedBar({
    segments,
    total,
    height = 12,
    label,
    testID,
}: {
    segments: Segment[];
    /** Defaults to the sum of the segments. */
    total?: number;
    height?: number;
    label: string;
    testID?: string;
}) {
    const { colors, radius, spacing } = useTheme();
    const sum = total ?? segments.reduce((a, s) => a + s.value, 0);
    const pct = (v: number) => (sum > 0 ? Math.max(0, (v / sum) * 100) : 0);
    return (
        <View
            testID={testID}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={`${label}: ${segments
                .map((s) => `${s.label} ${s.value}`)
                .join(', ')}`}
            style={{ gap: spacing.xs }}
        >
            <View
                style={{
                    height,
                    borderRadius: radius.full,
                    backgroundColor: colors.surfaceSunken,
                    overflow: 'hidden',
                    flexDirection: 'row',
                }}
            >
                {segments.map((s) => (
                    <View
                        key={s.label}
                        style={{
                            width: `${pct(s.value)}%`,
                            backgroundColor: colors[s.tone],
                        }}
                    />
                ))}
            </View>
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: spacing.md,
                }}
            >
                {segments.map((s) => (
                    <Legend
                        key={s.label}
                        label={`${s.label} ${s.value}`}
                        tone={s.tone}
                    />
                ))}
            </View>
        </View>
    );
}

export function Legend({ label, tone }: { label: string; tone: Tone }) {
    const { colors, spacing } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.xxs,
            }}
        >
            <View
                style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    backgroundColor: colors[tone],
                }}
            />
            <Text variant="caption" color="textMuted">
                {label}
            </Text>
        </View>
    );
}

function useWidth(initial = 300) {
    const [w, setW] = useState(initial);
    const onLayout = (e: LayoutChangeEvent) => {
        const next = Math.round(e.nativeEvent.layout.width);
        if (next > 0 && next !== w) setW(next);
    };
    return [w, onLayout] as const;
}

export type Point = { label: string; value: number };

/** Vertical bars with the first and last label under them. */
export function BarChart({
    data,
    height = 140,
    tone = 'primary',
    label,
    testID,
}: {
    data: Point[];
    height?: number;
    tone?: Tone;
    label: string;
    testID?: string;
}) {
    const { colors } = useTheme();
    const [width, onLayout] = useWidth();
    const max = Math.max(1, ...data.map((d) => d.value));
    const gap = 4;
    const bw = data.length
        ? Math.max(2, (width - gap * (data.length - 1)) / data.length)
        : 0;
    return (
        <View
            testID={testID}
            onLayout={onLayout}
            accessible
            accessibilityLabel={`${label}: ${data.map((d) => `${d.label} ${d.value}`).join(', ')}`}
        >
            <Svg width={width} height={height}>
                <Line
                    x1={0}
                    x2={width}
                    y1={height - 0.5}
                    y2={height - 0.5}
                    stroke={colors.border}
                />
                {data.map((d, i) => {
                    const h = (d.value / max) * (height - 4);
                    return (
                        <Rect
                            key={`${d.label}-${i}`}
                            x={i * (bw + gap)}
                            y={height - h}
                            width={bw}
                            height={h}
                            rx={Math.min(4, bw / 2)}
                            fill={colors[tone]}
                        />
                    );
                })}
            </Svg>
            <AxisLabels data={data} />
        </View>
    );
}

function AxisLabels({ data }: { data: Point[] }) {
    if (data.length === 0) return null;
    return (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="caption" color="textMuted">
                {data[0]!.label}
            </Text>
            {data.length > 1 ? (
                <Text variant="caption" color="textMuted">
                    {data[data.length - 1]!.label}
                </Text>
            ) : null}
        </View>
    );
}

/** A line with a soft area under it; several series share the scale. */
export function LineChart({
    series,
    height = 140,
    label,
    testID,
}: {
    series: { label: string; tone: Tone; data: Point[] }[];
    height?: number;
    label: string;
    testID?: string;
}) {
    const { colors } = useTheme();
    const [width, onLayout] = useWidth();
    const max = Math.max(
        1,
        ...series.flatMap((s) => s.data.map((d) => d.value)),
    );
    const pathOf = (data: Point[]) =>
        data
            .map((d, i) => {
                const x =
                    data.length > 1
                        ? (i / (data.length - 1)) * width
                        : width / 2;
                const y = height - 2 - (d.value / max) * (height - 6);
                return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
    const first = series[0]?.data ?? [];
    return (
        <View
            testID={testID}
            onLayout={onLayout}
            accessible
            accessibilityLabel={`${label}: ${series
                .map(
                    (s) =>
                        `${s.label} ${s.data.map((d) => d.value).join(', ')}`,
                )
                .join('; ')}`}
        >
            <Svg width={width} height={height}>
                <Line
                    x1={0}
                    x2={width}
                    y1={height - 0.5}
                    y2={height - 0.5}
                    stroke={colors.border}
                />
                {series.map((s) =>
                    s.data.length ? (
                        <G key={s.label}>
                            <Path
                                d={`${pathOf(s.data)} L${width},${height} L0,${height} Z`}
                                fill={colors[s.tone]}
                                opacity={0.12}
                            />
                            <Path
                                d={pathOf(s.data)}
                                stroke={colors[s.tone]}
                                strokeWidth={2}
                                fill="none"
                                strokeLinejoin="round"
                            />
                        </G>
                    ) : null,
                )}
            </Svg>
            <AxisLabels data={first} />
            {series.length > 1 ? (
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: 12,
                        marginTop: 4,
                    }}
                >
                    {series.map((s) => (
                        <Legend key={s.label} label={s.label} tone={s.tone} />
                    ))}
                </View>
            ) : null}
        </View>
    );
}

/** A ring of segments with the total (or a caption) in the middle. */
export function Donut({
    segments,
    size = 132,
    stroke = 16,
    center,
    label,
    testID,
}: {
    segments: Segment[];
    size?: number;
    stroke?: number;
    center?: string;
    label: string;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const sum = segments.reduce((a, s) => a + s.value, 0);
    let offset = 0;
    return (
        <View
            testID={testID}
            accessible
            accessibilityLabel={`${label}: ${segments.map((s) => `${s.label} ${s.value}`).join(', ')}`}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.lg,
            }}
        >
            <View
                style={{
                    width: size,
                    height: size,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <Svg
                    width={size}
                    height={size}
                    style={{ position: 'absolute' }}
                >
                    <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
                        <Circle
                            cx={size / 2}
                            cy={size / 2}
                            r={r}
                            stroke={colors.surfaceSunken}
                            strokeWidth={stroke}
                            fill="none"
                        />
                        {sum > 0
                            ? segments.map((s) => {
                                  const len = (s.value / sum) * c;
                                  const el = (
                                      <Circle
                                          key={s.label}
                                          cx={size / 2}
                                          cy={size / 2}
                                          r={r}
                                          stroke={colors[s.tone]}
                                          strokeWidth={stroke}
                                          strokeDasharray={`${len} ${c - len}`}
                                          strokeDashoffset={-offset}
                                          fill="none"
                                      />
                                  );
                                  offset += len;
                                  return el;
                              })
                            : null}
                    </G>
                </Svg>
                {center ? <Text variant="heading">{center}</Text> : null}
            </View>
            <View style={{ gap: spacing.xs, flexShrink: 1 }}>
                {segments.map((s) => (
                    <Legend
                        key={s.label}
                        label={`${s.label} ${s.value}`}
                        tone={s.tone}
                    />
                ))}
            </View>
        </View>
    );
}

/**
 * One measure over time as columns, for a phone: no axis to decipher. The
 * line above says what the marked column is: the highest one until a
 * finger picks another. Screen readers step through the columns.
 */
export function Columns({
    data,
    height = 132,
    label,
    format = String,
    testID,
}: {
    data: Point[];
    height?: number;
    label: string;
    format?: (v: number) => string;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const [width, onLayout] = useWidth();
    const [picked, setPicked] = useState<number | null>(null);
    if (!data.length) return null;
    const max = Math.max(...data.map((d) => d.value));
    const peak = data.findIndex((d) => d.value === max);
    const at = picked !== null && picked < data.length ? picked : peak;
    const step = width / data.length;
    const gap = step > 8 ? 2 : 1;
    const bw = Math.min(28, Math.max(1, step - gap));
    const current = data[at]!;
    const pick = (x: number) =>
        setPicked(Math.max(0, Math.min(data.length - 1, Math.floor(x / step))));
    const move = (by: number) =>
        setPicked(Math.max(0, Math.min(data.length - 1, at + by)));
    return (
        <View
            testID={testID}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={label}
            accessibilityValue={{
                text: `${current.label}: ${format(current.value)}`,
            }}
            accessibilityActions={[
                { name: 'increment' },
                { name: 'decrement' },
            ]}
            onAccessibilityAction={(e) =>
                move(e.nativeEvent.actionName === 'increment' ? 1 : -1)
            }
            style={{ gap: spacing.sm }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'baseline',
                    columnGap: spacing.sm,
                }}
            >
                <Text variant="title">{format(current.value)}</Text>
                <Text variant="caption" color="textMuted">
                    {current.label}
                </Text>
            </View>
            <View
                onLayout={onLayout}
                // Taps and drags pick a column; scrolling the page still wins.
                onStartShouldSetResponder={() => true}
                onResponderTerminationRequest={() => true}
                onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
                onResponderMove={(e) => pick(e.nativeEvent.locationX)}
            >
                <Svg width={width} height={height} pointerEvents="none">
                    {data.map((d, i) => {
                        const h =
                            max > 0 && d.value > 0
                                ? Math.max(2, (d.value / max) * (height - 2))
                                : 0;
                        return (
                            <Rect
                                key={`${d.label}-${i}`}
                                x={i * step + (step - bw) / 2}
                                y={height - 1 - h}
                                width={bw}
                                height={h}
                                rx={Math.min(4, bw / 2)}
                                fill={colors.primary}
                                opacity={i === at ? 1 : 0.45}
                            />
                        );
                    })}
                    <Line
                        x1={0}
                        x2={width}
                        y1={height - 0.5}
                        y2={height - 0.5}
                        stroke={colors.borderStrong}
                    />
                </Svg>
            </View>
            <AxisLabels data={data} />
        </View>
    );
}
