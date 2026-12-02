import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Download, Pause, Play, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Pressable,
    StyleSheet,
    Text as RNText,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiBaseUrl } from '@/api/host';
import { sessions } from '@/auth/session';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { useToast } from '@/ui/kit';
import { PressableScale } from '@/ui/pressable';
import { Text } from '@/ui/text';
import { systemType } from '@/ui/kit/type';
import type { Workspace } from '@/workspace/workspaces';

import { waveform } from './chat/media-logic';
import { ZoomableImage } from './chat/zoom';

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

/** A photo in a bubble; a tap opens it full screen with pinch to zoom. */
export function ImageMedia({
    uri,
    ws,
    headers,
    label,
    width = 240,
    height,
    radius: r,
}: {
    uri: string;
    ws: Workspace;
    headers?: Headers;
    label: string;
    width?: number;
    height?: number;
    radius?: number;
}) {
    const { colors, radius } = useTheme();
    const [open, setOpen] = useState(false);
    const h = headersFor(uri, ws, headers);
    const box = {
        width,
        height: height ?? Math.round(width * 0.75),
        borderRadius: r ?? radius.lg,
        backgroundColor: colors.skeleton,
    };
    if (uri.startsWith(apiBaseUrl(ws.origin)) && !h)
        return <View style={box} />;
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
                    style={box}
                    contentFit="cover"
                    cachePolicy="disk"
                    transition={150}
                    accessibilityLabel={label}
                />
            </PressableScale>
            <MediaViewer
                visible={open}
                onClose={() => setOpen(false)}
                title={label}
            >
                <ZoomableImage
                    source={{ uri, headers: h }}
                    label={label}
                    onDismiss={() => setOpen(false)}
                />
            </MediaViewer>
        </>
    );
}

