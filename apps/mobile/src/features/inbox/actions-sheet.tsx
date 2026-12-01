import { useRouter } from 'expo-router';
import {
    Bot,
    Check,
    CheckCheck,
    ChevronLeft,
    Gift,
    Lock,
    LockOpen,
    Tags,
    UserCheck,
    UserMinus,
    UserPlus,
    UserRound,
    Users,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useCan, useMe, useTags, useUsers } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { ConversationAIModePicker } from '@/features/agents/conversation-ai';
import { useI18n } from '@/i18n/i18n';
import {
    Avatar,
    Button,
    Chip,
    EmptyState,
    IconButton,
    ListRow,
    LoadingState,
    SegmentedControl,
    Sheet,
    Text,
    TextField,
    useToast,
} from '@/ui';

import {
    useContact,
    useConversationAction,
    useOffers,
    useSetContactTags,
    type ConversationAction,
} from './api';
import { offerReply } from './offer';

type Conversation = Schemas['Conversation'];
export type ActionsView = 'menu' | 'assign' | 'handoff' | 'labels' | 'offers';
type View_ = ActionsView;

/**
 * Everything that can be done to a conversation: assign, hand off, take
 * over from the AI, close or reopen, labels (the contact's tags), send an
 * offer and open the contact. Each action follows the member's role.
 */
