import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
    FileText,
    Images,
    Keyboard,
    Plus,
    SendHorizontal,
    StickyNote,
    Trash2,
    TriangleAlert,
    X,
} from 'lucide-react-native';
import {
    useCallback,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
    type ComponentRef,
    type Ref,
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
import { useCan, useMe, useUsers } from '@/api/use-api';
import { useDepartmentsMode } from '@/features/departments/api';
import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { useFetchLibraryAsset, type MediaAsset } from '@/features/library/api';
import { LibraryPicker } from '@/features/library/picker';
import { useI18n } from '@/i18n/i18n';
import type { OutboxMedia } from '@/outbox/outbox';
import { Avatar, MAX_FONT_SCALE, systemType, useToast } from '@/ui/kit';

import { useCreateNote, useTypingSignal } from '../api';
import { libraryReply } from '../library-reply';
import {
    insertMention,
    matchMembers,
    mentionCandidates,
    mentionAt,
    type Member,
} from '../mentions';
import {
    matchQuickReplies,
    renderQuickReply,
    slashQuery,
    useQuickReplies,
    type QuickReply,
} from '../quick-replies';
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

/** WhatsApp's limit for the text sent with a file. */
const MAX_CAPTION = 1024;

/** The composer grows up to this many lines, then scrolls. */
const MAX_LINES = 6;

/** What the attachment panel asks of the composer. */
export type ComposerHandle = {
    attach: (
        from: 'camera' | 'photos' | 'document' | 'library' | 'note',
    ) => void;
    /**
     * Adds a quick reply (variables filled) with its file and brings the
     * keyboard back.
     */
    insert: (reply: QuickReply) => void;
};

const attachButton = {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
} as const;

/**
 * WhatsApp's composer: "+" swaps the keyboard for the attachment panel (it
 * becomes a keyboard button while that is open), a growing
 * multi-line field (emoji from the system keyboard), "/" quick replies,
 * the quoted message when replying, and send, or a hold-to-record mic
 * while the field is empty. In note mode it writes internal notes with
 * @mentions instead.
 */
export function ChatComposer({
    conversationId,
    palette,
    contactName,
    replyTo,
    onCancelReply,
    onSend,
    onSendMedia,
    onSendRaw,
    panelOpen,
    onOpenPanel,
    onFocus,
    bottomInset,
    noteOnly = false,
    onExitNote,
    ref,
}: {
    /** The window is closed: only internal notes (Back leaves note mode). */
    noteOnly?: boolean;
    onExitNote?: () => void;
    conversationId: string;
    palette: ChatPalette;
    contactName: string;
    replyTo?: Quote | null;
    onCancelReply: () => void;
    onSend: (text: string) => void;
    onSendMedia: (media: OutboxMedia) => void;
    /** A ready reply body (a media library file). */
    onSendRaw: (body: Record<string, unknown>, preview: string) => void;
    /** The attachment panel is open: "+" is a keyboard button. */
    panelOpen: boolean;
    onOpenPanel: () => void;
    /** The keyboard is about to come. */
    onFocus: () => void;
    bottomInset: number;
    ref?: Ref<ComposerHandle>;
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
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [file, setFile] = useState<OutboxMedia | null>(null);
    // The library file of a quick reply: sent with the text, as in the panel.
    const [asset, setAsset] = useState<MediaAsset | null>(null);
    const [assetState, setAssetState] = useState<'idle' | 'loading' | 'failed'>(
        'idle',
    );
    const wantedAsset = useRef<string | null>(null);
    const fetchAsset = useFetchLibraryAsset();
    const dropAsset = () => {
        wantedAsset.current = null;
        setAsset(null);
        setAssetState('idle');
    };
    const [voice, setVoice] = useState<VoiceState>({
        recording: false,
        ms: 0,
        cancelling: false,
    });
    const input = useRef<ComponentRef<typeof TextInput>>(null);
    const note = useCreateNote(conversationId);
    const quick = useQuickReplies();
    const me = useMe();
    // {{contact.name}} and {{agent.name}} of a quick reply.
    const fill = (body: string) =>
        renderQuickReply(body, contactName, me.data?.user.name ?? '');
    const signalTyping = useTypingSignal(conversationId);
    const users = useUsers();
    const departments = useDepartmentsMode();
    // Departments mode with department notes: "@code" mentions a department.
    const notesOn =
        me.data?.tenant?.plan?.extensions?.['departments-notes'] === 'active';
    const members: Member[] = useMemo(
        () =>
            mentionCandidates(
                (users.data ?? []).map((u) => ({
                    id: u.id,
                    name: u.name,
                    email: u.email,
                })),
                departments?.departments ?? [],
                notesOn,
            ),
        [users.data, departments, notesOn],
    );
    const onVoiceState = useCallback((s: VoiceState) => setVoice(s), []);

    const loadingAsset = mode === 'reply' && assetState === 'loading';
    const slash =
        mode === 'reply' && !file && !asset && !loadingAsset
            ? slashQuery(text)
            : null;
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
        dropAsset();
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

    const chooseQuick = (reply: QuickReply, before = '') => {
        const body = [before, fill(reply.body)].filter(Boolean).join(' ');
        const id = reply.media_asset_id;
        // Also a reply without a file that is added to one with a file.
        const withFile = Boolean(id || asset || loadingAsset);
        if (withFile && body.length > MAX_CAPTION)
            toast.show(t('inbox.quick.truncated'), 'info');
        setText(withFile ? body.slice(0, MAX_CAPTION) : body);
        if (!id) return;
        setFile(null);
        setAsset(null);
        setAssetState('loading');
        wantedAsset.current = id;
        fetchAsset(id).then(
            (found) => {
                if (wantedAsset.current !== id) return; // dropped meanwhile
                setAsset(found);
                setAssetState('idle');
            },
            () => {
                if (wantedAsset.current === id) setAssetState('failed');
            },
        );
    };
    const takeNote = () => {
        setMode('note');
        setFile(null);
        dropAsset();
        onCancelReply();
        input.current?.focus();
    };
    useImperativeHandle(ref, () => ({
        attach: (from) => {
            if (from === 'camera') void fromCamera();
            else if (from === 'photos') void fromPhotos();
            else if (from === 'document') void fromFiles();
            else if (from === 'library') setLibraryOpen(true);
            else takeNote();
        },
        insert: (reply) => {
            chooseQuick(reply, text);
            input.current?.focus();
        },
    }));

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
        if (asset) {
            onSendRaw(
                {
                    ...libraryReply(asset, body),
                    ...(replyTo ? { reply_to: replyTo.wamid } : {}),
                },
                body || asset.name,
            );
            // WhatsApp shows no text with audio: it goes on its own.
            if (body && asset.kind === 'audio') onSend(body);
            if (replyTo) onCancelReply();
            dropAsset();
            setText('');
            haptics.tap();
            return;
        }
        if (!body) return;
        onSend(body);
        dropAsset();
        setText('');
        haptics.tap();
    };

    const empty = (!text.trim() && !file && !asset) || loadingAsset;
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
                            accessibilityLabel={`/${r.shortcut}: ${r.body}`}
                            onPress={() => chooseQuick(r)}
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
                                {r.body}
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
                                    {m.department
                                        ? `@${m.name} · ${m.department}`
                                        : m.email}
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
            {file || asset || assetState !== 'idle' ? (
                <View
                    testID="composer-file"
                    accessibilityLiveRegion="polite"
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
                    {assetState === 'failed' ? (
                        <TriangleAlert color={colors.danger} size={18} />
                    ) : (file ?? asset)?.kind === 'document' ? (
                        <FileText color={colors.primary} size={18} />
                    ) : (
                        <Images color={colors.primary} size={18} />
                    )}
                    <Text
                        numberOfLines={assetState === 'failed' ? 3 : 1}
                        style={[
                            systemType.subhead,
                            { color: colors.text, flex: 1 },
                        ]}
                    >
                        {assetState === 'failed'
                            ? t('inbox.quick.fileFailed')
                            : assetState === 'loading'
                              ? t('inbox.quick.fileLoading')
                              : (file?.filename ?? asset?.name)}
                    </Text>
                    <Pressable
                        role="button"
                        accessibilityLabel={t('common.remove')}
                        onPress={() => {
                            setFile(null);
                            dropAsset();
                        }}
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
                {voice.recording ? null : noteMode ? (
                    <Pressable
                        testID="composer-exit-note"
                        role="button"
                        accessibilityLabel={t('inbox.attach.exitNote')}
                        disabled={!canReply}
                        onPress={() => setMode('reply')}
                        style={attachButton}
                    >
                        <StickyNote color={palette.noteBorder} size={24} />
                    </Pressable>
                ) : (
                    <Pressable
                        testID="composer-attach"
                        role="button"
                        accessibilityLabel={
                            panelOpen
                                ? t('inbox.attach.keyboard')
                                : t('inbox.attach.title')
                        }
                        accessibilityState={{ expanded: panelOpen }}
                        onPress={() =>
                            panelOpen ? input.current?.focus() : onOpenPanel()
                        }
                        style={attachButton}
                    >
                        {panelOpen ? (
                            <Keyboard color={colors.primary} size={26} />
                        ) : (
                            <Plus color={colors.primary} size={28} />
                        )}
                    </Pressable>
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
                            onChangeText={(next) => {
                                setText(next);
                                if (next && !noteMode) signalTyping();
                            }}
                            onFocus={onFocus}
                            onSelectionChange={(e) =>
                                setCursor(e.nativeEvent.selection.end)
                            }
                            placeholder={
                                file || asset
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
                            maxLength={
                                noteMode
                                    ? 4000
                                    : asset || loadingAsset
                                      ? MAX_CAPTION
                                      : 4096
                            }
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
        </View>
    );
}
