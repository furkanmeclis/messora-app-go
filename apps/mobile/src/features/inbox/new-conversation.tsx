import { RNHostView } from '@expo/ui';
import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import {
    Check,
    Info,
    MessageSquare,
    Phone,
    TriangleAlert,
} from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { unwrap } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import {
    contactAddress,
    contactLabel,
    contactQuery,
} from '@/features/contacts/label';
import { useI18n } from '@/i18n/i18n';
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
                    params: {
                        query: { q: contactQuery(contact.data!), limit: 10 },
                    },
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

    const header = <Stack.Screen options={{ title: t('inbox.new.title') }} />;

    if (!contactId)
        return (
            <>
                {header}
                <StateView
                    kind="empty"
                    icon={Info}
                    title={t('inbox.new.body')}
                />
            </>
        );
    if (contact.isPending || numbers.isPending)
        return (
            <>
                {header}
                <StateView kind="loading" />
            </>
        );
    const c = contact.data;
    const name = c ? contactLabel(t, c) : '';
    const canSend = Boolean(number && c && !c.opted_out) && !busy;

    return (
        <View testID="new-conversation" style={{ flex: 1 }}>
            {header}
            <Form>
                <FormSection footer={t('inbox.new.body')}>
                    <RNHostView matchContents={{ vertical: true }}>
                        <View
                            accessible
                            accessibilityLabel={`${name}, ${c ? contactAddress(c) : ''}`}
                            style={{
                                flexDirection: 'row',
                                gap: spacing.md,
                                alignItems: 'center',
                                paddingVertical: spacing.xs,
                            }}
                        >
                            <Avatar name={name} size={48} />
                            <View style={{ flex: 1 }}>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.headline,
                                        { color: colors.text },
                                    ]}
                                >
                                    {name}
                                </Text>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.subhead,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {c ? contactAddress(c) : null}
                                </Text>
                            </View>
                        </View>
                    </RNHostView>
                    {existing.data ? (
                        <FormItem
                            testID="new-existing"
                            title={t('inbox.new.existing')}
                            leading={
                                <MessageSquare
                                    color={colors.primary}
                                    size={20}
                                />
                            }
                            tone="accent"
                            chevron
                            onPress={() =>
                                router.replace(`/inbox/${existing.data!.id}`)
                            }
                        />
                    ) : null}
                </FormSection>
                <FormSection title={t('inbox.new.number')}>
                    {list.length === 0 ? (
                        <FormItem
                            title={t('inbox.new.noNumbers')}
                            leading={
                                <TriangleAlert
                                    color={colors.warning}
                                    size={20}
                                />
                            }
                        />
                    ) : (
                        list.map((n) => (
                            <FormItem
                                key={n.id}
                                testID={`new-number-${n.id}`}
                                title={
                                    n.verified_name || n.display_phone_number
                                }
                                subtitle={`${n.display_phone_number} · ${n.account_name}`}
                                leading={
                                    <Phone color={colors.primary} size={20} />
                                }
                                trailing={
                                    number?.id === n.id ? (
                                        <Check
                                            color={colors.primary}
                                            size={18}
                                        />
                                    ) : undefined
                                }
                                onPress={() => setNumberId(n.id)}
                            />
                        ))
                    )}
                </FormSection>
                <FormSection
                    footer={
                        c?.opted_out ? t('inbox.thread.optedOut') : undefined
                    }
                >
                    <FormItem
                        testID="new-template"
                        title={
                            busy
                                ? t('common.loading')
                                : t('inbox.thread.sendTemplate')
                        }
                        tone={canSend ? 'accent' : 'default'}
                        onPress={canSend ? () => setSheet(true) : undefined}
                    />
                </FormSection>
            </Form>
            <TemplateSheet
                visible={sheet}
                onClose={() => setSheet(false)}
                accountId={number?.account_id}
                contact={c}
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
                                // Someone without a phone is named by their
                                // contact (older servers know only "to").
                                ...(c.phone
                                    ? { to: c.phone }
                                    : { contact_id: c.id }),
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
        </View>
    );
}
