import { RNHostView } from '@expo/ui';
import { useRouter } from 'expo-router';
import {
    BellOff,
    MessageCircle,
    Pencil,
    StickyNote,
    Tag as TagIcon,
    UserRound,
    UserX,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Avatar,
    Form,
    FormItem,
    FormSection,
    HeaderTextButton,
    MAX_FONT_SCALE,
    NativeSheet,
    SheetField,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    useAddNote,
    useContact,
    useContactHistory,
    useContactNotes,
    useDeleteContact,
    useDeleteNote,
    useUpdateContact,
} from './api';
import {
    displayName,
    formatPhone,
    messageTarget,
    VAR_KEYS,
    type Contact,
} from './helpers';
import { useFormatDate } from './parts';
import { TagSheet } from './tag-picker';

/**
 * Everything about one contact as a native grouped list: who they are,
 * consent, tags, custom fields, their conversations and the team's notes,
 * with the actions the member's role allows.
 */
export function ContactDetail({
    id,
    onDeleted,
}: {
    id: string;
    /** After a delete (phones go back, tablets clear the selection). */
    onDeleted?: () => void;
}) {
    const t = useT();
    const contact = useContact(id);
    if (contact.isPending) return <StateView kind="loading" />;
    if (!contact.data)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, contact.error)}
                onRetry={() => void contact.refetch()}
            />
        );
    return <Loaded contact={contact.data} onDeleted={onDeleted} />;
}

