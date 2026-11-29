import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { LayoutTemplate, MessageSquare, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { unwrap } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    Avatar,
    Banner,
    Button,
    ListRow,
    LoadingState,
    Screen,
    Section,
    Text,
    useToast,
} from '@/ui';

import { useContact } from './api';
import { useAuthHeaders } from './media';
import { TemplateSheet } from './template-sheet';

/**
 * Starts a conversation with a contact: WhatsApp requires an approved
 * template for the first message, sent from one of the workspace's
 * numbers (POST /messages). When the contact already has a conversation,
 * it is offered instead.
 */
export function NewConversation({ contactId }: { contactId?: string }) {
    const { t } = useI18n();
    const router = useRouter();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const { api, ws } = useApi();
    const headers = useAuthHeaders(ws);
    const contact = useContact(contactId);
    const numbers = useQuery({
        queryKey: wsKey(ws.id, 'phone-numbers'),
        staleTime: 5 * 60_000,
        queryFn: async () =>
            (await unwrap(api.GET('/channels/phone-numbers'))).data,
    });
    const existing = useQuery({
        queryKey: wsKey(ws.id, 'contact', contactId ?? '-', 'conversation'),
        enabled: Boolean(contact.data),
        queryFn: async () => {
            const res = await unwrap(
                api.GET('/conversations', {
                    params: { query: { q: contact.data!.phone, limit: 10 } },
                }),
            );
            return res.data.find((c) => c.contact.id === contactId) ?? null;
        },
    });
    const [numberId, setNumberId] = useState<string | null>(null);
    const [sheet, setSheet] = useState(false);
    const [busy, setBusy] = useState(false);
    const list = numbers.data ?? [];
    const number =
        list.find((n) => n.id === numberId) ??
        list.find((n) => n.is_default) ??
        list[0];

    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/inbox');

    if (!contactId)
        return (
            <Screen title={t('inbox.new.title')} onBack={back}>
                <Banner tone="info" title={t('inbox.new.body')} />
            </Screen>
        );
    if (contact.isPending || numbers.isPending)
        return (
            <Screen title={t('inbox.new.title')} onBack={back} scroll={false}>
                <LoadingState />
            </Screen>
        );
    const c = contact.data;
    const name = c?.name || c?.profile_name || c?.phone || '';

    return (
        <Screen
            title={t('inbox.new.title')}
            onBack={back}
            testID="new-conversation"
        >
            <View style={{ padding: spacing.lg, gap: spacing.md }}>
                <View
                    style={{
                        flexDirection: 'row',
                        gap: spacing.md,
                        alignItems: 'center',
                    }}
                >
                    <Avatar name={name} size={48} />
                    <View style={{ flex: 1 }}>
                        <Text variant="heading">{name}</Text>
                        <Text variant="caption" color="textMuted">
                            {c?.phone}
                        </Text>
                    </View>
                </View>
                <Text color="textMuted">{t('inbox.new.body')}</Text>
                {existing.data ? (
                    <Button
                        label={t('inbox.new.existing')}
                        icon={MessageSquare}
                        variant="secondary"
                        block
                        onPress={() =>
                            router.replace(`/inbox/${existing.data!.id}`)
                        }
                    />
                ) : null}
            </View>
            <Section title={t('inbox.new.number')}>
                {list.length === 0 ? (
                    <View style={{ padding: spacing.md }}>
                        <Banner
                            tone="warning"
                            title={t('inbox.new.noNumbers')}
                        />
                    </View>
                ) : (
                    list.map((n) => (
                        <ListRow
                            key={n.id}
                            title={n.verified_name || n.display_phone_number}
                            subtitle={`${n.display_phone_number} · ${n.account_name}`}
                            leading={<Phone color={colors.primary} size={20} />}
                            selected={number?.id === n.id}
                            onPress={() => setNumberId(n.id)}
                        />
                    ))
                )}
            </Section>
            <View style={{ padding: spacing.lg }}>
                <Button
                    testID="new-template"
                    label={t('inbox.thread.sendTemplate')}
                    icon={LayoutTemplate}
                    size="lg"
                    block
                    loading={busy}
                    disabled={!number || !c || c.opted_out}
                    onPress={() => setSheet(true)}
                />
                {c?.opted_out ? (
                    <Text
                        variant="caption"
                        color="danger"
                        style={{ marginTop: spacing.sm }}
                    >
                        {t('inbox.thread.optedOut')}
                    </Text>
                ) : null}
            </View>
            <TemplateSheet
                visible={sheet}
                onClose={() => setSheet(false)}
                accountId={number?.account_id}
                ws={ws}
                headers={headers}
                onSend={(choice) => {
                    if (!c || !number) return;
                    setBusy(true);
                    unwrap(
                        api.POST('/messages', {
                            params: {
                                header: {
                                    'Idempotency-Key': `mob_new_${c.id}_${Date.now()}`,
                                },
                            },
                            body: {
                                to: c.phone,
                                type: 'template',
                                phone_number_id: number.id,
                                template: {
                                    name: choice.name,
                                    language: choice.language,
                                    ...(choice.components.length
                                        ? { components: choice.components }
                                        : {}),
                                },
                            },
                        }),
                    )
                        .then(async () => {
                            toast.show(t('inbox.new.started'), 'success');
                            const found = await existing.refetch();
                            if (found.data)
                                router.replace(`/inbox/${found.data.id}`);
                            else router.replace('/inbox');
                        })
                        .catch((err: unknown) =>
                            toast.show(errorMessage(t, err), 'error'),
                        )
                        .finally(() => setBusy(false));
                }}
            />
        </Screen>
    );
}
