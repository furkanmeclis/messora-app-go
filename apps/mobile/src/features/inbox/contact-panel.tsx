import { RNHostView } from '@expo/ui';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import {
    ArrowRightLeft,
    Bot,
    Clock3,
    Copy,
    Gift,
    Hand,
    Lock,
    LockOpen,
    Megaphone,
    MessageSquare,
    Phone,
    Smartphone,
    StickyNote,
    Tags,
    UserCheck,
    UserRound,
    Users,
} from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useContact, useContactNotes } from '@/features/contacts/api';
import { contactAddress, contactLabel } from '@/features/contacts/label';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { queueMessage } from '@/outbox/runner';
import {
    Avatar,
    Form,
    FormItem,
    FormSection,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import { ActionsSheet, type ActionsView } from './actions-sheet';
import { useConversation, useConversationAction } from './api';
import { formatDuration, windowState } from './format';
import { TemplateSheet } from './template-sheet';
import { useAuthHeaders } from './media';
import { useNow } from './chat/use-now';

/** Meta's ad links and images are https; anything else is not used. */
function httpsOnly(url: string): string | null {
    return /^https:\/\//i.test(url) ? url : null;
}

/**
 * The contact panel, opened from the chat's header: who the customer is
 * (phone, e-mail, labels, consent, notes) and what can be done with the
 * conversation (assign, hand off, take over, offer, close or reopen),
 * as a native grouped list.
 */
export function ContactPanel({ id }: { id: string }) {
    const { t } = useI18n();
    const conversation = useConversation(id);
    const c = conversation.data;
    if (!c && conversation.isError)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, conversation.error)}
                onRetry={() => void conversation.refetch()}
            />
        );
    if (!c) return <StateView kind="loading" />;
    return <Panel c={c} />;
}

