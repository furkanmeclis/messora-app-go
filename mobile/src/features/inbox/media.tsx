import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import {
    FileText,
    Pause,
    Play,
    PlayCircle,
    Share2,
    X,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiBaseUrl } from '@/api/host';
import { sessions } from '@/auth/session';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { IconButton, PressableScale, Text, useToast } from '@/ui';
import type { Workspace } from '@/workspace/workspaces';

export type Headers = Record<string, string>;

/**
 * The bearer header for media requests (images, video, audio and file
 * downloads go to the API directly). Re-read every few minutes so a
 * refreshed token replaces the old one.
 */
export function useAuthHeaders(ws: Workspace): Headers | undefined {
    const [headers, setHeaders] = useState<Headers | undefined>();
    useEffect(() => {
        let alive = true;
        const load = () =>
            sessions
                .accessToken(ws.id)
                .then((token) => {
                    if (alive && token)
                        setHeaders((h) =>
                            h?.Authorization === `Bearer ${token}`
                                ? h
                                : { Authorization: `Bearer ${token}` },
                        );
                })
                .catch(() => undefined);
        void load();
        const timer = setInterval(() => void load(), 5 * 60_000);
        return () => {
            alive = false;
            clearInterval(timer);
        };
    }, [ws.id]);
    return headers;
}

export function conversationMediaUrl(
    ws: Workspace,
    conversationId: string,
    mediaId: string,
): string {
    return `${apiBaseUrl(ws.origin)}/conversations/${conversationId}/media/${mediaId}`;
}

export function libraryAssetUrl(
    ws: Workspace,
    assetId: string,
    conversationId?: string,
): string {
    const q = conversationId ? `?conversation_id=${conversationId}` : '';
    return `${apiBaseUrl(ws.origin)}/library/assets/${assetId}/content${q}`;
}

/** Only the API's own media get the bearer token. */
function headersFor(uri: string, ws: Workspace, headers?: Headers) {
    return uri.startsWith(apiBaseUrl(ws.origin)) ? headers : undefined;
}

export function formatBytes(n: number | null | undefined, intl: string) {
    if (!n || n <= 0) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let v = n;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
        v /= 1024;
        i++;
    }
    return `${new Intl.NumberFormat(intl, { maximumFractionDigits: i ? 1 : 0 }).format(v)} ${units[i]}`;
}

/** A photo in a bubble; a tap opens it full screen. */
export function ImageMedia({
    uri,
    ws,
    headers,
    label,
    width = 240,
}: {
    uri: string;
    ws: Workspace;
    headers?: Headers;
    label: string;
    width?: number;
}) {
    const { colors, radius } = useTheme();
    const [open, setOpen] = useState(false);
    const h = headersFor(uri, ws, headers);
    if (uri.startsWith(apiBaseUrl(ws.origin)) && !h)
        return (
            <View
                style={{
                    width,
                    height: width * 0.75,
                    borderRadius: radius.lg,
                    backgroundColor: colors.skeleton,
                }}
            />
        );
    return (
        <>
            <PressableScale
                role="button"
                accessibilityLabel={label}
                pressedScale={0.98}
                onPress={() => setOpen(true)}
            >
                <Image
                    source={{ uri, headers: h }}
                    style={{
                        width,
                        height: width * 0.75,
                        borderRadius: radius.lg,
                        backgroundColor: colors.skeleton,
                    }}
                    contentFit="cover"
                    cachePolicy="disk"
                    transition={150}
                    accessibilityLabel={label}
                />
            </PressableScale>
            <MediaViewer visible={open} onClose={() => setOpen(false)}>
                <Image
                    source={{ uri, headers: h }}
                    style={StyleSheet.absoluteFill}
                    contentFit="contain"
                    cachePolicy="disk"
                    accessibilityLabel={label}
                />
            </MediaViewer>
        </>
    );
}

function MediaViewer({
    visible,
    onClose,
    children,
}: {
    visible: boolean;
    onClose: () => void;
    children: React.ReactNode;
}) {
    const t = useT();
    const insets = useSafeAreaInsets();
    return (
        <Modal
            visible={visible}
            animationType="fade"
            onRequestClose={onClose}
            statusBarTranslucent
            supportedOrientations={['portrait', 'landscape']}
        >
            <View style={{ flex: 1, backgroundColor: '#000' }}>
                {visible ? children : null}
                <IconButton
                    icon={X}
                    label={t('inbox.media.close')}
                    onPress={onClose}
                    color="#FFFFFF"
                    style={{
                        position: 'absolute',
                        top: insets.top + 8,
                        right: 12,
                        backgroundColor: 'rgba(0,0,0,0.5)',
                    }}
                />
            </View>
        </Modal>
    );
}

function VideoPlayerView({ uri, headers }: { uri: string; headers?: Headers }) {
    const player = useVideoPlayer({ uri, headers }, (p) => {
        p.play();
    });
    return (
        <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            nativeControls
            allowsPictureInPicture
        />
    );
}

