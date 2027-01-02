import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text } from 'react-native-svg';

import { palettes } from '@/design/tokens';
import { seriesColor, seriesDash } from '@/features/campaigns/compare-series';

import type { AssistantChart } from './view';

/*
 * A chart as a picture to send on: drawn once, out of sight, always on
 * white, by the drawing library the charts use anyway (no screenshot, no
 * package of its own).
 */

const W = 720;
const PAD = 32;
const ROW = 46;
const MOST = 30;
const ink = palettes.light;

const cut = (s: string, n: number) =>
    [...s].length > n ? `${[...s].slice(0, n - 1).join('')}…` : s;

/** Words broken into lines of at most `n` letters. */
function lines(text: string, n: number): string[] {
    const out: string[] = [];
    for (const word of text.split(/\s+/)) {
        const last = out[out.length - 1];
        if (last !== undefined && `${last} ${word}`.length <= n)
            out[out.length - 1] = `${last} ${word}`;
        else out.push(cut(word, n));
    }
    return out.slice(0, 3);
}

export function ChartPicture({
    chart,
    names,
    value,
    onDone,
}: {
    chart: AssistantChart;
    names: string[];
    value: (v: number | null | undefined) => string;
    /** The PNG in base64; null when it could not be drawn. */
    onDone: (png: string | null) => void;
}) {
    const svg = useRef<Svg>(null);
    const done = useRef(onDone);
    useEffect(() => {
        let over = false;
        const end = (png: string | null) => {
            if (over) return;
            over = true;
            done.current(png);
        };
        // A moment for the drawing to exist on the native side.
        const draw = setTimeout(() => {
            try {
                svg.current?.toDataURL((b64) => end(b64 || null));
            } catch {
                end(null);
            }
        }, 150);
        const late = setTimeout(() => end(null), 5000);
        return () => {
            over = true;
            clearTimeout(draw);
            clearTimeout(late);
        };
    }, []);

    const title = lines(chart.title, 44);
    const top = PAD + title.length * 30 + 8;
    const many = chart.series.length > 1;
    const legend = many ? chart.series.length * 26 + 10 : 0;
    const line = chart.type === 'line';
    const stacked = chart.type === 'stacked_bar';
    const shown = names.slice(0, MOST);
    const bar = (stacked ? 1 : chart.series.length) * 18 + ROW - 18;
    const plot = 260;
    const height = top + legend + (line ? plot + 40 : shown.length * bar) + PAD;
    const inner = W - 2 * PAD;
    const sum = (i: number) =>
        chart.series.reduce((a, s) => a + Math.abs(s.values[i] ?? 0), 0);
    const all = chart.series.flatMap((s) => s.values.map((v) => v ?? 0));
    const max = Math.max(
        ...(stacked ? shown.map((_, i) => sum(i)) : all.map(Math.abs)),
        0,
    );
    const high = Math.max(0, ...all);
    const low = Math.min(0, ...all);
    const y0 = top + legend;
    const y = (v: number) => y0 + plot - ((v - low) / (high - low || 1)) * plot;
    const x = (i: number) =>
        PAD + (names.length > 1 ? (i / (names.length - 1)) * inner : 0);
    const room = inner - 130;
    const size = (v: number) => (max > 0 ? (Math.abs(v) / max) * room : 0);
    return (
        <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ position: 'absolute', left: -2 * W, top: 0 }}
        >
            <Svg ref={svg} width={W} height={height}>
                <Rect width={W} height={height} fill="#FFFFFF" />
                {title.map((l, i) => (
                    <Text
                        key={i}
                        x={PAD}
                        y={PAD + 20 + i * 30}
                        fontSize={24}
                        fontWeight="700"
                        fill={ink.text}
                    >
                        {l}
                    </Text>
                ))}
                {many
                    ? chart.series.map((s, k) => (
                          <G key={k}>
                              <Rect
                                  x={PAD}
                                  y={top + k * 26 + 4}
                                  width={14}
                                  height={14}
                                  rx={4}
                                  fill={seriesColor(k, 'light')}
                              />
                              <Text
                                  x={PAD + 22}
                                  y={top + k * 26 + 17}
                                  fontSize={16}
                                  fill={ink.textMuted}
                              >
                                  {cut(s.label, 60)}
                              </Text>
                          </G>
                      ))
                    : null}
                {line ? (
                    <G>
                        {[...new Set([low, high])].map((v) => (
                            <G key={v}>
                                <Line
                                    x1={PAD}
                                    x2={W - PAD}
                                    y1={y(v)}
                                    y2={y(v)}
                                    stroke={ink.border}
                                />
                                <Text
                                    x={W - PAD}
                                    y={y(v) - 6}
                                    fontSize={14}
                                    textAnchor="end"
                                    fill={ink.textMuted}
                                >
                                    {value(v)}
                                </Text>
                            </G>
                        ))}
                        {chart.series.map((s, k) => (
                            <G key={k}>
                                <Path
                                    d={s.values
                                        .map((v, i) =>
                                            v === null
                                                ? ''
                                                : `${i > 0 && s.values[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`,
                                        )
                                        .join(' ')}
                                    fill="none"
                                    stroke={seriesColor(k, 'light')}
                                    strokeWidth={3}
                                    strokeDasharray={seriesDash(k)}
                                />
                                {names.length < 15
                                    ? s.values.map((v, i) =>
                                          v === null ? null : (
                                              <Circle
                                                  key={i}
                                                  cx={x(i)}
                                                  cy={y(v)}
                                                  r={4}
                                                  fill={seriesColor(k, 'light')}
                                              />
                                          ),
                                      )
                                    : null}
                            </G>
                        ))}
                        <Text
                            x={PAD}
                            y={y0 + plot + 26}
                            fontSize={15}
                            fill={ink.textMuted}
                        >
                            {names[0] ?? ''}
                        </Text>
                        {names.length > 1 ? (
                            <Text
                                x={W - PAD}
                                y={y0 + plot + 26}
                                fontSize={15}
                                textAnchor="end"
                                fill={ink.textMuted}
                            >
                                {names[names.length - 1]!}
                            </Text>
                        ) : null}
                    </G>
                ) : (
                    shown.map((name, i) => {
                        const at = y0 + i * bar;
                        let from = PAD;
                        return (
                            <G key={i}>
                                <Text
                                    x={PAD}
                                    y={at + 16}
                                    fontSize={16}
                                    fontWeight="600"
                                    fill={ink.text}
                                >
                                    {cut(name, 64)}
                                </Text>
                                {chart.series.map((s, k) => {
                                    const v = s.values[i] ?? 0;
                                    const w = size(v);
                                    const left = stacked ? from : PAD;
                                    from += w;
                                    const row =
                                        at + 23 + (stacked ? 0 : k * 18);
                                    return (
                                        <G key={k}>
                                            <Rect
                                                x={left}
                                                y={row}
                                                width={Math.max(v ? 2 : 0, w)}
                                                height={12}
                                                rx={stacked ? 0 : 4}
                                                fill={seriesColor(
                                                    // A ring has a colour per part.
                                                    chart.type === 'donut'
                                                        ? i
                                                        : k,
                                                    'light',
                                                )}
                                            />
                                            {stacked ? null : (
                                                <Text
                                                    x={left + w + 8}
                                                    y={row + 11}
                                                    fontSize={14}
                                                    fill={ink.text}
                                                >
                                                    {value(s.values[i])}
                                                </Text>
                                            )}
                                        </G>
                                    );
                                })}
                                {stacked ? (
                                    <Text
                                        x={from + 8}
                                        y={at + 34}
                                        fontSize={14}
                                        fill={ink.text}
                                    >
                                        {value(sum(i))}
                                    </Text>
                                ) : null}
                            </G>
                        );
                    })
                )}
            </Svg>
        </View>
    );
}

/** Opens the share sheet with the picture, where it can also be saved. */
export async function sharePicture(png: string, title: string) {
    const dir = new Directory(Paths.cache, 'assistant-charts');
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true, idempotent: true });
    const name = title.replace(/[^\p{L}\p{N}_.\- ]+/gu, '_').slice(0, 60);
    const file = new File(dir, `${name.trim() || 'chart'}.png`);
    file.create();
    file.write(png, { encoding: 'base64' });
    try {
        await Sharing.shareAsync(file.uri, {
            mimeType: 'image/png',
            UTI: 'public.png',
            dialogTitle: title,
        });
    } finally {
        // Android's sheet closes before the chosen app has read the file.
        if (Platform.OS === 'ios') dir.delete();
    }
}
