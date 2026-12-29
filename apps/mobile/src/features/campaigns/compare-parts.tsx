import { useState, type ReactNode } from 'react';
import {
    ScrollView,
    Text,
    View,
    type LayoutChangeEvent,
    type TextStyle,
} from 'react-native';
import Svg, { Circle, Line as SvgLine, Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import type { CompareColumn, CurvePoint, FigureCell } from './compare';
import { seriesColor, seriesDash } from './compare-series';

/** Text of a comparison in the system type scale. */
export function Words({
    children,
    role = 'subhead',
    muted,
    style,
    lines,
    testID,
}: {
    children: ReactNode;
    role?: keyof typeof systemType;
    muted?: boolean;
    style?: TextStyle;
    lines?: number;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Text
            testID={testID}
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

/** The colour of a side; its name always stands beside it. */
export function Swatch({ i }: { i: number }) {
    const { scheme } = useTheme();
    return (
        <View
            style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                flexShrink: 0,
                backgroundColor: seriesColor(i, scheme),
            }}
        />
    );
}

export function SideName({
    i,
    name,
    strong,
    lines = 2,
}: {
    i: number;
    name: string;
    strong?: boolean;
    lines?: number;
}) {
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                flexShrink: 1,
            }}
        >
            <Swatch i={i} />
            <Words
                lines={lines}
                style={{
                    flexShrink: 1,
                    fontWeight: strong ? '600' : undefined,
                }}
            >
                {name}
            </Words>
        </View>
    );
}

export type MatrixRow = {
    id: string;
    label: string;
    cells: FigureCell[];
    /** 0–1, for a bar under each value. */
    shares?: number[];
    /** The column that is very probably really higher. */
    leader?: number;
};

const LABEL = 168;
const COLUMN = 132;

function Bar({ i, share }: { i: number; share: number }) {
    const { colors, scheme } = useTheme();
    return (
        <View
            style={{
                height: 6,
                borderRadius: 3,
                overflow: 'hidden',
                backgroundColor: colors.surfaceSunken,
            }}
        >
            <View
                style={{
                    height: 6,
                    borderRadius: 3,
                    width: `${Math.max(0, Math.min(1, share)) * 100}%`,
                    backgroundColor: seriesColor(i, scheme),
                }}
            />
        </View>
    );
}

/** One row on a phone: each side below the other, with its value and bar. */
export function Sides({
    row,
    columns,
}: {
    row: MatrixRow;
    columns: readonly CompareColumn[];
}) {
    const { spacing } = useTheme();
    return (
        <View testID={`compare-row-${row.id}`} style={{ gap: spacing.md }}>
            {columns.map((c, i) => {
                const cell = row.cells[i]!;
                return (
                    <View
                        key={c.id}
                        accessible
                        accessibilityLabel={[
                            c.name,
                            row.label,
                            cell.main,
                            cell.sub,
                        ]
                            .filter(Boolean)
                            .join(', ')}
                        style={{ gap: 5 }}
                    >
                        <View
                            style={{
                                flexDirection: 'row',
                                flexWrap: 'wrap',
                                alignItems: 'baseline',
                                justifyContent: 'space-between',
                                columnGap: spacing.md,
                            }}
                        >
                            <SideName i={i} name={c.name} />
                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'baseline',
                                    flexShrink: 1,
                                    gap: 6,
                                }}
                            >
                                <Words
                                    style={{
                                        flexShrink: 1,
                                        textAlign: 'right',
                                        fontVariant: ['tabular-nums'],
                                        fontWeight:
                                            row.leader === i ? '700' : '600',
                                    }}
                                >
                                    {cell.main}
                                </Words>
                                {cell.sub ? (
                                    <Words
                                        role="footnote"
                                        muted
                                        style={{
                                            fontVariant: ['tabular-nums'],
                                        }}
                                    >
                                        {cell.sub}
                                    </Words>
                                ) : null}
                            </View>
                        </View>
                        {row.shares ? (
                            <Bar i={i} share={row.shares[i] ?? 0} />
                        ) : null}
                    </View>
                );
            })}
        </View>
    );
}

