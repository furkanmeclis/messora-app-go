import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
    Camera,
    FileText,
    Images,
    LayoutTemplate,
    Library,
    Paperclip,
    SendHorizontal,
    StickyNote,
    X,
    Zap,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';

import { LibraryPicker } from '@/features/library/picker';

import { libraryReply } from './library-reply';
import { Linking, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useUsers } from '@/api/use-api';
import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import type { OutboxMedia } from '@/outbox/outbox';
import {
    Avatar,
    Banner,
    Button,
    IconButton,
    ListRow,
    PressableScale,
    SegmentedControl,
    Sheet,
    Text,
    useToast,
} from '@/ui';

import { useCreateNote } from './api';
import {
    insertMention,
    matchMembers,
    mentionAt,
    type Member,
} from './mentions';
import {
    matchQuickReplies,
    slashQuery,
    useQuickReplies,
} from './quick-replies';
import { QuickRepliesSheet } from './quick-replies-sheet';

/** WhatsApp's media limits (bytes) by kind. */
export const MEDIA_LIMITS: Record<OutboxMedia['kind'], number> = {
    image: 5 * 1024 * 1024,
    video: 16 * 1024 * 1024,
    audio: 16 * 1024 * 1024,
    document: 100 * 1024 * 1024,
};

export function mediaKind(mime: string): OutboxMedia['kind'] {
    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('audio/')) return 'audio';
    return 'document';
}

/**
 * The reply box: text with "/" quick replies, attachments from the camera,
 * the library or files, and internal notes with @mentions. With the
 * 24-hour window closed, replies turn into a template send.
 */
