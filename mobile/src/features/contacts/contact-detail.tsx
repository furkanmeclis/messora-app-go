import { useRouter } from 'expo-router';
import {
    BellOff,
    MessageCircle,
    Pencil,
    Tag as TagIcon,
    Trash2,
    UserX,
} from 'lucide-react-native';
import { useState } from 'react';
import {
    Alert,
    RefreshControl,
    ScrollView,
    TextInput,
    View,
} from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Avatar,
    Badge,
    Banner,
    Button,
    Card,
    Chip,
    EmptyState,
    ErrorState,
    IconButton,
    ListRow,
    LoadingState,
    Section,
    Text,
    useToast,
} from '@/ui';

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
import { InfoRow, useFormatDate } from './parts';
import { TagSheet } from './tag-picker';

/**
 * Everything about one contact: who they are, consent, tags, custom
 * fields, their conversations and the team's notes, with the actions the
 * member's role allows.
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
    if (contact.isPending) return <LoadingState />;
    if (!contact.data)
        return (
            <ErrorState
                body={errorMessage(t, contact.error)}
                onRetry={() => void contact.refetch()}
            />
        );
    return (
        <Loaded
            contact={contact.data}
            refreshing={contact.isRefetching}
            onRefresh={() => void contact.refetch()}
            onDeleted={onDeleted}
        />
    );
}

function Loaded({
    contact: c,
    refreshing,
    onRefresh,
    onDeleted,
}: {
    contact: Contact;
    refreshing: boolean;
    onRefresh: () => void;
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
    const [note, setNote] = useState('');
    const name = displayName(c);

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

    return (
        <ScrollView
            testID="contact-detail"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: spacing.xxxl }}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    tintColor={colors.primary}
                    colors={[colors.primary]}
                />
            }
        >
            <View
                style={{
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingHorizontal: spacing.lg,
                    paddingTop: spacing.lg,
                }}
            >
                <Avatar name={name} size={72} />
                <Text variant="title" align="center" selectable>
                    {name}
                </Text>
                <Text color="textMuted" selectable>
                    {formatPhone(c.phone)}
                </Text>
                {c.email ? (
                    <Text variant="caption" color="textMuted" selectable>
                        {c.email}
                    </Text>
                ) : null}
                <View
                    style={{
                        flexDirection: 'row',
                        gap: spacing.sm,
                        marginTop: spacing.sm,
                    }}
                >
                    {canInbox ? (
                        <Button
                            testID="contact-message"
                            label={t('contacts.message')}
                            icon={MessageCircle}
                            accessibilityHint={t('contacts.messageHint')}
                            onPress={message}
                        />
                    ) : null}
                    {canUpdate ? (
                        <Button
                            testID="contact-edit"
                            label={t('common.edit')}
                            icon={Pencil}
                            variant="secondary"
                            onPress={() =>
                                router.push({
                                    pathname: '/contacts/edit',
                                    params: { id: c.id },
                                } as never)
                            }
                        />
                    ) : null}
                </View>
            </View>

            {c.opted_out ? (
                <View
                    style={{
                        paddingHorizontal: spacing.lg,
                        marginTop: spacing.lg,
                    }}
                >
                    <Banner
                        testID="contact-opted-out"
                        tone="warning"
                        icon={BellOff}
                        title={t('contacts.optedOut')}
                        body={t('contacts.optedOutBody')}
                    />
                </View>
            ) : null}

            <Section title={t('contacts.tags')}>
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: spacing.sm,
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.sm,
                    }}
                >
                    {c.tags.length === 0 ? (
                        <Text
                            variant="caption"
                            color="textMuted"
                            style={{ flex: 1 }}
                        >
                            {t('contacts.noTags')}
                        </Text>
                    ) : (
                        c.tags.map((tag) => (
                            <Chip
                                key={tag.id}
                                label={tag.name}
                                color={tag.color}
                            />
                        ))
                    )}
                    {canUpdate ? (
                        <IconButton
                            testID="contact-edit-tags"
                            icon={TagIcon}
                            label={t('contacts.editTags')}
                            tone="primary"
                            onPress={() => {
                                setTagDraft(c.tags.map((tag) => tag.id));
                                setTagSheet(true);
                            }}
                        />
                    ) : null}
                </View>
            </Section>

            <Section title={t('contacts.consent')}>
                <InfoRow
                    label={t('contacts.marketing')}
                    value={consentLabel(c.consent.marketing.status)}
                />
                <InfoRow
                    label={t('contacts.service')}
                    value={consentLabel(c.consent.service.status)}
                />
            </Section>

            <Section title={t('contacts.customFields')}>
                {attributes.length === 0 && vars.length === 0 ? (
                    <Text
                        variant="caption"
                        color="textMuted"
                        style={{ padding: spacing.lg }}
                    >
                        {t('contacts.noCustomFields')}
                    </Text>
                ) : null}
                {attributes.map(([k, v]) => (
                    <InfoRow key={k} label={k} value={v} />
                ))}
                {vars.map((k) => (
                    <InfoRow
                        key={k}
                        label={t('contacts.variable', { n: k.slice(3) })}
                        value={c[k] ?? ''}
                    />
                ))}
            </Section>

            {canInbox ? (
                <Section title={t('contacts.history')}>
                    {history.isPending ? (
                        <LoadingState />
                    ) : (history.data ?? []).length === 0 ? (
                        <Text
                            variant="caption"
                            color="textMuted"
                            style={{ padding: spacing.lg }}
                        >
                            {t('contacts.noHistory')}
                        </Text>
                    ) : (
                        history.data!.map((conv) => (
                            <ListRow
                                key={conv.id}
                                testID={`contact-conversation-${conv.id}`}
                                title={
                                    conv.last_message?.body ||
                                    conv.phone_number.verified_name
                                }
                                subtitle={`${conv.phone_number.display_phone_number} · ${formatDate(conv.last_message_at, true)}`}
                                trailing={
                                    <Badge
                                        tone={
                                            conv.status === 'open'
                                                ? 'primary'
                                                : 'neutral'
                                        }
                                        label={
                                            conv.status === 'open'
                                                ? t('contacts.conversationOpen')
                                                : t(
                                                      'contacts.conversationClosed',
                                                  )
                                        }
                                    />
                                }
                                chevron
                                onPress={() =>
                                    router.push(`/inbox/${conv.id}` as never)
                                }
                            />
                        ))
                    )}
                </Section>
            ) : null}

            <Section title={t('contacts.notes')}>
                {notes.isPending ? (
                    <LoadingState />
                ) : (notes.data ?? []).length === 0 ? (
                    <Text
                        variant="caption"
                        color="textMuted"
                        style={{ padding: spacing.lg }}
                    >
                        {t('contacts.noNotes')}
                    </Text>
                ) : (
                    notes.data!.map((n) => (
                        <View
                            key={n.id}
                            style={{
                                flexDirection: 'row',
                                gap: spacing.sm,
                                paddingLeft: spacing.lg,
                                paddingVertical: spacing.sm,
                                borderBottomWidth: 1,
                                borderBottomColor: colors.border,
                            }}
                        >
                            <View style={{ flex: 1, gap: spacing.xxs }}>
                                <Text selectable>{n.body}</Text>
                                <Text variant="caption" color="textMuted">
                                    {t('contacts.noteBy', {
                                        name: n.author_name,
                                        time: formatDate(n.created_at, true),
                                    })}
                                </Text>
                            </View>
                            {canUpdate ? (
                                <IconButton
                                    icon={Trash2}
                                    label={t('contacts.deleteNote')}
                                    tone="textMuted"
                                    size={18}
                                    onPress={() => confirmDeleteNote(n.id)}
                                />
                            ) : null}
                        </View>
                    ))
                )}
                {canUpdate ? (
                    <View style={{ padding: spacing.md, gap: spacing.sm }}>
                        <TextInput
                            testID="contact-note-input"
                            accessibilityLabel={t('contacts.addNote')}
                            value={note}
                            onChangeText={setNote}
                            placeholder={t('contacts.notePlaceholder')}
                            placeholderTextColor={colors.textMuted}
                            selectionColor={colors.primary}
                            multiline
                            maxLength={5000}
                            style={{
                                minHeight: 64,
                                color: colors.text,
                                backgroundColor: colors.surfaceSunken,
                                borderRadius: 12,
                                padding: spacing.md,
                                fontFamily: 'Inter_400Regular',
                                fontSize: 15,
                                textAlignVertical: 'top',
                            }}
                        />
                        <Button
                            testID="contact-note-add"
                            label={t('contacts.addNote')}
                            variant="secondary"
                            loading={addNote.isPending}
                            disabled={!note.trim()}
                            onPress={submitNote}
                            style={{ alignSelf: 'flex-end' }}
                        />
                    </View>
                ) : null}
            </Section>

            <Section>
                <InfoRow
                    label={t('contacts.source')}
                    value={t(`contacts.sources.${c.source}` as MessageKey)}
                />
                <InfoRow
                    label={t('contacts.addedLabel')}
                    value={formatDate(c.created_at)}
                />
                {c.last_inbound_at ? (
                    <InfoRow
                        label={t('contacts.lastMessageLabel')}
                        value={formatDate(c.last_inbound_at, true)}
                    />
                ) : null}
            </Section>

            {!canUpdate && !canDelete ? (
                <View
                    style={{
                        paddingHorizontal: spacing.lg,
                        marginTop: spacing.lg,
                    }}
                >
                    <Card>
                        <Text variant="caption" color="textMuted">
                            {t('contacts.readOnly')}
                        </Text>
                    </Card>
                </View>
            ) : null}

            {canDelete ? (
                <View
                    style={{
                        paddingHorizontal: spacing.lg,
                        marginTop: spacing.xl,
                    }}
                >
                    <Button
                        testID="contact-delete"
                        label={t('contacts.delete')}
                        icon={UserX}
                        variant="danger"
                        block
                        loading={remove.isPending}
                        onPress={confirmDelete}
                    />
                </View>
            ) : null}

            <TagSheet
                visible={tagSheet}
                onClose={() => setTagSheet(false)}
                tags={tags.data ?? []}
                value={tagDraft}
                onChange={setTagDraft}
                onSave={saveTags}
                saving={update.isPending}
            />
        </ScrollView>
    );
}

/** The tablet detail pane before a contact is chosen. */
export function NoContactSelected() {
    const t = useT();
    return <EmptyState title={t('contacts.selectContact')} />;
}
