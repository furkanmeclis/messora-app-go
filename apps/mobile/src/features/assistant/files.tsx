import { Image } from 'expo-image';
import {
    CircleAlert,
    Clock,
    Download,
    FileSpreadsheet,
    FileText,
    FileType,
    ImageIcon,
    X,
    type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    Text,
    View,
} from 'react-native';

import { unwrapEmpty } from '@/api/client';
import { ApiError } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { apiBaseUrl } from '@/api/host';
import { uploadFile } from '@/api/upload';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import {
    downloadAndShare,
    fileBadge,
    formatBytes,
    ImageMedia,
    useAuthHeaders,
} from '@/features/inbox/media';
import type { LocalFile } from '@/features/library/api';
import { pickLocalFiles, type FileSource } from '@/features/library/pick-file';
import { useI18n, useT } from '@/i18n/i18n';
import { MAX_FONT_SCALE, systemType, useToast } from '@/ui/kit';

import { getAssistantFile, useAssistantFile } from './api';
import {
    fileKind,
    fileProblem,
    fileWorking,
    type AssistantFile,
    type AssistantInfo,
    type FileKind,
} from './logic';

const LOOK: Record<FileKind, { icon: LucideIcon; tone: keyof Palette }> = {
    image: { icon: ImageIcon, tone: 'primary' },
    pdf: { icon: FileText, tone: 'danger' },
    sheet: { icon: FileSpreadsheet, tone: 'success' },
    doc: { icon: FileText, tone: 'primary' },
    text: { icon: FileType, tone: 'textMuted' },
};

const SOFT: Partial<Record<keyof Palette, keyof Palette>> = {
    primary: 'primarySoft',
    danger: 'dangerSoft',
    success: 'successSoft',
};

function FileIcon({
    mime,
    name,
    size = 40,
}: {
    mime: string;
    name: string;
    size?: number;
}) {
    const { colors } = useTheme();
    const { icon: Icon, tone } = LOOK[fileKind(mime, name)];
    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors[SOFT[tone] ?? 'surfaceSunken'],
            }}
        >
            <Icon color={colors[tone]} size={size / 2} />
        </View>
    );
}

export type GivenFile = {
    key: string;
    local: LocalFile;
    status: 'uploading' | 'reading' | 'ready' | 'failed';
    progress: number;
    file?: AssistantFile;
    problem?: string;
};

let count = 0;

/**
 * The files waiting beside the message: each uploads at once and is read by
 * the server; the message goes when none is at work any more.
 */