/** A video: a play card in the bubble, played full screen. */
export function VideoMedia({
    uri,
    ws,
    headers,
    label,
}: {
    uri: string;
    ws: Workspace;
    headers?: Headers;
    label: string;
}) {
    const { colors, radius } = useTheme();
    const [open, setOpen] = useState(false);
    const t = useT();
    return (
        <>
            <PressableScale
                role="button"
                accessibilityLabel={`${t('inbox.media.play')}: ${label}`}
                onPress={() => setOpen(true)}
                style={{
                    width: 240,
                    height: 150,
                    borderRadius: radius.lg,
                    backgroundColor: colors.surfaceSunken,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                }}
            >
                <PlayCircle color={colors.primary} size={40} />
                <Text variant="caption" color="textMuted">
                    {label}
                </Text>
            </PressableScale>
            <MediaViewer visible={open} onClose={() => setOpen(false)}>
                <VideoPlayerView
                    uri={uri}
                    headers={headersFor(uri, ws, headers)}
                />
            </MediaViewer>
        </>
    );
}

function fmtTime(s: number) {
    if (!Number.isFinite(s) || s < 0) s = 0;
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${m}:${String(r).padStart(2, '0')}`;
}

/** A voice message with play/pause and progress. */
export function AudioMedia({
    uri,
    ws,
    headers,
    tint,
}: {
    uri: string;
    ws: Workspace;
    headers?: Headers;
    tint?: string;
}) {
    const t = useT();
    const { colors, radius } = useTheme();
    const player = useAudioPlayer({
        uri,
        headers: headersFor(uri, ws, headers),
    });
    const status = useAudioPlayerStatus(player);
    const progress =
        status.duration > 0
            ? Math.min(1, status.currentTime / status.duration)
            : 0;
    const playing = status.playing;
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                width: 230,
            }}
        >
            <IconButton
                icon={playing ? Pause : Play}
                label={playing ? t('inbox.media.pause') : t('inbox.media.play')}
                filled
                onPress={() => {
                    if (playing) player.pause();
                    else {
                        if (status.didJustFinish || progress >= 1)
                            void player.seekTo(0);
                        player.play();
                    }
                }}
            />
            <View style={{ flex: 1, gap: 4 }}>
                <View
                    accessibilityRole="progressbar"
                    accessibilityLabel={t('inbox.media.voice')}
                    accessibilityValue={{
                        min: 0,
                        max: 100,
                        now: Math.round(progress * 100),
                    }}
                    style={{
                        height: 4,
                        borderRadius: radius.full,
                        backgroundColor: colors.border,
                        overflow: 'hidden',
                    }}
                >
                    <View
                        style={{
                            width: `${progress * 100}%`,
                            height: 4,
                            backgroundColor: tint ?? colors.primary,
                        }}
                    />
                </View>
                <Text variant="caption" color="textMuted">
                    {fmtTime(playing ? status.currentTime : status.duration)}
                </Text>
            </View>
        </View>
    );
}

/** A file: name and size; a tap downloads it and opens the share sheet. */
export function DocumentMedia({
    uri,
    ws,
    headers,
    filename,
    mimeType,
    size,
    intl,
}: {
    uri: string;
    ws: Workspace;
    headers?: Headers;
    filename: string;
    mimeType?: string;
    size?: number | null;
    intl: string;
}) {
    const t = useT();
    const toast = useToast();
    const { colors, radius, spacing } = useTheme();
    const [busy, setBusy] = useState(false);
    const open = async () => {
        setBusy(true);
        try {
            const safe = filename.replace(/[^\w.\- ]+/g, '_') || 'file';
            const dest = new File(Paths.cache, `${Date.now()}-${safe}`);
            const file = await File.downloadFileAsync(uri, dest, {
                headers: headersFor(uri, ws, headers),
                idempotent: true,
            });
            if (await Sharing.isAvailableAsync())
                await Sharing.shareAsync(file.uri, {
                    mimeType,
                    dialogTitle: filename,
                });
        } catch {
            toast.show(t('inbox.media.unavailable'), 'error');
        } finally {
            setBusy(false);
        }
    };
    return (
        <PressableScale
            role="button"
            accessibilityLabel={`${t('inbox.media.document')}: ${filename}`}
            accessibilityHint={t('inbox.media.open')}
            onPress={() => void open()}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                padding: spacing.md,
                borderRadius: radius.lg,
                backgroundColor: colors.surfaceSunken,
                minWidth: 220,
                maxWidth: 280,
            }}
        >
            <FileText color={colors.primary} size={26} />
            <View style={{ flex: 1 }}>
                <Text variant="label" numberOfLines={2}>
                    {filename}
                </Text>
                <Text variant="caption" color="textMuted">
                    {busy
                        ? t('inbox.media.downloading')
                        : [formatBytes(size, intl), mimeType?.split('/')[1]]
                              .filter(Boolean)
                              .join(' · ')}
                </Text>
            </View>
            {busy ? (
                <ActivityIndicator color={colors.primary} />
            ) : (
                <Share2 color={colors.textMuted} size={18} />
            )}
        </PressableScale>
    );
}
