import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
    FileText,
    Images,
    Plus,
    SendHorizontal,
    StickyNote,
    Trash2,
    X,
} from 'lucide-react-native';
import {
    useCallback,
    useMemo,
    useRef,
    useState,
    type ComponentRef,
} from 'react';
import {
    Linking,
    Platform,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
} from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useUsers } from '@/api/use-api';
import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { LibraryPicker } from '@/features/library/picker';
import { useI18n } from '@/i18n/i18n';
import type { OutboxMedia } from '@/outbox/outbox';
import {
    ActionMenu,
    Avatar,
    MAX_FONT_SCALE,
    systemType,
    useToast,
    type MenuItem,
} from '@/ui/kit';

import { useCreateNote } from '../api';
import { libraryReply } from '../library-reply';
import {
    insertMention,
    matchMembers,
    mentionAt,
    type Member,
} from '../mentions';
import {
    matchQuickReplies,
    slashQuery,
    useQuickReplies,
} from '../quick-replies';
import { QuickRepliesSheet } from '../quick-replies-sheet';
import { fmtTime } from '../media';
import { QuoteBlock } from './bubble';
import type { ChatPalette } from './palette';
import type { Quote } from './thread';
import { VoiceButton, type VoiceState } from './voice';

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

/** The composer grows up to this many lines, then scrolls. */
const MAX_LINES = 6;

/**
 * WhatsApp's composer: "+" for attachments and actions, a growing
 * multi-line field (emoji from the system keyboard), "/" quick replies,
 * the quoted message when replying, and send, or a hold-to-record mic
 * while the field is empty. In note mode it writes internal notes with
 * @mentions instead.
 */