export function useGivenFiles(info: AssistantInfo | undefined) {
    const { api, ws } = useApi();
    const t = useT();
    const { intl } = useI18n();
    const toast = useToast();
    const [files, setFiles] = useState<GivenFile[]>([]);
    const current = useRef(files);
    const aborts = useRef(new Map<string, AbortController>());
    const max = info?.limits.max_files ?? 0;
    const maxBytes = info?.limits.max_file_bytes ?? 0;

    const set = useCallback((next: GivenFile[]) => {
        current.current = next;
        setFiles(next);
    }, []);
    const patch = (key: string, change: Partial<GivenFile>) =>
        set(
            current.current.map((f) =>
                f.key === key ? { ...f, ...change } : f,
            ),
        );

    const run = async (key: string, local: LocalFile) => {
        const ctrl = new AbortController();
        aborts.current.set(key, ctrl);
        const over = () => ctrl.signal.aborted;
        try {
            const name = encodeURIComponent(local.filename.slice(0, 200));
            let file = await uploadFile<AssistantFile>(
                ws,
                `/assistant/files?filename=${name}`,
                local,
                {
                    signal: ctrl.signal,
                    onProgress: (sent, total) => {
                        if (!over() && total > 0)
                            patch(key, { progress: sent / total });
                    },
                },
            );
            if (over()) return;
            patch(key, { status: 'reading', file });
            for (let missed = 0; fileWorking(file);) {
                await new Promise((r) => setTimeout(r, 1000));
                if (over()) return;
                try {
                    file = await getAssistantFile(api, file.id);
                    missed = 0;
                } catch (err) {
                    if (++missed >= 5) throw err;
                }
                if (over()) return;
            }
            const failed = file.status !== 'ready';
            patch(key, {
                status: failed ? 'failed' : 'ready',
                file,
                problem: failed
                    ? t(`assistant.files.problems.${fileProblem(file.problem)}`)
                    : undefined,
            });
        } catch (err) {
            if (!over())
                patch(key, {
                    status: 'failed',
                    problem:
                        err instanceof ApiError
                            ? errorMessage(t, err)
                            : t('assistant.errors.network'),
                });
        }
    };

    const add = (list: LocalFile[]) => {
        const room = Math.max(0, max - current.current.length);
        if (list.length > room)
            toast.show(t('assistant.files.tooMany', { count: max }), 'error');
        const next = list.slice(0, room).filter((f) => {
            if (!f.size || f.size <= maxBytes) return true;
            toast.show(
                t('assistant.files.tooLarge', {
                    name: f.filename,
                    size: formatBytes(maxBytes, intl),
                }),
                'error',
            );
            return false;
        });
        const given = next.map((local): GivenFile => ({
            key: `given-${++count}`,
            local,
            status: 'uploading',
            progress: 0,
        }));
        set([...current.current, ...given]);
        for (const g of given) void run(g.key, g.local);
    };

    const pick = async (source: FileSource) => {
        const room = max - current.current.length;
        if (room <= 0) {
            toast.show(t('assistant.files.tooMany', { count: max }), 'error');
            return;
        }
        const res = await pickLocalFiles(source, {
            videos: false,
            limit: room,
            compatible: true,
        });
        if (res.kind === 'denied')
            toast.show(t('library.permissionCamera'), 'error');
        if (res.kind === 'files') add(res.files);
    };

    const remove = (key: string) => {
        const f = current.current.find((x) => x.key === key);
        aborts.current.get(key)?.abort();
        aborts.current.delete(key);
        set(current.current.filter((x) => x.key !== key));
        // One that stays is removed by the server after a day.
        if (f?.file)
            unwrapEmpty(
                api.DELETE('/assistant/files/{assistantFileId}', {
                    params: { path: { assistantFileId: f.file.id } },
                }),
            ).catch(() => undefined);
    };

    /** Hands the files over to a message. */
    const take = (): AssistantFile[] => {
        const given = current.current.flatMap((f) => (f.file ? [f.file] : []));
        aborts.current.clear();
        set([]);
        return given;
    };

    useEffect(() => {
        const all = aborts.current;
        return () => all.forEach((c) => c.abort());
    }, []);

    return {
        files,
        pick,
        remove,
        take,
        busy: files.some(
            (f) => f.status === 'uploading' || f.status === 'reading',
        ),
        // One that never reached the server cannot go with the message.
        sendable: files.some((f) => f.file),
        blind:
            info?.reads_images === false &&
            files.some(
                (f) => fileKind(f.local.mimeType, f.local.filename) === 'image',
            ),
    };
}