/**
 * Rows by columns. Where there is width it is a table (it scrolls sideways
 * when the columns do not fit); on a phone each row has its name above its
 * sides, so nothing scrolls sideways.
 */
export function Matrix({
    rows,
    columns,
    wide,
    testID,
}: {
    rows: readonly MatrixRow[];
    columns: readonly CompareColumn[];
    wide: boolean;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const [room, setRoom] = useState(0);
    if (!wide)
        return (
            <View testID={testID} style={{ gap: spacing.lg }}>
                {rows.map((r) => (
                    <View key={r.id} style={{ gap: spacing.sm }}>
                        <Words role="subhead" style={{ fontWeight: '600' }}>
                            {r.label}
                        </Words>
                        <Sides row={r} columns={columns} />
                    </View>
                ))}
            </View>
        );
    const need = LABEL + columns.length * COLUMN;
    const line = {
        flexDirection: 'row',
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingVertical: 10,
    } as const;
    const label = { width: LABEL, paddingRight: spacing.md } as const;
    const side = { flex: 1, minWidth: COLUMN, paddingRight: spacing.md };
    return (
        <View
            testID={testID}
            onLayout={(e: LayoutChangeEvent) =>
                setRoom(Math.floor(e.nativeEvent.layout.width))
            }
        >
            <ScrollView
                horizontal
                scrollEnabled={need > room}
                showsHorizontalScrollIndicator={need > room}
            >
                <View style={{ width: Math.max(need, room) }}>
                    <View
                        importantForAccessibility="no-hide-descendants"
                        accessibilityElementsHidden
                        style={{ flexDirection: 'row', paddingBottom: 10 }}
                    >
                        <View style={label} />
                        {columns.map((c, i) => (
                            <View key={c.id} style={side}>
                                <SideName i={i} name={c.name} strong />
                            </View>
                        ))}
                    </View>
                    {rows.map((r) => (
                        <View
                            key={r.id}
                            testID={`compare-row-${r.id}`}
                            style={line}
                        >
                            <View style={label}>
                                <Words style={{ fontWeight: '500' }}>
                                    {r.label}
                                </Words>
                            </View>
                            {columns.map((c, i) => {
                                const cell = r.cells[i]!;
                                return (
                                    <View
                                        key={c.id}
                                        accessible
                                        accessibilityLabel={[
                                            c.name,
                                            r.label,
                                            cell.main,
                                            cell.sub,
                                        ]
                                            .filter(Boolean)
                                            .join(', ')}
                                        style={[side, { gap: 5 }]}
                                    >
                                        <Words
                                            style={{
                                                fontVariant: ['tabular-nums'],
                                                fontWeight:
                                                    r.leader === i
                                                        ? '700'
                                                        : '500',
                                            }}
                                        >
                                            {cell.main}
                                            {cell.sub ? (
                                                <Words role="footnote" muted>
                                                    {'  '}
                                                    {cell.sub}
                                                </Words>
                                            ) : null}
                                        </Words>
                                        {r.shares ? (
                                            <Bar
                                                i={i}
                                                share={r.shares[i] ?? 0}
                                            />
                                        ) : null}
                                    </View>
                                );
                            })}
                        </View>
                    ))}
                </View>
            </ScrollView>
        </View>
    );
}

/**
 * The reply rate of every side after each hour. A touch picks an hour (the
 * last one at first) and the values below are of that hour; screen readers
 * move it with the adjustable control.
 */
export function CurveChart({
    points,
    columns,
    label,
    hour,
    percent,
    height = 190,
}: {
    points: readonly CurvePoint[];
    columns: readonly CompareColumn[];
    label: string;
    hour: (n: number) => string;
    percent: (v: number | null | undefined) => string;
    height?: number;
}) {
    const { colors, scheme, spacing } = useTheme();
    const [width, setWidth] = useState(300);
    const [picked, setPicked] = useState<number>();
    const last = points.length - 1;
    const at = Math.min(picked ?? last, last);
    const point = points[at]!;
    const top = Math.max(
        0.001,
        ...points.flatMap((p) => columns.map((c) => Number(p[c.id] ?? 0))),
    );
    const span = Math.max(1, points[last]!.hour);
    const x = (h: number) => 4 + (h / span) * (width - 8);
    const y = (v: number) => height - 5 - (v / top) * (height - 12);
    const pick = (px: number) =>
        setPicked(
            Math.max(
                0,
                Math.min(last, Math.round(((px - 4) / (width - 8)) * last)),
            ),
        );
    const said = columns
        .map((c) => `${c.name} ${percent(point[c.id])}`)
        .join(', ');
    return (
        <View style={{ gap: spacing.md }}>
            <View
                testID="compare-curve"
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={label}
                accessibilityValue={{ text: `${hour(point.hour)}: ${said}` }}
                accessibilityActions={[
                    { name: 'increment' },
                    { name: 'decrement' },
                ]}
                onAccessibilityAction={(e) =>
                    setPicked(
                        Math.max(
                            0,
                            Math.min(
                                last,
                                at +
                                    (e.nativeEvent.actionName === 'increment'
                                        ? 1
                                        : -1),
                            ),
                        ),
                    )
                }
                onLayout={(e) => {
                    const w = Math.round(e.nativeEvent.layout.width);
                    if (w > 0) setWidth(w);
                }}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
                onResponderMove={(e) => pick(e.nativeEvent.locationX)}
            >
                <View pointerEvents="none">
                    <Svg width={width} height={height}>
                        {[0, 0.5, 1].map((g) => (
                            <SvgLine
                                key={g}
                                x1={0}
                                x2={width}
                                y1={y(top * g)}
                                y2={y(top * g)}
                                stroke={colors.border}
                            />
                        ))}
                        <SvgLine
                            x1={x(point.hour)}
                            x2={x(point.hour)}
                            y1={0}
                            y2={height}
                            stroke={colors.textMuted}
                            strokeDasharray="3 3"
                        />
                        {columns.map((c, i) => {
                            const own = points.filter((p) => p[c.id] != null);
                            if (!own.length) return null;
                            return (
                                <Path
                                    key={c.id}
                                    d={own
                                        .map(
                                            (p, n) =>
                                                `${n ? 'L' : 'M'}${x(p.hour).toFixed(1)},${y(Number(p[c.id])).toFixed(1)}`,
                                        )
                                        .join(' ')}
                                    stroke={seriesColor(i, scheme)}
                                    strokeWidth={2.5}
                                    strokeDasharray={seriesDash(i)}
                                    strokeLinejoin="round"
                                    fill="none"
                                />
                            );
                        })}
                        {columns.map((c, i) =>
                            point[c.id] == null ? null : (
                                <Circle
                                    key={c.id}
                                    cx={x(point.hour)}
                                    cy={y(Number(point[c.id]))}
                                    r={4}
                                    fill={seriesColor(i, scheme)}
                                    stroke={colors.surface}
                                    strokeWidth={1.5}
                                />
                            ),
                        )}
                    </Svg>
                    <Words
                        role="caption"
                        muted
                        style={{ position: 'absolute', top: 8, left: 2 }}
                    >
                        {percent(top)}
                    </Words>
                </View>
                <View
                    style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                    }}
                >
                    <Words role="caption" muted>
                        {hour(0)}
                    </Words>
                    <Words role="caption" muted>
                        {hour(span)}
                    </Words>
                </View>
            </View>
            <View
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={{ gap: 6 }}
            >
                <Words style={{ fontWeight: '600' }} testID="compare-curve-at">
                    {hour(point.hour)}
                </Words>
                {columns.map((c, i) => (
                    <View
                        key={c.id}
                        style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            gap: spacing.md,
                        }}
                    >
                        <SideName i={i} name={c.name} lines={1} />
                        <Words
                            style={{
                                fontWeight: '600',
                                fontVariant: ['tabular-nums'],
                            }}
                        >
                            {percent(point[c.id])}
                        </Words>
                    </View>
                ))}
            </View>
        </View>
    );
}
