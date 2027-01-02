import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import { Download, Eye, FileX2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/error-message';
import { apiBaseUrl } from '@/api/host';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { downloadToCache, useAuthHeaders } from '@/features/inbox/media';
import { useI18n } from '@/i18n/i18n';
import { MAX_FONT_SCALE, SheetButton, StateView, systemType } from '@/ui/kit';

import { getAssistantFile } from './api';
import { fileKind, type AssistantFile } from './logic';
import { useOpenFile } from './open-file';
import {
    columnName,
    MAX_PREVIEW_BYTES,
    readCsv,
    readWorkbook,
    type Sheet,
} from './sheet-file';

/** Files whose first rows the card shows without being asked. */
const SMALL = 200 << 10;

const isXlsx = (f: AssistantFile) => /\.xlsx$/i.test(f.name);
const isCsv = (f: AssistantFile) => /\.(csv|tsv)$/i.test(f.name);

/** Whether this app can show a file itself; others open in their own app. */
export const canPreview = (f: AssistantFile): boolean =>
    f.size_bytes <= MAX_PREVIEW_BYTES &&
    (isXlsx(f) || isCsv(f) || fileKind(f.mime_type, f.name) === 'image');

/** The rows of a file, read on the phone; the copy is deleted at once. */
function useSheets(file: AssistantFile | undefined, enabled: boolean) {
    const { ws } = useApi();
    const { intl } = useI18n();
    const headers = useAuthHeaders(ws);
    return useQuery({
        queryKey: wsKey(ws.id, 'assistant', 'sheets', file?.id ?? '-', intl),
        enabled: enabled && Boolean(file && headers),
        staleTime: Infinity,
        retry: false,
        meta: { persist: false },
        queryFn: async (): Promise<Sheet[]> => {
            const xlsx = isXlsx(file!);
            const { file: local, dir } = await downloadToCache({
                uri: `${apiBaseUrl(ws.origin)}/assistant/files/${file!.id}/content`,
                ws,
                headers,
                filename: xlsx ? 'preview.xlsx' : 'preview.csv',
            });
            try {
                const bytes = await local.bytes();
                if (!xlsx) return readCsv(bytes, file!.name);
                const number = new Intl.NumberFormat(intl, {
                    maximumFractionDigits: 6,
                });
                const day = (clock: boolean) =>
                    new Intl.DateTimeFormat(intl, {
                        dateStyle: 'medium',
                        ...(clock ? { timeStyle: 'short' } : {}),
                        // A sheet's times have no zone.
                        timeZone: 'UTC',
                    });
                const days = { true: day(true), false: day(false) };
                return readWorkbook(bytes, {
                    number: (v) => number.format(v),
                    date: (d, clock) =>
                        Number.isNaN(d.getTime())
                            ? ''
                            : days[`${clock}`].format(d),
                });
            } finally {
                dir.delete();
            }
        },
    });
}

/** The first rows of a small prepared file, in its card. */
export function FirstRows({ file }: { file: AssistantFile }) {
    const { colors } = useTheme();
    const small =
        (isXlsx(file) || isCsv(file)) &&
        file.size_bytes > 0 &&
        file.size_bytes <= SMALL;
    const sheets = useSheets(file, small);
    const rows = (sheets.data?.[0]?.rows ?? [])
        .slice(0, 4)
        .map((r) => r.slice(0, 3));
    const columns = Math.max(0, ...rows.map((r) => r.length));
    if (rows.length === 0 || columns === 0) return null;
    return (
        <View
            testID="assistant-file-rows"
            style={{
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 12,
                overflow: 'hidden',
            }}
        >
            {rows.map((r, i) => (
                <View
                    key={i}
                    accessible
                    style={{
                        flexDirection: 'row',
                        gap: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderTopWidth: i ? 1 : 0,
                        borderTopColor: colors.border,
                        backgroundColor: i
                            ? colors.surface
                            : colors.surfaceSunken,
                    }}
                >
                    {Array.from({ length: columns }, (_, c) => (
                        <Text
                            key={c}
                            numberOfLines={1}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                {
                                    flex: 1,
                                    color: i ? colors.text : colors.textMuted,
                                    fontWeight: i ? '400' : '600',
                                },
                            ]}
                        >
                            {r[c]?.text ?? ''}
                        </Text>
                    ))}
                </View>
            ))}
        </View>
    );
}