/** The files above the message field. */
export function GivenFiles({
    files,
    blind,
    onRemove,
}: {
    files: GivenFile[];
    /** A picture waits and the model cannot see it. */
    blind: boolean;
    onRemove: (key: string) => void;
}) {
    const t = useT();
    const { intl } = useI18n();
    const { colors, spacing } = useTheme();
    if (files.length === 0) return null;
    return (
        <View style={{ gap: spacing.sm, paddingTop: spacing.sm }}>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                    gap: spacing.sm,
                    paddingHorizontal: spacing.md,
                }}
            >
                {files.map((f) => {
                    const { filename, mimeType, uri, size } = f.local;
                    const busy =
                        f.status === 'uploading' || f.status === 'reading';
                    const failed = f.status === 'failed';
                    const state =
                        f.status === 'uploading'
                            ? t('assistant.files.uploading', {
                                  percent: Math.round(f.progress * 100),
                              })
                            : f.status === 'reading'
                              ? t('assistant.files.reading')
                              : failed
                                ? (f.problem ?? '')
                                : f.file?.problem === 'truncated'
                                  ? t('assistant.files.truncated')
                                  : [
                                        fileBadge(filename, mimeType),
                                        formatBytes(
                                            f.file?.size_bytes ?? size,
                                            intl,
                                        ),
                                    ]
                                        .filter(Boolean)
                                        .join(' · ');
                    return (
                        <View
                            key={f.key}
                            testID={`assistant-given-${f.status}`}
                            style={{
                                width: 236,
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: spacing.sm,
                                padding: 8,
                                borderRadius: 14,
                                borderWidth: 1,
                                borderColor: failed
                                    ? colors.danger
                                    : colors.border,
                                backgroundColor: colors.surface,
                            }}
                        >
                            {mimeType.startsWith('image/') ? (
                                <Image
                                    source={{ uri }}
                                    contentFit="cover"
                                    style={{
                                        width: 40,
                                        height: 40,
                                        borderRadius: 10,
                                        opacity: busy ? 0.5 : 1,
                                    }}
                                />
                            ) : (
                                <FileIcon mime={mimeType} name={filename} />
                            )}
                            <View
                                accessible
                                accessibilityLabel={`${filename}, ${state}`}
                                accessibilityLiveRegion="polite"
                                style={{ flex: 1 }}
                            >
                                <Text
                                    numberOfLines={1}
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        {
                                            color: colors.text,
                                            fontWeight: '600',
                                        },
                                    ]}
                                >
                                    {filename}
                                </Text>
                                <Text
                                    numberOfLines={3}
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.caption,
                                        {
                                            color: failed
                                                ? colors.danger
                                                : colors.textMuted,
                                        },
                                    ]}
                                >
                                    {state}
                                </Text>
                            </View>
                            {busy ? (
                                <ActivityIndicator
                                    size="small"
                                    color={colors.primary}
                                />
                            ) : null}
                            <Pressable
                                testID="assistant-given-remove"
                                role="button"
                                accessibilityLabel={t(
                                    'assistant.files.remove',
                                    { name: filename },
                                )}
                                hitSlop={10}
                                onPress={() => onRemove(f.key)}
                                style={{ padding: 4 }}
                            >
                                <X color={colors.textMuted} size={16} />
                            </Pressable>
                        </View>
                    );
                })}
            </ScrollView>
            {blind ? (
                <Text
                    testID="assistant-blind"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.caption,
                        {
                            color: colors.warning,
                            paddingHorizontal: spacing.lg,
                        },
                    ]}
                >
                    {t('assistant.files.blind')}
                </Text>
            ) : null}
        </View>
    );
}

/** Downloads a file of the assistant to the share sheet. */
function useOpenFile(file: AssistantFile) {
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const t = useT();
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const uri = `${apiBaseUrl(ws.origin)}/assistant/files/${file.id}/content`;
    const open = async () => {
        setBusy(true);
        try {
            await downloadAndShare({
                uri,
                ws,
                headers,
                filename: file.name.replace(/[^\p{L}\p{N}_.\- ]+/gu, '_'),
                mimeType: file.mime_type,
            });
        } catch {
            toast.show(t('inbox.media.unavailable'), 'error');
        } finally {
            setBusy(false);
        }
    };
    return { ws, headers, uri, busy, open };
}

function SentFile({ file }: { file: AssistantFile }) {
    const t = useT();
    const { intl } = useI18n();
    const { colors, spacing } = useTheme();
    const { ws, headers, uri, busy, open } = useOpenFile(file);
    const failed = file.status === 'failed';
    if (fileKind(file.mime_type, file.name) === 'image' && !failed)
        return (
            <ImageMedia
                uri={uri}
                ws={ws}
                headers={headers}
                label={file.name}
                width={180}
            />
        );
    return (
        <Pressable
            role="button"
            accessibilityLabel={file.name}
            accessibilityHint={t('inbox.media.open')}
            disabled={busy}
            onPress={() => void open()}
            style={{
                width: 250,
                maxWidth: '100%',
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                padding: 8,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
            }}
        >
            <FileIcon mime={file.mime_type} name={file.name} />
            <View style={{ flex: 1 }}>
                <Text
                    numberOfLines={2}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.footnote,
                        { color: colors.text, fontWeight: '600' },
                    ]}
                >
                    {file.name}
                </Text>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.caption,
                        { color: failed ? colors.danger : colors.textMuted },
                    ]}
                >
                    {failed
                        ? t('assistant.files.notRead')
                        : file.problem === 'truncated'
                          ? t('assistant.files.truncated')
                          : [
                                fileBadge(file.name, file.mime_type),
                                formatBytes(file.size_bytes, intl),
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                </Text>
            </View>
            {busy ? <ActivityIndicator color={colors.primary} /> : null}
        </Pressable>
    );
}