export function ChatComposer({
    ws,
    conversationId,
    palette,
    contactName,
    replyTo,
    onCancelReply,
    onSend,
    onSendMedia,
    onSendRaw,
    onTemplate,
    onOffer,
    bottomInset,
    noteOnly = false,
    onExitNote,
}: {
    /** The window is closed: only internal notes (Back leaves note mode). */
    noteOnly?: boolean;
    onExitNote?: () => void;
    ws: string;
    conversationId: string;
    palette: ChatPalette;
    contactName: string;
    replyTo?: Quote | null;
    onCancelReply: () => void;
    onSend: (text: string) => void;
    onSendMedia: (media: OutboxMedia) => void;
    /** A ready reply body (a media library file). */
    onSendRaw: (body: Record<string, unknown>, preview: string) => void;
    onTemplate: () => void;
    onOffer?: () => void;
    bottomInset: number;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const haptics = useHaptics();
    const { colors, scheme } = useTheme();
    const can = useCan();
    const canReply = can('conversations.reply');
    const [mode, setModeState] = useState<'reply' | 'note'>(
        canReply && !noteOnly ? 'reply' : 'note',
    );
    const setMode = (next: 'reply' | 'note') => {
        if (next === 'reply' && noteOnly) onExitNote?.();
        else setModeState(next);
    };
    const [text, setText] = useState('');
    const [cursor, setCursor] = useState(0);
    const [quickOpen, setQuickOpen] = useState(false);
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [file, setFile] = useState<OutboxMedia | null>(null);
    const [voice, setVoice] = useState<VoiceState>({
        recording: false,
        ms: 0,
        cancelling: false,
    });
    const input = useRef<ComponentRef<typeof TextInput>>(null);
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
    const onVoiceState = useCallback((s: VoiceState) => setVoice(s), []);

    const slash = mode === 'reply' ? slashQuery(text) : null;
    const quickMatches =
        slash !== null ? matchQuickReplies(quick.list, slash) : [];
    const mention = mode === 'note' ? mentionAt(text, cursor) : null;
    const mentionMatches = mention ? matchMembers(members, mention.query) : [];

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
        input.current?.focus();
    };

    const fromCamera = async () => {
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
    const fromPhotos = async () => {
        const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images', 'videos'],
            quality: 0.85,
        });
        if (!res.canceled && res.assets[0]) pickResult(res.assets[0]);
    };
    const fromFiles = async () => {
        const res = await DocumentPicker.getDocumentAsync({
            copyToCacheDirectory: true,
            multiple: false,
        });
        if (!res.canceled && res.assets[0]) pickResult(res.assets[0]);
    };

    const attachItems: MenuItem[] =
        mode === 'note'
            ? [
                  {
                      id: 'exit-note',
                      title: t('inbox.attach.exitNote'),
                      icon: 'arrowshape.turn.up.left',
                      hidden: !canReply,
                  },
              ]
            : [
                  {
                      id: 'media',
                      title: '',
                      inline: true,
                      children: [
                          {
                              id: 'camera',
                              title: t('inbox.attach.camera'),
                              icon: 'camera',
                          },
                          {
                              id: 'photos',
                              title: t('inbox.attach.photos'),
                              icon: 'photo.on.rectangle',
                          },
                          {
                              id: 'document',
                              title: t('inbox.attach.document'),
                              icon: 'doc',
                          },
                          {
                              id: 'library',
                              title: t('inbox.attach.library'),
                              icon: 'rectangle.stack',
                              hidden: !can('library.read'),
                          },
                      ],
                  },
                  {
                      id: 'more',
                      title: '',
                      inline: true,
                      children: [
                          {
                              id: 'template',
                              title: t('inbox.attach.template'),
                              icon: 'text.bubble',
                          },
                          {
                              id: 'offer',
                              title: t('inbox.attach.offer'),
                              icon: 'gift',
                              hidden: !onOffer,
                          },
                          {
                              id: 'quick',
                              title: t('inbox.attach.quick'),
                              icon: 'bolt',
                          },
                          {
                              id: 'note',
                              title: t('inbox.attach.note'),
                              icon: 'note.text',
                          },
                      ],
                  },
              ];
    const onAttach = (id: string) => {
        switch (id) {
            case 'camera':
                void fromCamera();
                break;
            case 'photos':
                void fromPhotos();
                break;
            case 'document':
                void fromFiles();
                break;
            case 'library':
                setLibraryOpen(true);
                break;
            case 'template':
                onTemplate();
                break;
            case 'offer':
                onOffer?.();
                break;
            case 'quick':
                setQuickOpen(true);
                break;
            case 'note':
                setMode('note');
                setFile(null);
                onCancelReply();
                input.current?.focus();
                break;
            case 'exit-note':
                setMode('reply');
                break;
        }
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

    const empty = !text.trim() && !file;
    const noteMode = mode === 'note';
    const showVoice = !noteMode && empty && canReply;
    const lineHeight = systemType.body.lineHeight ?? 22;
    const popover = {
        marginHorizontal: 8,
        marginBottom: 6,
        borderRadius: 12,
        backgroundColor: colors.surfaceRaised,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden' as const,
        maxHeight: 220,
    };

    return (
        <View
            testID="composer"
            style={{
                paddingTop: 6,
                paddingBottom: bottomInset + 6,
                paddingHorizontal: 6,
                backgroundColor: scheme === 'dark' ? colors.surface : '#F6F6F8',
                borderTopWidth: Platform.OS === 'ios' ? 0.5 : 1,
                borderTopColor: colors.border,
            }}
        >
            {quickMatches.length ? (
                <ScrollView
                    style={popover}
                    keyboardShouldPersistTaps="always"
                    testID="quick-suggestions"
                >
                    {quickMatches.slice(0, 6).map((r) => (
                        <Pressable
                            key={r.id}
                            role="button"
                            accessibilityLabel={`/${r.shortcut}: ${r.text}`}
                            onPress={() => setText(r.text)}
                            style={({ pressed }) => ({
                                paddingHorizontal: 14,
                                paddingVertical: 10,
                                backgroundColor: pressed
                                    ? colors.surfaceSunken
                                    : 'transparent',
                            })}
                        >
                            <Text
                                style={[
                                    systemType.subhead,
                                    {
                                        color: colors.primary,
                                        fontWeight: '600',
                                    },
                                ]}
                            >
                                /{r.shortcut}
                            </Text>
                            <Text
                                numberOfLines={2}
                                style={[
                                    systemType.footnote,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {r.text}
                            </Text>
                        </Pressable>
                    ))}
                </ScrollView>
            ) : null}
            {mentionMatches.length ? (
                <ScrollView style={popover} keyboardShouldPersistTaps="always">
                    {mentionMatches.map((m) => (
                        <Pressable
                            key={m.id}
                            role="button"
                            accessibilityLabel={m.name}
                            accessibilityHint={t('inbox.composer.mentionHint', {
                                name: m.name,
                            })}
                            onPress={() => {
                                const next = insertMention(text, mention!, m);
                                setText(next.text);
                                setCursor(next.cursor);
                            }}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 10,
                                paddingHorizontal: 14,
                                paddingVertical: 8,
                            }}
                        >
                            <Avatar name={m.name} size={28} />
                            <View style={{ flex: 1 }}>
                                <Text
                                    style={[
                                        systemType.subhead,
                                        { color: colors.text },
                                    ]}
                                >
                                    {m.name}
                                </Text>
                                <Text
                                    style={[
                                        systemType.caption,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {m.email}
                                </Text>
                            </View>
                        </Pressable>
                    ))}
                </ScrollView>
            ) : null}
            {replyTo && !noteMode ? (
                <View
                    testID="reply-bar"
                    style={{ marginHorizontal: 4, marginBottom: 6 }}
                >
                    <QuoteBlock
                        quote={replyTo}
                        palette={palette}
                        contactName={contactName}
                        onCancel={
                            <Pressable
                                testID="reply-cancel"
                                role="button"
                                accessibilityLabel={t('inbox.chat.cancelReply')}
                                onPress={onCancelReply}
                                hitSlop={8}
                                style={{
                                    paddingHorizontal: 10,
                                    justifyContent: 'center',
                                }}
                            >
                                <X color={colors.textMuted} size={18} />
                            </Pressable>
                        }
                    />
                </View>
            ) : null}
            {noteMode ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        marginHorizontal: 6,
                        marginBottom: 6,
                    }}
                >
                    <StickyNote color={palette.noteBorder} size={14} />
                    <Text
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted, flex: 1 },
                        ]}
                    >
                        {canReply
                            ? t('inbox.attach.note')
                            : t('inbox.composer.noReplyPermission')}
                    </Text>
                    {canReply ? (
                        <Pressable
                            role="button"
                            accessibilityLabel={t('inbox.attach.exitNote')}
                            onPress={() => setMode('reply')}
                            hitSlop={8}
                        >
                            <X color={colors.textMuted} size={16} />
                        </Pressable>
                    ) : null}
                </View>
            ) : null}
            {file ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        marginHorizontal: 4,
                        marginBottom: 6,
                        padding: 8,
                        borderRadius: 10,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    {file.kind === 'document' ? (
                        <FileText color={colors.primary} size={18} />
                    ) : (
                        <Images color={colors.primary} size={18} />
                    )}
                    <Text
                        numberOfLines={1}
                        style={[
                            systemType.subhead,
                            { color: colors.text, flex: 1 },
                        ]}
                    >
                        {file.filename}
                    </Text>
                    <Pressable
                        role="button"
                        accessibilityLabel={t('common.remove')}
                        onPress={() => setFile(null)}
                        hitSlop={8}
                    >
                        <X color={colors.textMuted} size={16} />
                    </Pressable>
                </View>
            ) : null}
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'flex-end',
                    gap: 6,
                }}
            >
                {voice.recording ? null : (
                    <ActionMenu
                        testID="composer-attach"
                        label={t('inbox.attach.title')}
                        items={attachItems}
                        onSelect={onAttach}
                    >
                        <View
                            style={{
                                width: 40,
                                height: 44,
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            {noteMode ? (
                                <StickyNote
                                    color={palette.noteBorder}
                                    size={24}
                                />
                            ) : (
                                <Plus color={colors.primary} size={28} />
                            )}
                        </View>
                    </ActionMenu>
                )}
                {voice.recording ? (
                    <View
                        testID="voice-strip"
                        accessibilityLiveRegion="polite"
                        style={{
                            flex: 1,
                            minHeight: 44,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 10,
                            paddingHorizontal: 14,
                        }}
                    >
                        {voice.cancelling ? (
                            <Trash2 color={colors.danger} size={18} />
                        ) : (
                            <View
                                style={{
                                    width: 10,
                                    height: 10,
                                    borderRadius: 5,
                                    backgroundColor: colors.danger,
                                }}
                            />
                        )}
                        <Text
                            style={[
                                systemType.body,
                                {
                                    color: colors.text,
                                    fontVariant: ['tabular-nums'],
                                },
                            ]}
                        >
                            {fmtTime(voice.ms / 1000)}
                        </Text>
                        <Text
                            numberOfLines={1}
                            style={[
                                systemType.subhead,
                                {
                                    color: voice.cancelling
                                        ? colors.danger
                                        : colors.textMuted,
                                    flex: 1,
                                    textAlign: 'right',
                                },
                            ]}
                        >
                            ‹ {t('inbox.voice.slideCancel')}
                        </Text>
                    </View>
                ) : (
                    <View
                        style={{
                            flex: 1,
                            borderRadius: 22,
                            backgroundColor: noteMode
                                ? palette.noteBg
                                : colors.surfaceRaised,
                            borderWidth: noteMode ? 1 : 0.5,
                            borderColor: noteMode
                                ? palette.noteBorder
                                : colors.border,
                            minHeight: 44,
                            justifyContent: 'center',
                        }}
                    >
                        <TextInput
                            ref={input}
                            testID="composer-input"
                            value={text}
                            onChangeText={setText}
                            onSelectionChange={(e) =>
                                setCursor(e.nativeEvent.selection.end)
                            }
                            placeholder={
                                file
                                    ? t('inbox.composer.caption')
                                    : noteMode
                                      ? t('inbox.composer.notePlaceholder')
                                      : t('inbox.composer.placeholder')
                            }
                            placeholderTextColor={colors.textMuted}
                            accessibilityLabel={
                                noteMode
                                    ? t('inbox.composer.notePlaceholder')
                                    : t('inbox.composer.placeholder')
                            }
                            multiline
                            maxLength={noteMode ? 4000 : 4096}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            selectionColor={colors.primary}
                            style={[
                                systemType.body,
                                {
                                    color: colors.text,
                                    paddingHorizontal: 14,
                                    paddingTop: Platform.OS === 'ios' ? 11 : 8,
                                    paddingBottom:
                                        Platform.OS === 'ios' ? 11 : 8,
                                    maxHeight: lineHeight * MAX_LINES + 22,
                                    textAlignVertical: 'center',
                                },
                            ]}
                        />
                    </View>
                )}
                {showVoice ? (
                    <VoiceButton
                        onRecorded={(media) => onSendMedia({ ...media })}
                        onState={onVoiceState}
                    />
                ) : (
                    <Pressable
                        testID="composer-send"
                        role="button"
                        accessibilityLabel={
                            noteMode
                                ? t('inbox.composer.sendNote')
                                : t('inbox.composer.send')
                        }
                        accessibilityState={{ disabled: empty }}
                        disabled={empty || note.isPending}
                        onPress={send}
                        style={{
                            width: 44,
                            height: 44,
                            borderRadius: 22,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: empty
                                ? colors.surfaceSunken
                                : noteMode
                                  ? colors.warning
                                  : colors.primary,
                        }}
                    >
                        {noteMode ? (
                            <StickyNote
                                color={
                                    empty ? colors.textMuted : colors.onWarning
                                }
                                size={18}
                            />
                        ) : (
                            <SendHorizontal
                                color={
                                    empty ? colors.textMuted : colors.onPrimary
                                }
                                size={20}
                            />
                        )}
                    </Pressable>
                )}
            </View>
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
