import { useRouter } from 'expo-router';
import {
    ChevronDown,
    Clock,
    Lock,
    MessageCircle,
    Search,
    Send,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import type { Schemas } from '@/api/client';
import { useApi, useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { useConversations } from '@/features/inbox/api';
import { windowState } from '@/features/inbox/format';
import { offerReply } from '@/features/inbox/offer';
import { contactAddress, contactLabel } from '@/features/contacts/label';
import { useT } from '@/i18n/i18n';
import { queueMessage } from '@/outbox/runner';
import {
    Avatar,
    NativeSheet,
    SheetButton,
    TextField,
    SheetRow,
    SheetSection,
    StateView,
    useToast,
} from '@/ui/kit';

import type { Offer } from './form';
import { Pill } from './pill';

type Conversation = Schemas['Conversation'];

/** What sending an offer to a conversation does (pure, for tests). */
export type SendPlan =
    | { kind: 'message'; body: Record<string, unknown>; preview: string }
    | { kind: 'template'; templateId: string }
    | { kind: 'no-template' };

/**
 * As the inbox's offer action: inside the 24-hour window the offer goes
 * out as a message (its library image with the offer as caption, or its
 * text); with the window closed only its linked template can be sent.
 */
export function planOfferSend(o: Offer, windowOpen: boolean): SendPlan {
    if (windowOpen) {
        const r = offerReply(o);
        return { kind: 'message', body: r.body, preview: r.preview };
    }
    return o.template_id
        ? { kind: 'template', templateId: o.template_id }
        : { kind: 'no-template' };
}

/** Whether the conversation's 24-hour window is open at this moment. */
function windowOpenNow(c: Conversation): boolean {
    return windowState(c, Date.now()).open;
}

/**
 * A full-height native sheet that picks an open conversation and sends
 * the offer there.
 */
export function SendOfferSheet({
    offer,
    visible,
    onClose,
}: {
    offer: Offer;
    visible: boolean;
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const can = useCan();
    const { ws } = useApi();
    const { colors } = useTheme();
    const [problem, setProblem] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const q = useDebounced(search.trim(), 300);
    const list = useConversations({
        status: 'open',
        assignee: can('conversations.read_all') ? 'all' : 'me',
        q,
    });
    const items: Conversation[] = list.data?.pages.flatMap((p) => p.data) ?? [];
    // The time the sheet opened decides each conversation's window badge.
    const [now] = useState(() => Date.now());

    const send = (c: Conversation) => {
        const name = contactLabel(t, c.contact);
        const plan = planOfferSend(offer, windowOpenNow(c));
        if (plan.kind === 'no-template') {
            setProblem(t('offers.send.noTemplate'));
            return;
        }
        onClose();
        if (plan.kind === 'message') {
            queueMessage(
                ws.id,
                c.id,
                { type: 'raw', body: plan.body, preview: plan.preview },
                c.phone_number.id,
            );
            toast.show(t('offers.send.sent', { name }), 'success');
            return;
        }
        toast.show(t('offers.send.openTemplate'), 'info');
        router.push(`/inbox/${c.id}` as never);
    };

    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            size="full"
            icon={Send}
            title={t('offers.send.title', { title: offer.title })}
            subtitle={t('offers.send.hint')}
            error={problem}
            testID="offer-send-sheet"
        >
            <TextField
                testID="offer-send-search"
                label={t('offers.send.searchLabel')}
                icon={Search}
                value={search}
                onChangeText={setSearch}
                placeholder={t('offers.send.searchPlaceholder')}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
            />
            {list.isPending ? (
                <ActivityIndicator color={colors.primary} />
            ) : items.length === 0 ? (
                <StateView
                    kind="empty"
                    icon={MessageCircle}
                    title={t('offers.send.empty')}
                />
            ) : null}
            <SheetSection>
                {items.map((c) => {
                    const name = contactLabel(t, c.contact);
                    const open = windowState(c, now).open;
                    const label = open
                        ? t('offers.send.windowOpen')
                        : t('offers.send.windowClosed');
                    return (
                        <SheetRow
                            key={c.id}
                            testID={`offer-send-${c.id}`}
                            title={name}
                            subtitle={contactAddress(c.contact)}
                            leading={<Avatar name={name} size={36} />}
                            trailing={
                                <Pill
                                    icon={open ? Clock : Lock}
                                    tone={open ? 'success' : 'neutral'}
                                    label={label}
                                />
                            }
                            onPress={() => send(c)}
                        />
                    );
                })}
            </SheetSection>
            {list.hasNextPage ? (
                <SheetButton
                    plain
                    icon={ChevronDown}
                    label={t('states.loadMore')}
                    loading={list.isFetchingNextPage}
                    onPress={() => void list.fetchNextPage()}
                />
            ) : null}
        </NativeSheet>
    );
}