export function ActionsSheet({
    visible,
    onClose,
    c,
    windowOpen,
    onQueue,
    onOfferTemplate,
    initialView = 'menu',
}: {
    /** Opens straight on one part (the chat's menu and its "+"). */
    initialView?: ActionsView;
    visible: boolean;
    onClose: () => void;
    c: Conversation;
    windowOpen: boolean;
    /** Queues a ready reply (an offer) in the outbox. */
    onQueue: (body: Record<string, unknown>, preview: string) => void;
    /** The window is closed: send the offer's template instead. */
    onOfferTemplate: (templateId: string) => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const router = useRouter();
    const { colors, spacing } = useTheme();
    const can = useCan();
    const me = useMe();
    const [view, setView] = useState<View_>(initialView);
    // Each opening starts on the part it was opened for.
    const [shown, setShown] = useState(visible);
    if (visible !== shown) {
        setShown(visible);
        if (visible) setView(initialView);
    }
    const action = useConversationAction(c.id);
    const users = useUsers();
    const tags = useTags();
    const contact = useContact(view === 'labels' ? c.contact.id : undefined);
    const setTags = useSetContactTags(c.contact.id);
    const offers = useOffers(view === 'offers');
    const [memberQ, setMemberQ] = useState('');
    const [handoffTo, setHandoffTo] = useState<'human' | 'ai'>('human');
    const [handoffNote, setHandoffNote] = useState('');
    const [handoffAssignee, setHandoffAssignee] = useState<string | null>(null);
    const [picked, setPicked] = useState<string[] | null>(null);
    const myId = me.data?.user.id;
    const canAssign = can('conversations.assign');
    const canReply = can('conversations.reply');
    const canTag = can('contacts.update');

    const close = () => {
        setView('menu');
        setPicked(null);
        setHandoffNote('');
        setMemberQ('');
        onClose();
    };
    const run = (a: ConversationAction, done: string) =>
        action.mutate(a, {
            onSuccess: () => {
                toast.show(done, 'success');
                close();
            },
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });

    const members = (users.data ?? []).filter(
        (u) =>
            !memberQ.trim() ||
            u.name.toLowerCase().includes(memberQ.trim().toLowerCase()) ||
            u.email.toLowerCase().includes(memberQ.trim().toLowerCase()),
    );
    const back = (
        <IconButton
            icon={ChevronLeft}
            label={t('common.back')}
            onPress={() => setView('menu')}
        />
    );
    const icon = (I: typeof Check) => <I color={colors.primary} size={20} />;

    const titles: Record<View_, string> = {
        menu: c.contact.name || c.contact.phone,
        assign: t('inbox.actions.assignTo'),
        handoff: t('inbox.actions.handoffTitle'),
        labels: t('inbox.actions.labels'),
        offers: t('inbox.actions.offer'),
    };

    let body: React.ReactNode = null;
    if (view === 'menu')
        body = (
            <>
                {canAssign && myId && c.assignee?.id !== myId ? (
                    <ListRow
                        testID="action-assign-me"
                        title={t('inbox.actions.assignMe')}
                        leading={icon(UserCheck)}
                        onPress={() =>
                            run(
                                { kind: 'assign', assigneeId: myId },
                                t('inbox.actions.assigned', {
                                    name: me.data?.user.name ?? '',
                                }),
                            )
                        }
                    />
                ) : null}
                {canAssign ? (
                    <ListRow
                        title={t('inbox.actions.assignTo')}
                        subtitle={c.assignee?.name}
                        leading={icon(UserPlus)}
                        chevron
                        onPress={() => setView('assign')}
                    />
                ) : null}
                {canAssign && c.assignee ? (
                    <ListRow
                        title={t('inbox.actions.unassign')}
                        leading={icon(UserMinus)}
                        onPress={() =>
                            run(
                                { kind: 'assign', assigneeId: null },
                                t('inbox.actions.unassigned'),
                            )
                        }
                    />
                ) : null}
                {canReply && c.owner_type === 'ai' ? (
                    <ListRow
                        title={t('inbox.actions.takeover')}
                        leading={icon(UserRound)}
                        onPress={() =>
                            run(
                                { kind: 'takeover' },
                                t('inbox.actions.takenOver'),
                            )
                        }
                    />
                ) : null}
                {canReply ? (
                    <ListRow
                        title={t('inbox.actions.handoff')}
                        leading={icon(Users)}
                        chevron
                        onPress={() => setView('handoff')}
                    />
                ) : null}
                {canAssign && c.ai_mode ? (
                    <ConversationAIModePicker
                        conversationId={c.id}
                        mode={c.ai_mode}
                        onChanged={() => close()}
                    />
                ) : null}
                {canTag ? (
                    <ListRow
                        title={t('inbox.actions.labels')}
                        leading={icon(Tags)}
                        chevron
                        onPress={() => setView('labels')}
                    />
                ) : null}
                {canReply ? (
                    <ListRow
                        title={t('inbox.actions.offer')}
                        leading={icon(Gift)}
                        chevron
                        onPress={() => setView('offers')}
                    />
                ) : null}
                {c.unread_count > 0 ? (
                    <ListRow
                        title={t('inbox.actions.markRead')}
                        leading={icon(CheckCheck)}
                        onPress={() =>
                            run({ kind: 'read' }, t('inbox.actions.markRead'))
                        }
                    />
                ) : null}
                <ListRow
                    title={t('inbox.actions.contact')}
                    leading={icon(UserRound)}
                    chevron
                    onPress={() => {
                        close();
                        router.push(`/contacts/${c.contact.id}`);
                    }}
                />
                {canReply ? (
                    c.status === 'open' ? (
                        <ListRow
                            testID="action-close"
                            title={t('inbox.actions.close')}
                            leading={<Lock color={colors.danger} size={20} />}
                            onPress={() =>
                                run(
                                    { kind: 'close' },
                                    t('inbox.actions.closed'),
                                )
                            }
                        />
                    ) : (
                        <ListRow
                            title={t('inbox.actions.reopen')}
                            leading={icon(LockOpen)}
                            onPress={() =>
                                run(
                                    { kind: 'reopen' },
                                    t('inbox.actions.reopened'),
                                )
                            }
                        />
                    )
                ) : null}
            </>
        );
    else if (view === 'assign')
        body = (
            <>
                {back}
                <View style={{ paddingHorizontal: spacing.sm }}>
                    <TextField
                        label={t('inbox.actions.searchMembers')}
                        value={memberQ}
                        onChangeText={setMemberQ}
                        autoCorrect={false}
                    />
                </View>
                {users.isPending ? <LoadingState /> : null}
                {members.map((u) => (
                    <ListRow
                        key={u.id}
                        title={u.name}
                        subtitle={u.role.name}
                        leading={<Avatar name={u.name} size={36} />}
                        selected={c.assignee?.id === u.id}
                        trailing={
                            c.assignee?.id === u.id ? (
                                <Check color={colors.primary} size={18} />
                            ) : null
                        }
                        onPress={() =>
                            run(
                                { kind: 'assign', assigneeId: u.id },
                                t('inbox.actions.assigned', { name: u.name }),
                            )
                        }
                    />
                ))}
            </>
        );
    else if (view === 'handoff')
        body = (
            <View style={{ gap: spacing.md, paddingHorizontal: spacing.sm }}>
                {back}
                <SegmentedControl
                    label={t('inbox.actions.handoff')}
                    value={handoffTo}
                    onChange={setHandoffTo}
                    options={[
                        {
                            value: 'human',
                            label: t('inbox.actions.handoffHuman'),
                        },
                        { value: 'ai', label: t('inbox.actions.handoffAi') },
                    ]}
                />
                {handoffTo === 'human' ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.sm,
                        }}
                    >
                        <Chip
                            label={t('inbox.actions.handoffPool')}
                            icon={Users}
                            selected={handoffAssignee === null}
                            onPress={() => setHandoffAssignee(null)}
                        />
                        {(users.data ?? [])
                            .filter((u) => u.id !== myId)
                            .map((u) => (
                                <Chip
                                    key={u.id}
                                    label={u.name}
                                    selected={handoffAssignee === u.id}
                                    onPress={() => setHandoffAssignee(u.id)}
                                />
                            ))}
                    </View>
                ) : (
                    <View
                        style={{
                            flexDirection: 'row',
                            gap: spacing.sm,
                            alignItems: 'center',
                        }}
                    >
                        <Bot color={colors.textMuted} size={18} />
                        <Text color="textMuted" style={{ flex: 1 }}>
                            {t('inbox.actions.handoffAi')}
                        </Text>
                    </View>
                )}
                <TextField
                    label={t('inbox.actions.handoffNote')}
                    value={handoffNote}
                    onChangeText={setHandoffNote}
                    maxLength={500}
                    multiline
                />
                <Button
                    label={t('inbox.actions.handoff')}
                    block
                    loading={action.isPending}
                    onPress={() =>
                        run(
                            {
                                kind: 'handoff',
                                to: handoffTo,
                                assigneeId: handoffAssignee,
                                note: handoffNote,
                            },
                            t('inbox.actions.handedOff'),
                        )
                    }
                />
            </View>
        );
    else if (view === 'labels') {
        const current = picked ?? contact.data?.tags.map((x) => x.id) ?? [];
        body = (
            <View style={{ gap: spacing.md, paddingHorizontal: spacing.sm }}>
                {back}
                <Text variant="caption" color="textMuted">
                    {t('inbox.actions.labelsHint')}
                </Text>
                {tags.isPending || contact.isPending ? <LoadingState /> : null}
                {tags.data && tags.data.length === 0 ? (
                    <EmptyState
                        icon={Tags}
                        title={t('inbox.actions.noLabels')}
                    />
                ) : null}
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                    }}
                >
                    {(tags.data ?? []).map((tag) => {
                        const on = current.includes(tag.id);
                        return (
                            <Chip
                                key={tag.id}
                                label={tag.name}
                                color={tag.color}
                                selected={on}
                                onPress={() =>
                                    setPicked(
                                        on
                                            ? current.filter(
                                                  (x) => x !== tag.id,
                                              )
                                            : [...current, tag.id],
                                    )
                                }
                            />
                        );
                    })}
                </View>
                <Button
                    label={t('common.save')}
                    block
                    disabled={picked === null}
                    loading={setTags.isPending}
                    onPress={() =>
                        setTags.mutate(current, {
                            onSuccess: () => {
                                toast.show(
                                    t('inbox.actions.labelsSaved'),
                                    'success',
                                );
                                close();
                            },
                            onError: (err) =>
                                toast.show(errorMessage(t, err), 'error'),
                        })
                    }
                />
            </View>
        );
    } else if (view === 'offers')
        body = (
            <>
                {back}
                {!windowOpen ? (
                    <Text
                        variant="caption"
                        color="textMuted"
                        style={{ paddingHorizontal: spacing.md }}
                    >
                        {t('inbox.actions.offerTemplate')}
                    </Text>
                ) : null}
                {offers.isPending ? <LoadingState /> : null}
                {offers.data && offers.data.length === 0 ? (
                    <EmptyState
                        icon={Gift}
                        title={t('inbox.actions.offerNone')}
                    />
                ) : null}
                {(offers.data ?? []).map((o) => (
                    <ListRow
                        key={o.id}
                        title={o.title}
                        subtitle={[o.discount_text, o.product]
                            .filter(Boolean)
                            .join(' · ')}
                        leading={icon(Gift)}
                        onPress={() => {
                            if (!windowOpen) {
                                if (!o.template_id) {
                                    toast.show(
                                        t('inbox.actions.offerNoTemplate'),
                                        'error',
                                    );
                                    return;
                                }
                                close();
                                onOfferTemplate(o.template_id);
                                return;
                            }
                            const r = offerReply(o);
                            onQueue(r.body, r.preview);
                            toast.show(t('inbox.actions.offerSent'), 'success');
                            close();
                        }}
                    />
                ))}
            </>
        );

    return (
        <Sheet visible={visible} onClose={close} title={titles[view]}>
            {body}
        </Sheet>
    );
}
