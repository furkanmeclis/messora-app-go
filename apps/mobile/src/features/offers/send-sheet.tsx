import { useRouter } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useApi, useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { useConversations } from '@/features/inbox/api';
import { windowState } from '@/features/inbox/format';
import { offerReply } from '@/features/inbox/offer';
import { useT } from '@/i18n/i18n';
import { queueMessage } from '@/outbox/runner';
import {
    Avatar,
    MAX_FONT_SCALE,
    NativeSheet,
    SheetButton,
    SheetField,
    SheetRow,
    StateView,
    systemType,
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
    const { colors, spacing } = useTheme();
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
        <NativeSheet
            visible={visible}
            onClose={onClose}
            size="full"
            title={t('offers.send.title', { title: offer.title })}
        >
            <ScrollView
                testID="offer-send-sheet"
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: spacing.xxl }}
            >
                <View
                    style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}
                >
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {t('offers.send.hint')}
                    </Text>
                    <SheetField
                        testID="offer-send-search"
                        label={t('offers.send.searchLabel')}
                        value={search}
                        onChangeText={setSearch}
                        placeholder={t('offers.send.searchPlaceholder')}
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="search"
                    />
                </View>
                {list.isPending ? (
                    <ActivityIndicator
                        color={colors.primary}
                        style={{ margin: spacing.xl }}
                    />
                ) : items.length === 0 ? (
                    <StateView
                        kind="empty"
                        icon={MessageCircle}
                        title={t('offers.send.empty')}
                    />
                ) : (
                    items.map((c) => {
                        const name =
                            c.contact.name ||
                            c.contact.profile_name ||
                            c.contact.phone;
                        const open = windowState(c, now).open;
                        const label = open
                            ? t('offers.send.windowOpen')
                            : t('offers.send.windowClosed');
                        return (
                            <SheetRow
                                key={c.id}
                                testID={`offer-send-${c.id}`}
                                title={name}
                                subtitle={c.contact.phone}
                                leading={<Avatar name={name} size={36} />}
                                trailing={
                                    <Pill
                                        tone={open ? 'success' : 'neutral'}
                                        label={label}
                                    />
                                }
                                onPress={() => send(c)}
                            />
                        );
                    })
                )}
                {list.hasNextPage ? (
                    <SheetButton
                        plain
                        label={t('states.loadMore')}
                        loading={list.isFetchingNextPage}
                        onPress={() => void list.fetchNextPage()}
                    />
                ) : null}
            </ScrollView>
        </NativeSheet>
    );
}