/** The full-screen viewer: black, a close button, optional title. */
export function MediaViewer({
    visible,
    onClose,
    title,
    children,
}: {
    visible: boolean;
    onClose: () => void;
    title?: string;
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
            navigationBarTranslucent
            supportedOrientations={['portrait', 'landscape']}
        >
            <View style={{ flex: 1, backgroundColor: '#000' }}>
                {visible ? children : null}
                <View
                    style={{
                        position: 'absolute',
                        top: insets.top + 8,
                        left: 12,
                        right: 12,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                    }}
                >
                    <Pressable
                        role="button"
                        accessibilityLabel={t('inbox.media.close')}
                        hitSlop={8}
                        onPress={onClose}
                        style={{
                            width: 44,
                            height: 44,
                            borderRadius: 22,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: 'rgba(0,0,0,0.5)',
                        }}
                    >
                        <X color="#FFFFFF" size={22} />
                    </Pressable>
                    {title ? (
                        <RNText
                            numberOfLines={1}
                            style={[
                                systemType.subhead,
                                { color: '#FFFFFF', flex: 1 },
                            ]}
                        >
                            {title}
                        </RNText>
                    ) : null}
                </View>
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

/** The first frame of a video, paused and muted (the bubble's thumbnail). */
function VideoThumb({ uri, headers }: { uri: string; headers?: Headers }) {
    const player = useVideoPlayer({ uri, headers }, (p) => {
        p.muted = true;
    });
    return (
        <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            nativeControls={false}
            pointerEvents="none"
        />
    );
}

/** A video: its first frame with a play button; played full screen. */
export function VideoMedia({
    uri,
    ws,
    headers,
    label,
    width = 240,
    radius: r,
}: {
    uri: string;
    ws: Workspace;
    headers?: Headers;
    label: string;
    width?: number;
    radius?: number;
}) {
    const { colors, radius } = useTheme();
    const [open, setOpen] = useState(false);
    const t = useT();
    const h = headersFor(uri, ws, headers);
    const ready = !uri.startsWith(apiBaseUrl(ws.origin)) || Boolean(h);
    return (
        <>
            <PressableScale
                role="button"
                accessibilityLabel={`${t('inbox.media.play')}: ${label}`}
                onPress={() => setOpen(true)}
                style={{
                    width,
                    height: Math.round(width * 0.62),
                    borderRadius: r ?? radius.lg,
                    backgroundColor: '#000',
                    overflow: 'hidden',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                {ready ? <VideoThumb uri={uri} headers={h} /> : null}
                <View
                    style={{
                        width: 52,
                        height: 52,
                        borderRadius: 26,
                        backgroundColor: 'rgba(0,0,0,0.55)',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <Play color="#FFFFFF" fill="#FFFFFF" size={24} />
                </View>
                <View
                    style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        bottom: 0,
                        padding: 6,
                        backgroundColor: 'rgba(0,0,0,0.35)',
                    }}
                >
                    <RNText
                        numberOfLines={1}
                        style={[systemType.caption2, { color: '#FFFFFF' }]}
                    >
                        {label}
                    </RNText>
                </View>
                {!ready ? (
                    <View
                        style={[
                            StyleSheet.absoluteFill,
                            { backgroundColor: colors.skeleton },
                        ]}
                    />
                ) : null}
            </PressableScale>
            <MediaViewer
                visible={open}
                onClose={() => setOpen(false)}
                title={label}
            >
                <VideoPlayerView uri={uri} headers={h} />
            </MediaViewer>
        </>
    );
}

export function fmtTime(s: number) {
    if (!Number.isFinite(s) || s < 0) s = 0;
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${m}:${String(r).padStart(2, '0')}`;
}

/**
 * A voice or audio message: play and pause, a waveform-style bar that
 * fills as it plays (tap a bar to jump there) and the time. The API sends
 * no real waveform, so the bars are a stable pattern per message.
 */
export function AudioMedia({
    uri,
    ws,
    headers,
    tint,
    track,
    seed = uri,
    textColor,
}: {
    uri: string;
    ws: Workspace;
    headers?: Headers;
    /** Played part and the button. */
    tint?: string;
    /** Unplayed bars. */
    track?: string;
    seed?: string;
    textColor?: string;
}) {
    const t = useT();
    const { colors } = useTheme();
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
    const bars = waveform(seed, 34);
    const color = tint ?? colors.primary;
    const rest = track ?? colors.borderStrong;
    const toggle = () => {
        if (playing) player.pause();
        else {
            if (status.didJustFinish || progress >= 1) void player.seekTo(0);
            player.play();
        }
    };
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                width: 250,
                paddingVertical: 2,
            }}
        >
            <Pressable
                role="button"
                accessibilityLabel={
                    playing ? t('inbox.media.pause') : t('inbox.media.play')
                }
                onPress={toggle}
                hitSlop={6}
                style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: color,
                }}
            >
                {playing ? (
                    <Pause color="#FFFFFF" fill="#FFFFFF" size={18} />
                ) : (
                    <Play
                        color="#FFFFFF"
                        fill="#FFFFFF"
                        size={18}
                        style={{ marginLeft: 2 }}
                    />
                )}
            </Pressable>
            <View style={{ flex: 1, gap: 4 }}>
                <View
                    accessibilityRole="adjustable"
                    accessibilityLabel={t('inbox.media.voice')}
                    accessibilityValue={{
                        min: 0,
                        max: 100,
                        now: Math.round(progress * 100),
                    }}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        height: 28,
                        gap: 2,
                    }}
                >
                    {bars.map((b, i) => {
                        const done = (i + 0.5) / bars.length <= progress;
                        return (
                            <Pressable
                                key={i}
                                accessible={false}
                                hitSlop={{ top: 8, bottom: 8 }}
                                onPress={() => {
                                    if (status.duration > 0)
                                        void player.seekTo(
                                            (i / bars.length) * status.duration,
                                        );
                                }}
                                style={{
                                    flex: 1,
                                    height: Math.max(3, b * 26),
                                    borderRadius: 2,
                                    backgroundColor: done ? color : rest,
                                }}
                            />
                        );
                    })}
                </View>
                <RNText
                    style={[
                        systemType.caption2,
                        {
                            color: textColor ?? colors.textMuted,
                            fontVariant: ['tabular-nums'],
                        },
                    ]}
                >
                    {fmtTime(
                        playing || status.currentTime > 0
                            ? status.currentTime
                            : status.duration,
                    )}
                </RNText>
            </View>
        </View>
    );
}

/**
 * Downloads a file (with the bearer header for the API's own files) to
 * the cache and opens the share sheet, where people open, send or save it
 * (Save Image/Save Video put photos and videos in Photos). Throws when the
 * download fails.
 */
export async function downloadAndShare({
    uri,
    ws,
    headers,
    filename,
    mimeType,
}: {
    uri: string;
    ws: Workspace;
    headers?: Headers;
    /** A safe local file name, with its extension. */
    filename: string;
    mimeType?: string;
}): Promise<void> {
    // Its own folder keeps the shared name clean ("winter.jpg").
    const dir = new Directory(Paths.cache, `share-${Date.now()}`);
    dir.create({ intermediates: true, idempotent: true });
    const dest = new File(dir, filename);
    const file = await File.downloadFileAsync(uri, dest, {
        headers: headersFor(uri, ws, headers),
        idempotent: true,
    });
    if (await Sharing.isAvailableAsync())
        await Sharing.shareAsync(file.uri, {
            mimeType,
            dialogTitle: filename,
        });
}

/** The short type of a file for its badge ("PDF", "DOCX"). */
export function fileBadge(filename: string, mimeType?: string): string {
    const ext = /\.([A-Za-z0-9]{1,5})$/.exec(filename)?.[1];
    if (ext) return ext.toUpperCase();
    const sub = mimeType?.split('/')[1]?.split(/[;+.-]/)[0];
    return (sub ?? 'FILE').slice(0, 4).toUpperCase();
}

/** A file: type, name and size; a tap downloads it to the share sheet. */
export function DocumentMedia({
    uri,
    ws,
    headers,
    filename,
    mimeType,
    size,
    intl,
    background,
    textColor,
    mutedColor,
}: {
    uri: string;
    ws: Workspace;
    headers?: Headers;
    filename: string;
    mimeType?: string;
    size?: number | null;
    intl: string;
    background?: string;
    textColor?: string;
    mutedColor?: string;
}) {
    const t = useT();
    const toast = useToast();
    const { colors, radius, spacing } = useTheme();
    const [busy, setBusy] = useState(false);
    const open = async () => {
        setBusy(true);
        try {
            await downloadAndShare({
                uri,
                ws,
                headers,
                filename: filename.replace(/[^\w.\- ]+/g, '_') || 'file',
                mimeType,
            });
        } catch {
            toast.show(t('inbox.media.unavailable'), 'error');
        } finally {
            setBusy(false);
        }
    };
    const badge = fileBadge(filename, mimeType);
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
                padding: spacing.sm + 2,
                borderRadius: radius.md,
                backgroundColor: background ?? colors.surfaceSunken,
                minWidth: 230,
                maxWidth: 280,
            }}
        >
            <View
                style={{
                    width: 40,
                    height: 48,
                    borderRadius: 6,
                    backgroundColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    paddingBottom: 6,
                }}
            >
                <RNText
                    maxFontSizeMultiplier={1}
                    style={{
                        color: colors.onPrimary,
                        fontSize: 10,
                        fontWeight: '700',
                    }}
                >
                    {badge}
                </RNText>
            </View>
            <View style={{ flex: 1 }}>
                <Text
                    variant="label"
                    numberOfLines={2}
                    style={textColor ? { color: textColor } : undefined}
                >
                    {filename}
                </Text>
                <RNText
                    style={[
                        systemType.caption,
                        { color: mutedColor ?? colors.textMuted },
                    ]}
                >
                    {busy
                        ? t('inbox.media.downloading')
                        : [badge, formatBytes(size, intl)]
                              .filter(Boolean)
                              .join(' · ')}
                </RNText>
            </View>
            {busy ? (
                <ActivityIndicator color={colors.primary} />
            ) : (
                <Download color={mutedColor ?? colors.textMuted} size={18} />
            )}
        </PressableScale>
    );
}