/** Files the member sent, over their message. */
export function SentFiles({ files }: { files: AssistantFile[] }) {
    const { spacing } = useTheme();
    if (files.length === 0) return null;
    return (
        <View
            testID="assistant-sent-files"
            style={{ alignItems: 'flex-end', gap: spacing.xs }}
        >
            {files.map((f) => (
                <SentFile key={f.id} file={f} />
            ))}
        </View>
    );
}

/**
 * A file the assistant prepared, to open or save as soon as it is ready. A
 * large one is finished in the background; the card follows it.
 */
export function PreparedFile({ file: given }: { file: AssistantFile }) {
    const file = useAssistantFile(given);
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const { busy: opening, open } = useOpenFile(file);
    const working = fileWorking(file);
    const ready = file.status === 'ready';
    const until = file.expires_at
        ? new Intl.DateTimeFormat(intl, {
              dateStyle: 'medium',
              timeStyle: 'short',
          }).format(new Date(file.expires_at))
        : '';
    const facts = working
        ? t('assistant.files.preparing')
        : [
              fileBadge(file.name, file.mime_type),
              file.rows !== undefined
                  ? t('assistant.files.rows', { count: file.rows })
                  : '',
              formatBytes(file.size_bytes, intl),
          ]
              .filter(Boolean)
              .join(' · ');
    const note = working
        ? t('assistant.files.preparingHint')
        : file.status === 'expired'
          ? t('assistant.files.expired')
          : file.status === 'failed'
            ? t(`assistant.files.problems.${fileProblem(file.problem)}`)
            : [
                  file.partial && file.rows !== undefined
                      ? t('assistant.files.partial', { count: file.rows })
                      : '',
                  until ? t('assistant.files.until', { date: until }) : '',
              ]
                  .filter(Boolean)
                  .join(' ');
    const failed = file.status === 'failed';
    const NoteIcon = failed || (ready && file.partial) ? CircleAlert : Clock;
    return (
        <View
            testID={`assistant-file-${file.status}`}
            style={{
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 16,
                backgroundColor: colors.surface,
                overflow: 'hidden',
            }}
        >
            <View style={{ gap: spacing.md, padding: spacing.md }}>
                <View
                    accessible
                    accessibilityLabel={`${file.name}, ${facts}`}
                    accessibilityLiveRegion="polite"
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.md,
                    }}
                >
                    <FileIcon
                        mime={file.mime_type}
                        name={file.name}
                        size={48}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.subhead,
                                { color: colors.text, fontWeight: '600' },
                            ]}
                        >
                            {file.name}
                        </Text>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color: colors.textMuted },
                            ]}
                        >
                            {facts}
                        </Text>
                    </View>
                    {working ? (
                        <ActivityIndicator color={colors.primary} />
                    ) : null}
                </View>
                {ready ? (
                    <Pressable
                        testID="assistant-download"
                        role="button"
                        accessibilityLabel={`${t('assistant.files.download')}: ${file.name}`}
                        accessibilityState={{
                            busy: opening,
                            disabled: opening,
                        }}
                        disabled={opening}
                        onPress={() => void open()}
                        style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            minHeight: 44,
                            borderRadius: 22,
                            backgroundColor: colors.primary,
                            opacity: pressed || opening ? 0.8 : 1,
                        })}
                    >
                        {opening ? (
                            <ActivityIndicator color={colors.onPrimary} />
                        ) : (
                            <Download color={colors.onPrimary} size={18} />
                        )}
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.subhead,
                                { color: colors.onPrimary, fontWeight: '600' },
                            ]}
                        >
                            {t('assistant.files.download')}
                        </Text>
                    </Pressable>
                ) : null}
            </View>
            {note ? (
                <View
                    style={{
                        flexDirection: 'row',
                        gap: 6,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm,
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    <NoteIcon
                        color={failed ? colors.danger : colors.textMuted}
                        size={14}
                        style={{ marginTop: 2 }}
                    />
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.caption,
                            {
                                flex: 1,
                                color: failed
                                    ? colors.danger
                                    : colors.textMuted,
                            },
                        ]}
                    >
                        {note}
                    </Text>
                </View>
            ) : null}
        </View>
    );
}
