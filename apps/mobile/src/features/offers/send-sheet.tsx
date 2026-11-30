import { useRouter } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useApi, useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { SearchField, useDebounced } from '@/features/contacts/parts';
import { useConversations } from '@/features/inbox/api';
import { windowState } from '@/features/inbox/format';
import { offerReply } from '@/features/inbox/offer';
import { useT } from '@/i18n/i18n';
import { queueMessage } from '@/outbox/runner';
import {
    Avatar,
    Badge,
    Button,
    EmptyState,
    ListRow,
    Sheet,
    Text,
    useToast,
} from '@/ui';

import type { Offer } from './form';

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

/** Picks an open conversation and sends the offer there. */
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
    const { spacing } = useTheme();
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
        const name =
            c.contact.name || c.contact.profile_name || c.contact.phone;
        const plan = planOfferSend(offer, windowOpenNow(c));
        if (plan.kind === 'no-template') {
            toast.show(t('offers.send.noTemplate'), 'error');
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
        <Sheet
            visible={visible}
            onClose={onClose}
            title={t('offers.send.title', { title: offer.title })}
        >
            <View testID="offer-send-sheet" style={{ gap: spacing.sm }}>
                <Text variant="caption" color="textMuted">
                    {t('offers.send.hint')}
                </Text>
                <SearchField
                    testID="offer-send-search"
                    value={search}
                    onChangeText={setSearch}
                    label={t('offers.send.searchLabel')}
                    placeholder={t('offers.send.searchPlaceholder')}
                />
                {list.isPending ? <ActivityIndicator /> : null}
                {!list.isPending && items.length === 0 ? (
                    <EmptyState
                        icon={MessageCircle}
                        title={t('offers.send.empty')}
                    />
                ) : null}
                {items.map((c) => {
                    const name =
                        c.contact.name ||
                        c.contact.profile_name ||
                        c.contact.phone;
                    const open = windowState(c, now).open;
                    return (
                        <ListRow
                            key={c.id}
                            testID={`offer-send-${c.id}`}
                            title={name}
                            subtitle={c.contact.phone}
                            leading={<Avatar name={name} size={36} />}
                            trailing={
                                <Badge
                                    tone={open ? 'success' : 'neutral'}
                                    label={
                                        open
                                            ? t('offers.send.windowOpen')
                                            : t('offers.send.windowClosed')
                                    }
                                />
                            }
                            onPress={() => send(c)}
                        />
                    );
                })}
                {list.hasNextPage ? (
                    <Button
                        variant="ghost"
                        label={t('states.loadMore')}
                        loading={list.isFetchingNextPage}
                        onPress={() => void list.fetchNextPage()}
                    />
                ) : null}
            </View>
        </Sheet>
    );
}