function Loaded({
    contact: c,
    onDeleted,
}: {
    contact: Contact;
    onDeleted?: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const can = useCan();
    const formatDate = useFormatDate();
    const { colors, spacing } = useTheme();
    const canUpdate = can('contacts.update');
    const canDelete = can('contacts.delete');
    const canInbox = can('conversations.read') || can('conversations.read_all');
    const history = useContactHistory(c, canInbox);
    const notes = useContactNotes(c.id);
    const addNote = useAddNote(c.id);
    const deleteNote = useDeleteNote(c.id);
    const update = useUpdateContact(c.id);
    const remove = useDeleteContact(c.id);
    const tags = useTags();
    const [tagSheet, setTagSheet] = useState(false);
    const [tagDraft, setTagDraft] = useState<string[]>([]);
    const [noteSheet, setNoteSheet] = useState(false);
    const [note, setNote] = useState('');
    const name = displayName(c);
    const icon = (I: typeof Pencil, color = colors.primary) => (
        <I color={color} size={20} />
    );

    const message = () => {
        const target = messageTarget(c.id, history.data ?? []);
        if (target.kind === 'conversation')
            router.push(`/inbox/${target.id}` as never);
        else
            router.push({
                pathname: '/inbox/new',
                params: { contact: c.id },
            } as never);
    };

    const confirmDelete = () =>
        Alert.alert(
            t('contacts.deleteConfirm', { name }),
            t('contacts.deleteBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('common.delete'),
                    style: 'destructive',
                    onPress: () =>
                        remove.mutate(undefined, {
                            onSuccess: () => {
                                toast.show(
                                    t('contacts.deleted', { name }),
                                    'success',
                                );
                                onDeleted?.();
                            },
                            onError: (err) =>
                                toast.show(errorMessage(t, err), 'error'),
                        }),
                },
            ],
        );

    const saveTags = () =>
        update.mutate(
            { tags: tagDraft },
            {
                onSuccess: () => {
                    setTagSheet(false);
                    toast.show(t('contacts.saved'), 'success');
                },
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );

    const submitNote = () => {
        const body = note.trim();
        if (!body) return;
        addNote.mutate(body, {
            onSuccess: () => {
                setNote('');
                setNoteSheet(false);
                toast.show(t('contacts.noteAdded'), 'success');
            },
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });
    };

    const confirmDeleteNote = (noteId: string) =>
        Alert.alert(t('contacts.deleteNoteConfirm'), undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            {
                text: t('common.delete'),
                style: 'destructive',
                onPress: () =>
                    deleteNote.mutate(noteId, {
                        onError: (err) =>
                            toast.show(errorMessage(t, err), 'error'),
                    }),
            },
        ]);

    const attributes = Object.entries(c.attributes ?? {}).sort(([a], [b]) =>
        a.localeCompare(b),
    );
    const vars = VAR_KEYS.filter((k) => c[k]);
    const consentLabel = (s: string) =>
        t(`contacts.consentStatus.${s}` as MessageKey);
    const conversations = history.data ?? [];
    const noteList = notes.data ?? [];

    return (
        <View testID="contact-detail" style={{ flex: 1 }}>
            <Form>
                <FormSection>
                    <RNHostView matchContents={{ vertical: true }}>
                        <View
                            style={{
                                alignItems: 'center',
                                gap: 4,
                                paddingVertical: spacing.md,
                            }}
                        >
                            <Avatar name={name} size={84} />
                            <Text
                                role="heading"
                                selectable
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.title,
                                    {
                                        color: colors.text,
                                        textAlign: 'center',
                                        marginTop: spacing.sm,
                                    },
                                ]}
                            >
                                {name}
                            </Text>
                            <Text
                                selectable
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.callout,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {formatPhone(c.phone)}
                            </Text>
                            {c.email ? (
                                <Text
                                    selectable
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {c.email}
                                </Text>
                            ) : null}
                        </View>
                    </RNHostView>
                </FormSection>

                {c.opted_out ? (
                    <FormSection>
                        <FormItem
                            testID="contact-opted-out"
                            title={t('contacts.optedOut')}
                            subtitle={t('contacts.optedOutBody')}
                            leading={icon(BellOff, colors.warning)}
                        />
                    </FormSection>
                ) : null}

                {canInbox || canUpdate ? (
                    <FormSection>
                        {canInbox ? (
                            <FormItem
                                testID="contact-message"
                                title={t('contacts.message')}
                                tone="accent"
                                leading={icon(MessageCircle)}
                                onPress={message}
                            />
                        ) : null}
                        {canUpdate ? (
                            <FormItem
                                testID="contact-edit"
                                title={t('common.edit')}
                                tone="accent"
                                leading={icon(Pencil)}
                                onPress={() =>
                                    router.push({
                                        pathname: '/contacts/edit',
                                        params: { id: c.id },
                                    } as never)
                                }
                            />
                        ) : null}
                    </FormSection>
                ) : null}

                <FormSection title={t('contacts.tags')}>
                    <FormItem
                        title={
                            c.tags.length
                                ? c.tags.map((tag) => tag.name).join(', ')
                                : t('contacts.noTags')
                        }
                        leading={icon(TagIcon, colors.textMuted)}
                    />
                    {canUpdate ? (
                        <FormItem
                            testID="contact-edit-tags"
                            title={t('contacts.editTags')}
                            tone="accent"
                            onPress={() => {
                                setTagDraft(c.tags.map((tag) => tag.id));
                                setTagSheet(true);
                            }}
                        />
                    ) : null}
                </FormSection>

                <FormSection title={t('contacts.consent')}>
                    <FormItem
                        title={t('contacts.marketing')}
                        trailing={consentLabel(c.consent.marketing.status)}
                    />
                    <FormItem
                        title={t('contacts.service')}
                        trailing={consentLabel(c.consent.service.status)}
                    />
                </FormSection>

                <FormSection
                    title={t('contacts.customFields')}
                    footer={
                        attributes.length === 0 && vars.length === 0
                            ? t('contacts.noCustomFields')
                            : undefined
                    }
                >
                    {attributes.map(([k, v]) => (
                        <FormItem key={k} title={k} trailing={v} />
                    ))}
                    {vars.map((k) => (
                        <FormItem
                            key={k}
                            title={t('contacts.variable', { n: k.slice(3) })}
                            trailing={c[k] ?? ''}
                        />
                    ))}
                </FormSection>

                {canInbox ? (
                    <FormSection
                        title={t('contacts.history')}
                        footer={
                            !history.isPending && conversations.length === 0
                                ? t('contacts.noHistory')
                                : undefined
                        }
                    >
                        {history.isPending ? (
                            <FormItem title={t('common.loading')} />
                        ) : (
                            conversations.map((conv) => (
                                <FormItem
                                    key={conv.id}
                                    testID={`contact-conversation-${conv.id}`}
                                    title={
                                        conv.last_message?.body ||
                                        conv.phone_number.verified_name
                                    }
                                    subtitle={`${conv.phone_number.display_phone_number} · ${formatDate(conv.last_message_at, true)} · ${
                                        conv.status === 'open'
                                            ? t('contacts.conversationOpen')
                                            : t('contacts.conversationClosed')
                                    }`}
                                    chevron
                                    onPress={() =>
                                        router.push(
                                            `/inbox/${conv.id}` as never,
                                        )
                                    }
                                />
                            ))
                        )}
                    </FormSection>
                ) : null}

                <FormSection
                    title={t('contacts.notes')}
                    footer={
                        !notes.isPending && noteList.length === 0
                            ? t('contacts.noNotes')
                            : canUpdate && noteList.length > 0
                              ? t('contacts.noteDeleteHint')
                              : undefined
                    }
                >
                    {notes.isPending ? (
                        <FormItem title={t('common.loading')} />
                    ) : (
                        noteList.map((n) => (
                            <FormItem
                                key={n.id}
                                testID={`contact-note-${n.id}`}
                                title={n.body}
                                subtitle={t('contacts.noteBy', {
                                    name: n.author_name,
                                    time: formatDate(n.created_at, true),
                                })}
                                onPress={
                                    canUpdate
                                        ? () => confirmDeleteNote(n.id)
                                        : undefined
                                }
                            />
                        ))
                    )}
                    {canUpdate ? (
                        <FormItem
                            testID="contact-note-add"
                            title={t('contacts.addNote')}
                            tone="accent"
                            leading={icon(StickyNote)}
                            onPress={() => setNoteSheet(true)}
                        />
                    ) : null}
                </FormSection>

                <FormSection
                    footer={
                        !canUpdate && !canDelete
                            ? t('contacts.readOnly')
                            : undefined
                    }
                >
                    <FormItem
                        title={t('contacts.source')}
                        leading={icon(UserRound, colors.textMuted)}
                        trailing={t(
                            `contacts.sources.${c.source}` as MessageKey,
                        )}
                    />
                    <FormItem
                        title={t('contacts.addedLabel')}
                        trailing={formatDate(c.created_at)}
                    />
                    {c.last_inbound_at ? (
                        <FormItem
                            title={t('contacts.lastMessageLabel')}
                            trailing={formatDate(c.last_inbound_at, true)}
                        />
                    ) : null}
                </FormSection>

                {canDelete ? (
                    <FormSection>
                        <FormItem
                            testID="contact-delete"
                            title={t('contacts.delete')}
                            tone="destructive"
                            leading={icon(UserX, colors.danger)}
                            onPress={confirmDelete}
                        />
                    </FormSection>
                ) : null}
            </Form>

            <TagSheet
                visible={tagSheet}
                onClose={() => setTagSheet(false)}
                tags={tags.data ?? []}
                value={tagDraft}
                onChange={setTagDraft}
                onSave={saveTags}
                saving={update.isPending}
            />

            <NativeSheet
                visible={noteSheet}
                onClose={() => setNoteSheet(false)}
                title={t('contacts.addNote')}
                testID="note-sheet"
                headerRight={
                    <HeaderTextButton
                        testID="contact-note-save"
                        label={t('common.save')}
                        prominent
                        disabled={!note.trim()}
                        loading={addNote.isPending}
                        onPress={submitNote}
                    />
                }
            >
                <View style={{ paddingHorizontal: spacing.lg }}>
                    <SheetField
                        testID="contact-note-input"
                        label={t('contacts.notes')}
                        value={note}
                        onChangeText={setNote}
                        placeholder={t('contacts.notePlaceholder')}
                        multiline
                        maxLength={5000}
                    />
                </View>
            </NativeSheet>
        </View>
    );
}

/** The tablet detail pane before a contact is chosen. */
export function NoContactSelected() {
    const t = useT();
    return (
        <StateView
            kind="empty"
            icon={UserRound}
            title={t('contacts.selectContact')}
        />
    );
}