const CELL = 132;
const NUMBER = 44;

function Grid({ sheet }: { sheet: Sheet }) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const [picked, setPicked] = useState<[number, number] | null>(null);
    // Drawn in steps: hundreds of rows at once would hold up the screen.
    const [upTo, setUpTo] = useState(60);
    const columns = Math.max(1, ...sheet.rows.map((r) => r.length));
    const cols = Array.from({ length: columns }, (_, c) => c);
    const cell = picked ? sheet.rows[picked[0]]?.[picked[1]] : undefined;
    const box = {
        borderRightWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.border,
        justifyContent: 'center' as const,
    };
    const small = {
        allowFontScaling: false,
        style: [
            systemType.caption,
            { color: colors.textMuted, textAlign: 'center' as const },
        ],
    };
    return (
        <View style={{ flex: 1 }}>
            <View
                accessible
                accessibilityLiveRegion="polite"
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    minHeight: 44,
                    paddingHorizontal: spacing.lg,
                    paddingVertical: 6,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                }}
            >
                <Text {...small}>
                    {picked ? `${columnName(picked[1])}${picked[0] + 1}` : '–'}
                </Text>
                <Text
                    testID="assistant-preview-cell"
                    selectable
                    numberOfLines={4}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { flex: 1, color: colors.text },
                    ]}
                >
                    {cell
                        ? cell.formula
                            ? `${cell.formula}  →  ${cell.text}`
                            : cell.text
                        : t('assistant.files.pickCell')}
                </Text>
            </View>
            <ScrollView
                style={{ flex: 1 }}
                scrollEventThrottle={100}
                onScroll={(e) => {
                    const n = e.nativeEvent;
                    if (
                        n.contentOffset.y + n.layoutMeasurement.height >
                            n.contentSize.height - 400 &&
                        upTo < sheet.rows.length
                    )
                        setUpTo(upTo + 60);
                }}
            >
                <ScrollView horizontal>
                    <View>
                        <View
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                            style={{
                                flexDirection: 'row',
                                backgroundColor: colors.surfaceSunken,
                            }}
                        >
                            <View style={[box, { width: NUMBER }]} />
                            {cols.map((c) => (
                                <View
                                    key={c}
                                    style={[box, { width: CELL, height: 28 }]}
                                >
                                    <Text {...small}>{columnName(c)}</Text>
                                </View>
                            ))}
                        </View>
                        {sheet.rows.slice(0, upTo).map((r, i) => (
                            <View key={i} style={{ flexDirection: 'row' }}>
                                <View
                                    style={[
                                        box,
                                        {
                                            width: NUMBER,
                                            backgroundColor:
                                                colors.surfaceSunken,
                                        },
                                    ]}
                                >
                                    <Text {...small}>{i + 1}</Text>
                                </View>
                                {cols.map((c) => {
                                    const on =
                                        picked?.[0] === i && picked[1] === c;
                                    return (
                                        <Pressable
                                            key={c}
                                            accessibilityLabel={`${columnName(c)}${i + 1}: ${r[c]?.text ?? ''}`}
                                            accessibilityState={{
                                                selected: on,
                                            }}
                                            onPress={() => setPicked([i, c])}
                                            style={[
                                                box,
                                                {
                                                    width: CELL,
                                                    minHeight: 44,
                                                    paddingHorizontal: 10,
                                                    backgroundColor: on
                                                        ? colors.primarySoft
                                                        : colors.surface,
                                                },
                                            ]}
                                        >
                                            <Text
                                                numberOfLines={2}
                                                maxFontSizeMultiplier={
                                                    MAX_FONT_SCALE
                                                }
                                                style={[
                                                    systemType.footnote,
                                                    {
                                                        color: on
                                                            ? colors.onPrimarySoft
                                                            : colors.text,
                                                        fontWeight: i
                                                            ? '400'
                                                            : '600',
                                                        textAlign: r[c]?.right
                                                            ? 'right'
                                                            : 'left',
                                                    },
                                                ]}
                                            >
                                                {r[c]?.text ?? ''}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        ))}
                    </View>
                </ScrollView>
                {sheet.cut ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted, padding: spacing.lg },
                        ]}
                    >
                        {t('assistant.files.previewCut')}
                    </Text>
                ) : null}
            </ScrollView>
        </View>
    );
}