export function Composer({
    ws,
    conversationId,
    windowOpen,
    onSend,
    onSendMedia,
    onSendRaw,
    onTemplate,
}: {
    ws: string;
    conversationId: string;
    windowOpen: boolean;
    onSend: (text: string) => void;
    onSendMedia: (media: OutboxMedia) => void;
    /** A ready reply body (a media library file). */
    onSendRaw?: (body: Record<string, unknown>, preview: string) => void;
    onTemplate: () => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const haptics = useHaptics();
    const { colors, spacing, radius, typography } = useTheme();
    const can = useCan();
    const canReply = can('conversations.reply');
    const [mode, setMode] = useState<'reply' | 'note'>(
        canReply ? 'reply' : 'note',
    );
    const [text, setText] = useState('');
    const [cursor, setCursor] = useState(0);
    const [attach, setAttach] = useState(false);
    const [quickOpen, setQuickOpen] = useState(false);
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [file, setFile] = useState<OutboxMedia | null>(null);
    const note = useCreateNote(conversationId);
    const quick = useQuickReplies(ws);
    const users = useUsers();
    const members: Member[] = useMemo(
        () =>
            (users.data ?? []).map((u) => ({
                id: u.id,
                name: u.name,
                email: u.email,
            })),
        [users.data],
    );

    const slash = mode === 'reply' ? slashQuery(text) : null;
    const quickMatches =
        slash !== null ? matchQuickReplies(quick.list, slash) : [];
    const mention = mode === 'note' ? mentionAt(text, cursor) : null;
    const mentionMatches = mention ? matchMembers(members, mention.query) : [];
    const replyBlocked = mode === 'reply' && (!windowOpen || !canReply);

    const pickResult = (asset: {
        uri: string;
        mimeType?: string | null;
        fileName?: string | null;
        name?: string;
        size?: number | null;
        fileSize?: number | null;
    }) => {
        const mime = asset.mimeType ?? 'application/octet-stream';
        const kind = mediaKind(mime);
        const size = asset.fileSize ?? asset.size ?? undefined;
        if (size && size > MEDIA_LIMITS[kind]) {
            toast.show(t('inbox.composer.tooLarge'), 'error');
            return;
        }
        const ext = mime.split('/')[1]?.split(';')[0] ?? 'bin';
        setFile({
            uri: asset.uri,
            mimeType: mime,
            kind,
            filename:
                asset.fileName ?? asset.name ?? `${kind}-${Date.now()}.${ext}`,
            size,
        });
    };

    const fromCamera = async () => {
        setAttach(false);
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
            toast.show(t('inbox.composer.permissionCamera'), 'error');
            if (!perm.canAskAgain) void Linking.openSettings();
            return;
        }
        const res = await ImagePicker.launchCameraAsync({
            mediaTypes: ['images', 'videos'],
            quality: 0.8,
        });
        if (!res.canceled && res.assets[0]) pickResult(res.assets[0]);
    };
    const fromLibrary = async () => {
        setAttach(false);
        const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images', 'videos'],
            quality: 0.85,
        });
        if (!res.canceled && res.assets[0]) pickResult(res.assets[0]);
    };
    const fromFiles = async () => {
        setAttach(false);
        const res = await DocumentPicker.getDocumentAsync({
            copyToCacheDirectory: true,
            multiple: false,
        });
        if (!res.canceled && res.assets[0]) pickResult(res.assets[0]);
    };

    const send = () => {
        const body = text.trim();
        if (mode === 'note') {
            if (!body) return;
            note.mutate(body, {
                onSuccess: () => {
                    setText('');
                    toast.show(t('inbox.composer.noteAdded'), 'success');
                },
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            });
            return;
        }
        if (file) {
            onSendMedia({ ...file, caption: body || undefined });
            setFile(null);
            setText('');
            haptics.tap();
            return;
        }
        if (!body) return;
        onSend(body);
        setText('');
        haptics.tap();
    };

    const inputStyle = {
        flex: 1,
        maxHeight: 140,
        minHeight: 44,
        paddingHorizontal: spacing.md,
        paddingTop: 11,
        paddingBottom: 11,
        color: colors.text,
        fontFamily: typography.body.fontFamily,
        fontSize: typography.body.fontSize,
        lineHeight: typography.body.lineHeight,
    } as const;

    return (
        <View
            style={{
                borderTopWidth: 1,
                borderTopColor: colors.border,
                backgroundColor: colors.surface,
                paddingHorizontal: spacing.sm,
                paddingTop: spacing.sm,
                gap: spacing.sm,
            }}
        >
            {canReply ? (
                <View style={{ paddingHorizontal: spacing.xs }}>
                    <SegmentedControl
                        testID="composer-mode"
                        label={t('inbox.composer.modeLabel')}
                        value={mode}
                        onChange={setMode}
                        options={[
                            {
                                value: 'reply',
                                label: t('inbox.composer.reply'),
                            },
                            { value: 'note', label: t('inbox.composer.note') },
                        ]}
                    />
                </View>
            ) : null}
            {mode === 'reply' && !canReply ? (
                <Text variant="caption" color="textMuted">
                    {t('inbox.composer.noReplyPermission')}
                </Text>
            ) : null}
            {mode === 'reply' && canReply && !windowOpen ? (
                <Banner
                    testID="window-closed"
                    tone="warning"
                    icon={LayoutTemplate}
                    title={t('inbox.thread.windowClosed')}
                    body={t('inbox.thread.windowClosedBody')}
                    action={
                        <Button
                            testID="composer-template"
                            label={t('inbox.thread.sendTemplate')}
                            icon={LayoutTemplate}
                            onPress={onTemplate}
                        />
                    }
                />
            ) : null}
            {quickMatches.length ? (
                <View
                    style={{
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceRaised,
                    }}
                >
                    {quickMatches.slice(0, 4).map((r) => (
                        <ListRow
                            key={r.id}
                            title={`/${r.shortcut}`}
                            subtitle={r.text}
                            onPress={() => setText(r.text)}
                        />
                    ))}
                </View>
            ) : null}
            {mentionMatches.length ? (
                <View
                    style={{
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceRaised,
                    }}
                >
                    {mentionMatches.map((m) => (
                        <ListRow
                            key={m.id}
                            title={m.name}
                            subtitle={m.email}
                            accessibilityHint={t('inbox.composer.mentionHint', {
                                name: m.name,
                            })}
                            leading={<Avatar name={m.name} size={28} />}
                            onPress={() => {
                                const next = insertMention(text, mention!, m);
                                setText(next.text);
                                setCursor(next.cursor);
                            }}
                        />
                    ))}
                </View>
            ) : null}
            {file ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        padding: spacing.sm,
                        borderRadius: radius.lg,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    {file.kind === 'document' ? (
                        <FileText color={colors.primary} size={18} />
                    ) : (
                        <Images color={colors.primary} size={18} />
                    )}
                    <Text variant="label" numberOfLines={1} style={{ flex: 1 }}>
                        {file.filename}
                    </Text>
                    <IconButton
                        icon={X}
                        label={t('common.remove')}
                        size={16}
                        onPress={() => setFile(null)}
                    />
                </View>
            ) : null}
            {replyBlocked ? null : (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'flex-end',
                        gap: spacing.xs,
                    }}
                >
                    {mode === 'reply' ? (
                        <>
                            <IconButton
                                testID="composer-attach"
                                icon={Paperclip}
                                label={t('inbox.composer.attach')}
                                tone="textMuted"
                                onPress={() => setAttach(true)}
                            />
                            <IconButton
                                testID="composer-quick"
                                icon={Zap}
                                label={t('inbox.composer.quickReplies')}
                                tone="textMuted"
                                onPress={() => setQuickOpen(true)}
                            />
                        </>
                    ) : (
                        <View
                            style={{
                                width: 44,
                                height: 44,
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <StickyNote color={colors.warning} size={20} />
                        </View>
                    )}
                    <View
                        style={{
                            flex: 1,
                            borderRadius: radius.xl,
                            backgroundColor:
                                mode === 'note'
                                    ? colors.surfaceSunken
                                    : colors.background,
                            borderWidth: 1,
                            borderColor:
                                mode === 'note'
                                    ? colors.warning
                                    : colors.border,
                        }}
                    >
                        <TextInput
                            testID="composer-input"
                            value={text}
                            onChangeText={setText}
                            onSelectionChange={(e) =>
                                setCursor(e.nativeEvent.selection.end)
                            }
                            placeholder={
                                file
                                    ? t('inbox.composer.caption')
                                    : mode === 'note'
                                      ? t('inbox.composer.notePlaceholder')
                                      : t('inbox.composer.placeholder')
                            }
                            placeholderTextColor={colors.textMuted}
                            accessibilityLabel={
                                mode === 'note'
                                    ? t('inbox.composer.notePlaceholder')
                                    : t('inbox.composer.placeholder')
                            }
                            multiline
                            maxLength={mode === 'note' ? 4000 : 4096}
                            style={inputStyle}
                            selectionColor={colors.primary}
                        />
                    </View>
                    <PressableScale
                        testID="composer-send"
                        role="button"
                        accessibilityLabel={
                            mode === 'note'
                                ? t('inbox.composer.sendNote')
                                : t('inbox.composer.send')
                        }
                        accessibilityState={{
                            disabled: !text.trim() && !file,
                        }}
                        disabled={(!text.trim() && !file) || note.isPending}
                        onPress={send}
                        style={{
                            width: 44,
                            height: 44,
                            borderRadius: 22,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor:
                                text.trim() || file
                                    ? mode === 'note'
                                        ? colors.warning
                                        : colors.primary
                                    : colors.surfaceSunken,
                        }}
                    >
                        {mode === 'note' ? (
                            <StickyNote
                                color={
                                    text.trim()
                                        ? colors.onWarning
                                        : colors.textMuted
                                }
                                size={18}
                            />
                        ) : (
                            <SendHorizontal
                                color={
                                    text.trim() || file
                                        ? colors.onPrimary
                                        : colors.textMuted
                                }
                                size={18}
                            />
                        )}
                    </PressableScale>
                </View>
            )}
            <Sheet
                visible={attach}
                onClose={() => setAttach(false)}
                title={t('inbox.composer.attach')}
            >
                <ListRow
                    title={t('inbox.composer.camera')}
                    leading={<Camera color={colors.primary} size={20} />}
                    onPress={() => void fromCamera()}
                />
                <ListRow
                    title={t('inbox.composer.photos')}
                    leading={<Images color={colors.primary} size={20} />}
                    onPress={() => void fromLibrary()}
                />
                <ListRow
                    title={t('inbox.composer.document')}
                    leading={<FileText color={colors.primary} size={20} />}
                    onPress={() => void fromFiles()}
                />
                {onSendRaw && can('library.read') ? (
                    <ListRow
                        testID="composer-media-library"
                        title={t('inbox.composer.mediaLibrary')}
                        leading={<Library color={colors.primary} size={20} />}
                        onPress={() => {
                            setAttach(false);
                            setLibraryOpen(true);
                        }}
                    />
                ) : null}
            </Sheet>
            {onSendRaw ? (
                <LibraryPicker
                    visible={libraryOpen}
                    onClose={() => setLibraryOpen(false)}
                    kinds={['image', 'video', 'document', 'audio']}
                    onPick={(asset) => {
                        const caption = text.trim();
                        onSendRaw(
                            libraryReply(asset, caption),
                            caption || asset.name,
                        );
                        if (caption) setText('');
                    }}
                />
            ) : null}
            <QuickRepliesSheet
                visible={quickOpen}
                onClose={() => setQuickOpen(false)}
                ws={ws}
                onPick={(reply) =>
                    setText((cur) => (cur ? `${cur} ${reply}` : reply))
                }
            />
        </View>
    );
}
