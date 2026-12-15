import { RNHostView } from '@expo/ui';
import { useRouter } from 'expo-router';
import {
    BellOff,
    CalendarDays,
    Megaphone,
    MessageCircle,
    MessageSquareText,
    Pencil,
    Phone,
    StickyNote,
    Tag as TagIcon,
    Truck,
    UserRound,
    UserX,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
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
    MAX_FONT_SCALE,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    useContact,
    useContactHistory,
    useContactNotes,
    useDeleteContact,
    useDeleteNote,
    useUpdateContact,
} from './api';
import { ContactFormSheet } from './contact-form';
import {
    displayName,
    formatAddress,
    messageTarget,
    VAR_KEYS,
    type Contact,
} from './helpers';
import { addressBookName } from './label';
import { AddNoteSheet, NoteSheet } from './note-sheets';
import { useFormatDate } from './parts';
import { TagChip, TagSheet } from './tag-picker';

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
    const deleteNote = useDeleteNote(c.id);
    const update = useUpdateContact(c.id);
    const remove = useDeleteContact(c.id);
    const tags = useTags();
    // `n` counts the openings: each starts from the contact as it is.
    const [tagSheet, setTagSheet] = useState({ open: false, n: 0 });
    const [form, setForm] = useState({ open: false, n: 0 });
    const [noteSheet, setNoteSheet] = useState(false);
    const [note, setNote] = useState<{
        open: boolean;
        note: Schemas['Note'] | null;
    }>({ open: false, note: null });
    const name = displayName(t, c);
    const bookName = addressBookName(c);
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

    const saveTags = (names: string[]) =>
        update.mutate(
            { tags: names },
            {
                onSuccess: () => {
                    setTagSheet((v) => ({ ...v, open: false }));
                    toast.show(t('contacts.saved'), 'success');
                },
            },
        );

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
                                {formatAddress(c)}
                            </Text>
                            {bookName ? (
                                <Text
                                    testID="contact-address-book"
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        {
                                            color: colors.textMuted,
                                            textAlign: 'center',
                                        },
                                    ]}
                                >
                                    {t('contacts.addressBook', {
                                        name: bookName,
                                    })}
                                </Text>
                            ) : null}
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
                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignSelf: 'stretch',
                                    gap: spacing.sm,
                                    marginTop: spacing.md,
                                }}
                            >
                                {canInbox ? (
                                    <HeadAction
                                        testID="contact-message"
                                        icon={MessageCircle}
                                        label={t('contacts.messageShort')}
                                        hint={t('contacts.messageHint')}
                                        onPress={message}
                                    />
                                ) : null}
                                {c.phone ? (
                                    <HeadAction
                                        testID="contact-call"
                                        icon={Phone}
                                        label={t('contacts.call')}
                                        onPress={() =>
                                            void Linking.openURL(
                                                `tel:${c.phone}`,
                                            )
                                        }
                                    />
                                ) : null}
                                {canUpdate ? (
                                    <HeadAction
                                        testID="contact-note-add"
                                        icon={StickyNote}
                                        label={t('contacts.note')}
                                        hint={t('contacts.addNote')}
                                        onPress={() => setNoteSheet(true)}
                                    />
                                ) : null}
                                {canUpdate ? (
                                    <HeadAction
                                        testID="contact-edit"
                                        icon={Pencil}
                                        label={t('common.edit')}
                                        onPress={() =>
                                            setForm((v) => ({
                                                open: true,
                                                n: v.n + 1,
                                            }))
                                        }
                                    />
                                ) : null}
                            </View>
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

                <FormSection title={t('contacts.tags')}>
                    {c.tags.length ? (
                        <RNHostView matchContents={{ vertical: true }}>
                            <View
                                style={{
                                    flexDirection: 'row',
                                    flexWrap: 'wrap',
                                    gap: spacing.sm,
                                    paddingVertical: spacing.sm,
                                }}
                            >
                                {c.tags.map((tag) => (
                                    <TagChip
                                        key={tag.id}
                                        name={tag.name}
                                        color={tag.color}
                                    />
                                ))}
                            </View>
                        </RNHostView>
                    ) : null}
                    {canUpdate ? (
                        <FormItem
                            testID="contact-edit-tags"
                            title={
                                c.tags.length
                                    ? t('contacts.editTags')
                                    : t('contacts.chooseTags')
                            }
                            tone="accent"
                            leading={icon(TagIcon)}
                            onPress={() =>
                                setTagSheet((v) => ({ open: true, n: v.n + 1 }))
                            }
                        />
                    ) : null}
                </FormSection>

                <FormSection title={t('contacts.consent')}>
                    <FormItem
                        title={t('contacts.marketing')}
                        leading={icon(Megaphone, colors.textMuted)}
                        trailing={consentLabel(c.consent.marketing.status)}
                    />
                    <FormItem
                        title={t('contacts.service')}
                        leading={icon(Truck, colors.textMuted)}
                        trailing={consentLabel(c.consent.service.status)}
                    />
                </FormSection>

                <FormSection title={t('contacts.customFields')}>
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
                    <FormSection title={t('contacts.history')}>
                        {history.isPending ? (
                            <FormItem title={t('common.loading')} />
                        ) : (
                            conversations.map((conv) => (
                                <FormItem
                                    key={conv.id}
                                    testID={`contact-conversation-${conv.id}`}
                                    leading={icon(
                                        MessageSquareText,
                                        colors.textMuted,
                                    )}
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

                <FormSection title={t('contacts.notes')}>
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
                                leading={icon(StickyNote, colors.textMuted)}
                                onPress={() => setNote({ open: true, note: n })}
                            />
                        ))
                    )}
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
                        leading={icon(CalendarDays, colors.textMuted)}
                        trailing={formatDate(c.created_at)}
                    />
                    {c.last_inbound_at ? (
                        <FormItem
                            title={t('contacts.lastMessageLabel')}
                            leading={icon(MessageCircle, colors.textMuted)}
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
                key={`tags-${tagSheet.n}`}
                visible={tagSheet.open}
                onClose={() => {
                    update.reset();
                    setTagSheet((v) => ({ ...v, open: false }));
                }}
                subtitle={name}
                tags={tags.data}
                initial={c.tags.map((tag) => tag.name)}
                onSave={saveTags}
                saving={update.isPending}
                error={update.isError ? errorMessage(t, update.error) : null}
            />
            <ContactFormSheet
                key={`form-${form.n}`}
                visible={form.open}
                contact={c}
                onClose={() => setForm((v) => ({ ...v, open: false }))}
                onSaved={() => {
                    setForm((v) => ({ ...v, open: false }));
                    toast.show(t('contacts.saved'), 'success');
                }}
            />
            <AddNoteSheet
                contactId={c.id}
                name={name}
                visible={noteSheet}
                onClose={() => setNoteSheet(false)}
                onSaved={() => {
                    setNoteSheet(false);
                    toast.show(t('contacts.noteAdded'), 'success');
                }}
            />
            <NoteSheet
                key={note.note?.id}
                note={note.note}
                visible={note.open}
                onClose={() => setNote((v) => ({ ...v, open: false }))}
                onDelete={
                    canUpdate
                        ? (noteId) => {
                              setNote((v) => ({ ...v, open: false }));
                              deleteNote.mutate(noteId, {
                                  onError: (err) =>
                                      toast.show(errorMessage(t, err), 'error'),
                              });
                          }
                        : undefined
                }
            />
        </View>
    );
}

/** One of the round actions under the contact's name. */
function HeadAction({
    icon: Icon,
    label,
    hint,
    onPress,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    hint?: string;
    onPress: () => void;
    testID?: string;
}) {
    const { colors, radius } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityHint={hint}
            onPress={onPress}
            style={({ pressed }) => ({
                flex: 1,
                minHeight: 60,
                gap: 4,
                paddingVertical: 10,
                paddingHorizontal: 4,
                borderRadius: radius.xl,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.primarySoft,
                opacity: pressed ? 0.6 : 1,
            })}
        >
            <Icon color={colors.onPrimarySoft} size={20} />
            <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                maxFontSizeMultiplier={1.3}
                style={[
                    systemType.caption,
                    { color: colors.onPrimarySoft, fontWeight: '600' },
                ]}
            >
                {label}
            </Text>
        </Pressable>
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
