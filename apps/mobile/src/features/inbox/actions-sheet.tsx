import { fold } from '@/i18n/text';
import { useRouter } from 'expo-router';
import {
    CheckCheck,
    Gift,
    Lock,
    LockOpen,
    Search,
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
import { TagDot } from '@/features/contacts/tag-picker';
import { useI18n } from '@/i18n/i18n';
import {
    Avatar,
    FilterChip,
    NativeSheet,
    Segmented,
    TextField,
    SheetRow,
    SheetSection,
    SheetText,
    StateView,
    useToast,
    type SheetAction,
} from '@/ui/kit';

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
    const { spacing } = useTheme();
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

    const [problem, setProblem] = useState<string | null>(null);
    const close = () => {
        setProblem(null);
        setView('menu');
        setPicked(null);
        setHandoffNote('');
        setMemberQ('');
        onClose();
    };
    const run = (a: ConversationAction, done: string) => {
        setProblem(null);
        action.mutate(a, {
            onSuccess: () => {
                toast.show(done, 'success');
                close();
            },
            onError: (err) => setProblem(errorMessage(t, err)),
        });
    };
    const labels = picked ?? contact.data?.tags.map((x) => x.id) ?? [];

    const members = (users.data ?? []).filter(
        (u) =>
            !memberQ.trim() ||
            fold(u.name).includes(fold(memberQ.trim())) ||
            fold(u.email).includes(fold(memberQ.trim())),
    );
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
                <SheetSection>
                    {canAssign && myId && c.assignee?.id !== myId ? (
                        <SheetRow
                            testID="action-assign-me"
                            title={t('inbox.actions.assignMe')}
                            icon={UserCheck}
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
                        <SheetRow
                            title={t('inbox.actions.assignTo')}
                            subtitle={c.assignee?.name}
                            icon={UserPlus}
                            chevron
                            onPress={() => setView('assign')}
                        />
                    ) : null}
                    {canAssign && c.assignee ? (
                        <SheetRow
                            title={t('inbox.actions.unassign')}
                            icon={UserMinus}
                            onPress={() =>
                                run(
                                    { kind: 'assign', assigneeId: null },
                                    t('inbox.actions.unassigned'),
                                )
                            }
                        />
                    ) : null}
                    {canReply && c.owner_type === 'ai' ? (
                        <SheetRow
                            title={t('inbox.actions.takeover')}
                            icon={UserRound}
                            onPress={() =>
                                run(
                                    { kind: 'takeover' },
                                    t('inbox.actions.takenOver'),
                                )
                            }
                        />
                    ) : null}
                    {canReply ? (
                        <SheetRow
                            title={t('inbox.actions.handoff')}
                            icon={Users}
                            chevron
                            onPress={() => setView('handoff')}
                        />
                    ) : null}
                    {canTag ? (
                        <SheetRow
                            title={t('inbox.actions.labels')}
                            icon={Tags}
                            chevron
                            onPress={() => setView('labels')}
                        />
                    ) : null}
                    {canReply ? (
                        <SheetRow
                            title={t('inbox.actions.offer')}
                            icon={Gift}
                            chevron
                            onPress={() => setView('offers')}
                        />
                    ) : null}
                    {c.unread_count > 0 ? (
                        <SheetRow
                            title={t('inbox.actions.markRead')}
                            icon={CheckCheck}
                            onPress={() =>
                                run(
                                    { kind: 'read' },
                                    t('inbox.actions.markRead'),
                                )
                            }
                        />
                    ) : null}
                    <SheetRow
                        title={t('inbox.actions.contact')}
                        icon={UserRound}
                        chevron
                        onPress={() => {
                            close();
                            router.push(`/contacts/${c.contact.id}`);
                        }}
                    />
                    {canReply ? (
                        c.status === 'open' ? (
                            <SheetRow
                                testID="action-close"
                                title={t('inbox.actions.close')}
                                icon={Lock}
                                destructive
                                onPress={() =>
                                    run(
                                        { kind: 'close' },
                                        t('inbox.actions.closed'),
                                    )
                                }
                            />
                        ) : (
                            <SheetRow
                                title={t('inbox.actions.reopen')}
                                icon={LockOpen}
                                onPress={() =>
                                    run(
                                        { kind: 'reopen' },
                                        t('inbox.actions.reopened'),
                                    )
                                }
                            />
                        )
                    ) : null}
                </SheetSection>
                {canAssign && c.ai_mode ? (
                    <ConversationAIModePicker
                        conversationId={c.id}
                        mode={c.ai_mode}
                        onChanged={() => close()}
                    />
                ) : null}
            </>
        );
    else if (view === 'assign')
        body = (
            <>
                <TextField
                    label={t('inbox.actions.searchMembers')}
                    icon={Search}
                    value={memberQ}
                    onChangeText={setMemberQ}
                    autoCorrect={false}
                    autoCapitalize="none"
                />
                {users.isPending ? <StateView kind="loading" /> : null}
                <SheetSection>
                    {members.map((u) => (
                        <SheetRow
                            key={u.id}
                            title={u.name}
                            subtitle={u.role.name}
                            leading={<Avatar name={u.name} size={36} />}
                            checked={c.assignee?.id === u.id}
                            onPress={() =>
                                run(
                                    { kind: 'assign', assigneeId: u.id },
                                    t('inbox.actions.assigned', {
                                        name: u.name,
                                    }),
                                )
                            }
                        />
                    ))}
                </SheetSection>
            </>
        );
    else if (view === 'handoff')
        body = (
            <>
                <Segmented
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
                        <FilterChip
                            label={t('inbox.actions.handoffPool')}
                            selected={handoffAssignee === null}
                            onPress={() => setHandoffAssignee(null)}
                        />
                        {(users.data ?? [])
                            .filter((u) => u.id !== myId)
                            .map((u) => (
                                <FilterChip
                                    key={u.id}
                                    label={u.name}
                                    selected={handoffAssignee === u.id}
                                    onPress={() => setHandoffAssignee(u.id)}
                                />
                            ))}
                    </View>
                ) : null}
                <TextField
                    label={t('inbox.actions.handoffNote')}
                    optional
                    counter
                    value={handoffNote}
                    onChangeText={setHandoffNote}
                    maxLength={500}
                    multiline
                />
            </>
        );
    else if (view === 'labels')
        body = (
            <>
                <SheetText kind="note">
                    {t('inbox.actions.labelsHint')}
                </SheetText>
                {tags.isPending || contact.isPending ? (
                    <StateView kind="loading" />
                ) : null}
                {tags.data && tags.data.length === 0 ? (
                    <StateView
                        kind="empty"
                        icon={Tags}
                        title={t('inbox.actions.noLabels')}
                    />
                ) : null}
                <SheetSection>
                    {(tags.data ?? []).map((tag) => {
                        const on = labels.includes(tag.id);
                        return (
                            <SheetRow
                                key={tag.id}
                                leading={<TagDot color={tag.color} />}
                                title={tag.name}
                                checked={on}
                                onPress={() =>
                                    setPicked(
                                        on
                                            ? labels.filter((x) => x !== tag.id)
                                            : [...labels, tag.id],
                                    )
                                }
                            />
                        );
                    })}
                </SheetSection>
            </>
        );
    else if (view === 'offers')
        body = (
            <>
                {!windowOpen ? (
                    <SheetText kind="note">
                        {t('inbox.actions.offerTemplate')}
                    </SheetText>
                ) : null}
                {offers.isPending ? <StateView kind="loading" /> : null}
                {offers.data && offers.data.length === 0 ? (
                    <StateView
                        kind="empty"
                        icon={Gift}
                        title={t('inbox.actions.offerNone')}
                    />
                ) : null}
                <SheetSection>
                    {(offers.data ?? []).map((o) => (
                        <SheetRow
                            key={o.id}
                            title={o.title}
                            subtitle={[o.discount_text, o.product]
                                .filter(Boolean)
                                .join(' · ')}
                            icon={Gift}
                            onPress={() => {
                                if (!windowOpen) {
                                    if (!o.template_id) {
                                        setProblem(
                                            t('inbox.actions.offerNoTemplate'),
                                        );
                                        return;
                                    }
                                    close();
                                    onOfferTemplate(o.template_id);
                                    return;
                                }
                                const r = offerReply(o);
                                onQueue(r.body, r.preview);
                                toast.show(
                                    t('inbox.actions.offerSent'),
                                    'success',
                                );
                                close();
                            }}
                        />
                    ))}
                </SheetSection>
            </>
        );

    const confirm: Partial<Record<View_, SheetAction>> = {
        handoff: {
            testID: 'action-handoff-send',
            label: t('inbox.actions.handoff'),
            loading: action.isPending,
            onPress: () =>
                run(
                    {
                        kind: 'handoff',
                        to: handoffTo,
                        assigneeId: handoffAssignee,
                        note: handoffNote,
                    },
                    t('inbox.actions.handedOff'),
                ),
        },
        labels: {
            testID: 'action-labels-save',
            label: t('common.save'),
            disabled: picked === null,
            loading: setTags.isPending,
            onPress: () => {
                setProblem(null);
                setTags.mutate(labels, {
                    onSuccess: () => {
                        toast.show(t('inbox.actions.labelsSaved'), 'success');
                        close();
                    },
                    onError: (err) => setProblem(errorMessage(t, err)),
                });
            },
        },
    };

    return (
        <NativeSheet
            testID="actions-sheet"
            visible={visible}
            onClose={close}
            onBack={
                view === 'menu'
                    ? undefined
                    : () => {
                          setProblem(null);
                          setView('menu');
                      }
            }
            title={titles[view]}
            size={view === 'menu' ? 'auto' : 'full'}
            action={confirm[view]}
            error={problem}
        >
            {body}
        </NativeSheet>
    );
}