/** A prepared file on a screen of its own, only to look at. */
export function FilePreview({ id }: { id: string }) {
    const { t } = useI18n();
    const { api, ws } = useApi();
    const meta = useQuery({
        queryKey: wsKey(ws.id, 'assistant', 'file', id),
        meta: { persist: false },
        queryFn: () => getAssistantFile(api, id),
    });
    return (
        <>
            <Stack.Screen options={{ title: meta.data?.name ?? '' }} />
            {meta.data ? (
                <Preview file={meta.data} />
            ) : meta.isError ? (
                <StateView
                    kind="error"
                    body={errorMessage(t, meta.error)}
                    onRetry={() => void meta.refetch()}
                />
            ) : (
                <StateView kind="loading" />
            )}
        </>
    );
}

function Preview({ file }: { file: AssistantFile }) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const { uri, headers, busy, open } = useOpenFile(file);
    const ready = file.status === 'ready' && canPreview(file);
    const picture = fileKind(file.mime_type, file.name) === 'image';
    const sheets = useSheets(file, ready && !picture);
    const [at, setAt] = useState(0);
    const sheet = sheets.data?.[at];
    return (
        <SafeAreaView
            testID="assistant-file-preview"
            edges={['bottom']}
            style={{ flex: 1 }}
        >
            {!ready || sheets.isError || (sheets.data && !sheet) ? (
                <StateView
                    kind="empty"
                    icon={FileX2}
                    title={t('assistant.files.noPreview')}
                    body={t('assistant.files.noPreviewBody')}
                />
            ) : picture ? (
                <Image
                    source={{ uri, headers }}
                    contentFit="contain"
                    accessibilityLabel={file.name}
                    style={{ flex: 1 }}
                />
            ) : sheet ? (
                <>
                    {sheets.data!.length > 1 ? (
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={{ flexGrow: 0 }}
                            contentContainerStyle={{
                                gap: spacing.sm,
                                paddingHorizontal: spacing.lg,
                                paddingBottom: spacing.sm,
                            }}
                        >
                            {sheets.data!.map((s, i) => (
                                <Pressable
                                    key={i}
                                    role="tab"
                                    accessibilityLabel={s.name}
                                    accessibilityState={{ selected: i === at }}
                                    hitSlop={{ top: 4, bottom: 4 }}
                                    onPress={() => setAt(i)}
                                    style={{
                                        minHeight: 38,
                                        justifyContent: 'center',
                                        paddingHorizontal: 14,
                                        borderRadius: 19,
                                        backgroundColor:
                                            i === at
                                                ? colors.primarySoft
                                                : colors.surfaceSunken,
                                    }}
                                >
                                    <Text
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        style={[
                                            systemType.subhead,
                                            {
                                                color:
                                                    i === at
                                                        ? colors.onPrimarySoft
                                                        : colors.text,
                                                fontWeight: '600',
                                            },
                                        ]}
                                    >
                                        {s.name}
                                    </Text>
                                </Pressable>
                            ))}
                        </ScrollView>
                    ) : null}
                    <Grid key={at} sheet={sheet} />
                </>
            ) : (
                <StateView kind="loading" />
            )}
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.sm,
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                }}
            >
                <Eye color={colors.textMuted} size={16} />
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.footnote,
                        { color: colors.textMuted, flex: 1, minWidth: 100 },
                    ]}
                >
                    {t('assistant.files.viewOnly')}
                </Text>
                {file.status === 'ready' ? (
                    <SheetButton
                        testID="assistant-preview-download"
                        size="card"
                        fit
                        icon={Download}
                        label={t('assistant.files.download')}
                        loading={busy}
                        onPress={() => void open()}
                    />
                ) : null}
            </View>
        </SafeAreaView>
    );
}