function Panel({ c }: { c: Schemas['Conversation'] }) {
    const id = c.id;
    const { t, intl } = useI18n();
    const toast = useToast();
    const router = useRouter();
    const { colors } = useTheme();
    const { ws } = useApi();
    const can = useCan();
    const me = useMe();
    const contact = useContact(c.contact.id);
    const notes = useContactNotes(c.contact.id);
    const action = useConversationAction(id);
    const headers = useAuthHeaders(ws);
    const [sheet, setSheet] = useState<ActionsView | null>(null);
    const [templateId, setTemplateId] = useState<string | undefined>();
    const now = useNow(60_000);

    const name = contactLabel(t, c.contact);
    const win = windowState(c, now);
    const myId = me.data?.user.id;
    const canReply = can('conversations.reply');
    const canAssign = can('conversations.assign');
    const icon = (I: typeof Phone, color = colors.primary) => (
        <I color={color} size={20} />
    );
    const run = (a: Parameters<typeof action.mutate>[0], done: string) =>
        action.mutate(a, {
            onSuccess: () => toast.show(done, 'success'),
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });
    const consent = (s: string | undefined) =>
        s ? t(`contacts.consentStatus.${s}` as MessageKey) : '—';
    const k = contact.data;

    return (
        <>
            <Form testID="contact-panel">
                <FormSection>
                    <RNHostView matchContents={{ vertical: true }}>
                        <View
                            style={{
                                alignItems: 'center',
                                gap: 6,
                                paddingVertical: 12,
                            }}
                        >
                            <Avatar name={name} size={84} />
                            <Text
                                role="heading"
                                style={[
                                    systemType.title,
                                    { color: colors.text, textAlign: 'center' },
                                ]}
                            >
                                {name}
                            </Text>
                            <Text
                                selectable
                                style={[
                                    systemType.subhead,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {contactAddress(c.contact)}
                            </Text>
                        </View>
                    </RNHostView>
                    {c.contact.phone ? (
                        <>
                            <FormItem
                                testID="panel-call"
                                title={t('inbox.info.call')}
                                leading={icon(Phone)}
                                onPress={() =>
                                    void Linking.openURL(
                                        `tel:${c.contact.phone}`,
                                    )
                                }
                            />
                            <FormItem
                                title={t('inbox.info.copyPhone')}
                                leading={icon(Copy)}
                                onPress={() =>
                                    void Clipboard.setStringAsync(
                                        c.contact.phone,
                                    ).then(() =>
                                        toast.show(
                                            t('common.copied'),
                                            'success',
                                        ),
                                    )
                                }
                            />
                        </>
                    ) : null}
                </FormSection>
                <FormSection title={t('inbox.info.conversation')}>
                    <FormItem
                        title={t('inbox.info.status')}
                        leading={icon(MessageSquare)}
                        trailing={
                            c.status === 'open'
                                ? t('inbox.info.open')
                                : t('inbox.info.closed')
                        }
                    />
                    <FormItem
                        title={t('inbox.info.window')}
                        leading={icon(Clock3)}
                        trailing={
                            win.open
                                ? t('inbox.info.windowOpen', {
                                      time: formatDuration(win.msLeft, intl),
                                  })
                                : t('inbox.info.windowClosed')
                        }
                    />
                    <FormItem
                        testID="panel-assignee"
                        title={t('inbox.info.assignee')}
                        leading={icon(UserRound)}
                        trailing={c.assignee?.name ?? t('inbox.info.nobody')}
                        chevron={canAssign}
                        onPress={
                            canAssign ? () => setSheet('assign') : undefined
                        }
                    />
                    <FormItem
                        title={t('inbox.info.owner')}
                        leading={icon(c.owner_type === 'ai' ? Bot : Users)}
                        trailing={
                            c.owner_type === 'ai'
                                ? t('inbox.info.ownerAi')
                                : t('inbox.info.ownerHuman')
                        }
                    />
                    <FormItem
                        title={t('inbox.info.number')}
                        subtitle={c.phone_number.display_phone_number}
                        leading={icon(Smartphone)}
                        trailing={c.phone_number.verified_name}
                    />
                </FormSection>
                <FormSection title={t('inbox.info.labels')}>
                    <FormItem
                        testID="panel-labels"
                        title={
                            k?.tags.length
                                ? k.tags.map((x) => x.name).join(', ')
                                : t('inbox.info.noLabels')
                        }
                        leading={icon(Tags)}
                        chevron={can('contacts.update')}
                        onPress={
                            can('contacts.update')
                                ? () => setSheet('labels')
                                : undefined
                        }
                    />
                </FormSection>
                <FormSection title={t('inbox.info.consent')}>
                    <FormItem
                        title={t('inbox.info.marketing')}
                        leading={icon(Megaphone)}
                        trailing={consent(k?.consent.marketing.status)}
                    />
                    <FormItem
                        title={t('inbox.info.service')}
                        leading={icon(MessageSquare)}
                        trailing={consent(k?.consent.service.status)}
                    />
                    {k?.email ? (
                        <FormItem
                            title={t('inbox.info.email')}
                            leading={icon(UserRound)}
                            trailing={k.email}
                        />
                    ) : null}
                </FormSection>
                {k?.referrals?.length ? (
                    <FormSection title={t('inbox.info.ad')}>
                        {k.referrals.slice(0, 3).map((r) => {
                            const thumb = httpsOnly(
                                r.thumbnail_url || r.image_url,
                            );
                            const link = httpsOnly(r.source_url);
                            return (
                                <FormItem
                                    key={r.id}
                                    testID="panel-ad-referral"
                                    title={
                                        r.headline
                                            ? t('inbox.info.adFrom', {
                                                  headline: r.headline,
                                              })
                                            : t('inbox.info.adFromNoHeadline')
                                    }
                                    subtitle={r.body || undefined}
                                    leading={
                                        thumb ? (
                                            <Image
                                                source={{ uri: thumb }}
                                                contentFit="cover"
                                                style={{
                                                    width: 40,
                                                    height: 40,
                                                    borderRadius: 6,
                                                }}
                                            />
                                        ) : (
                                            icon(Megaphone)
                                        )
                                    }
                                    chevron={link != null}
                                    onPress={
                                        link
                                            ? () =>
                                                  void Linking.openURL(
                                                      link,
                                                  ).catch(() => undefined)
                                            : undefined
                                    }
                                />
                            );
                        })}
                    </FormSection>
                ) : null}
                <FormSection title={t('inbox.info.notes')}>
                    {(notes.data ?? []).slice(0, 3).map((n) => (
                        <FormItem
                            key={n.id}
                            title={n.body}
                            leading={icon(StickyNote, colors.warning)}
                        />
                    ))}
                </FormSection>
                <FormSection>
                    <FormItem
                        testID="panel-open-contact"
                        title={t('inbox.info.openContact')}
                        leading={icon(UserRound)}
                        chevron
                        onPress={() => router.push(`/contacts/${c.contact.id}`)}
                    />
                </FormSection>
                <FormSection title={t('inbox.info.actions')}>
                    {canAssign && myId && c.assignee?.id !== myId ? (
                        <FormItem
                            testID="panel-assign-me"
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
                    {canReply && c.owner_type === 'ai' ? (
                        <FormItem
                            title={t('inbox.actions.takeover')}
                            leading={icon(Hand)}
                            onPress={() =>
                                run(
                                    { kind: 'takeover' },
                                    t('inbox.actions.takenOver'),
                                )
                            }
                        />
                    ) : null}
                    {canReply ? (
                        <FormItem
                            title={t('inbox.actions.handoff')}
                            leading={icon(ArrowRightLeft)}
                            chevron
                            onPress={() => setSheet('handoff')}
                        />
                    ) : null}
                    {canReply ? (
                        <FormItem
                            title={t('inbox.actions.offer')}
                            leading={icon(Gift)}
                            chevron
                            onPress={() => setSheet('offers')}
                        />
                    ) : null}
                    {canReply ? (
                        <FormItem
                            testID="panel-toggle"
                            title={
                                c.status === 'open'
                                    ? t('inbox.actions.close')
                                    : t('inbox.actions.reopen')
                            }
                            tone={
                                c.status === 'open' ? 'destructive' : 'accent'
                            }
                            leading={
                                c.status === 'open'
                                    ? icon(Lock, colors.danger)
                                    : icon(LockOpen)
                            }
                            onPress={() =>
                                run(
                                    {
                                        kind:
                                            c.status === 'open'
                                                ? 'close'
                                                : 'reopen',
                                    },
                                    c.status === 'open'
                                        ? t('inbox.actions.closed')
                                        : t('inbox.actions.reopened'),
                                )
                            }
                        />
                    ) : null}
                </FormSection>
            </Form>
            <ActionsSheet
                visible={sheet !== null}
                initialView={sheet ?? 'menu'}
                onClose={() => setSheet(null)}
                c={c}
                windowOpen={win.open}
                onQueue={(body, preview) =>
                    queueMessage(
                        ws.id,
                        id,
                        { type: 'raw', body, preview },
                        c.phone_number.id,
                    )
                }
                onOfferTemplate={(tid) => {
                    setSheet(null);
                    setTemplateId(tid);
                }}
            />
            <TemplateSheet
                visible={templateId !== undefined}
                onClose={() => setTemplateId(undefined)}
                accountId={c.phone_number.account_id}
                contact={contact.data ?? c.contact}
                ws={ws}
                headers={headers}
                initialTemplateId={templateId}
                onSend={(choice) => {
                    queueMessage(
                        ws.id,
                        id,
                        {
                            type: 'template',
                            name: choice.name,
                            language: choice.language,
                            params: choice.params as
                                Record<string, unknown> | undefined,
                            preview: choice.preview,
                        },
                        c.phone_number.id,
                    );
                    toast.show(t('inbox.template.sent'), 'success');
                }}
            />
        </>
    );
}
