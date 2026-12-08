import { RNHostView } from '@expo/ui';
import { useRouter } from 'expo-router';
import {
    Megaphone,
    Pencil,
    Send,
    ShieldCheck,
    Square,
    Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { useTimeZone } from '@/ui/date';
import {
    Form,
    FormItem,
    FormSection,
    MAX_FONT_SCALE,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    useDeleteOffer,
    useEndOffer,
    useOffer,
    useOfferTemplates,
} from './api';
import type { Offer } from './form';
import { approvalOf } from './guide';
import { formatPeriod, OfferImage, OfferStatusBadge } from './parts';
import { SendOfferSheet } from './send-sheet';

/**
 * Edit, end and delete with their confirmations, shared by the detail
 * screen and the list's long-press menu.
 */
export function useOfferActions(onDeleted?: () => void) {
    const { t } = useI18n();
    const router = useRouter();
    const toast = useToast();
    const end = useEndOffer();
    const del = useDeleteOffer();
    const confirm = (
        title: string,
        body: string,
        action: string,
        run: () => void,
    ) =>
        Alert.alert(title, body, [
            { text: t('common.cancel'), style: 'cancel' },
            { text: action, style: 'destructive', onPress: run },
        ]);
    return {
        ending: end.isPending,
        deleting: del.isPending,
        edit: (o: Offer) =>
            router.push({
                pathname: '/offers/edit',
                params: { id: o.id },
            } as never),
        end: (o: Offer) =>
            confirm(
                t('offers.endTitle', { title: o.title }),
                t('offers.endBody'),
                t('offers.end'),
                () =>
                    end.mutate(o.id, {
                        onSuccess: () =>
                            toast.show(t('offers.ended'), 'success'),
                        onError: (err) =>
                            toast.show(errorMessage(t, err), 'error'),
                    }),
            ),
        remove: (o: Offer) =>
            confirm(
                t('offers.deleteTitle', { title: o.title }),
                t('offers.deleteBody'),
                t('common.delete'),
                () =>
                    del.mutate(o.id, {
                        onSuccess: () => {
                            toast.show(t('offers.deleted'), 'success');
                            onDeleted?.();
                        },
                        onError: (err) =>
                            toast.show(errorMessage(t, err), 'error'),
                    }),
            ),
    };
}

/** Whether an offer can still be ended. */
export const canEnd = (o: Offer) =>
    o.status === 'active' || o.status === 'scheduled';

/**
 * One offer as a native grouped list: what it says, its template, and
 * send, edit, end and delete.
 */
export function OfferDetail({
    id,
    onDeleted,
}: {
    id: string;
    onDeleted?: () => void;
}) {
    const { t } = useI18n();
    const q = useOffer(id);
    if (q.isPending) return <StateView kind="loading" />;
    if (!q.data)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, q.error)}
                onRetry={() => void q.refetch()}
            />
        );
    return <Loaded o={q.data} onDeleted={onDeleted} />;
}

function Loaded({ o, onDeleted }: { o: Offer; onDeleted?: () => void }) {
    const { t, intl } = useI18n();
    const tz = useTimeZone();
    const { colors } = useTheme();
    const can = useCan();
    const templates = useOfferTemplates(Boolean(o.template_id));
    const actions = useOfferActions(onDeleted);
    const [sending, setSending] = useState(false);
    const manage = can('templates.manage');
    const reply = can('conversations.reply');
    const tpl = templates.data?.find((x) => x.id === o.template_id);
    const router = useRouter();
    const approval = approvalOf(tpl);
    const startable = approval === 'approved' && o.status !== 'expired';
    const period = formatPeriod(o, intl, tz.zone);
    const icon = (I: typeof Send, color = colors.primary) => (
        <I color={color} size={20} />
    );
    const fields: [string, string | null | undefined][] = [
        [t('offers.fields.starts'), period.start],
        [t('offers.fields.ends'), period.end],
        [t('offers.fields.product'), o.product],
        [t('offers.fields.description'), o.description],
        [t('offers.fields.coupon'), o.coupon_code],
        [t('offers.fields.cta'), o.cta_url],
        [
            t('offers.fields.template'),
            o.template_id
                ? tpl
                    ? `${tpl.name} (${tpl.language})`
                    : '…'
                : t('offers.noTemplate'),
        ],
    ];

    return (
        <>
            <Form testID="offer-detail">
                <FormSection>
                    <RNHostView matchContents={{ vertical: true }}>
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 14,
                                paddingVertical: 8,
                            }}
                        >
                            <OfferImage
                                assetId={o.image_asset_id}
                                url={o.image_url}
                                size={72}
                            />
                            <View style={{ flex: 1, gap: 4 }}>
                                <Text
                                    role="heading"
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.title,
                                        { color: colors.text },
                                    ]}
                                >
                                    {o.title}
                                </Text>
                                {o.discount_text ? (
                                    <Text
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        style={[
                                            systemType.bodyStrong,
                                            { color: colors.primary },
                                        ]}
                                    >
                                        {o.discount_text}
                                    </Text>
                                ) : null}
                                <OfferStatusBadge status={o.status} />
                            </View>
                        </View>
                    </RNHostView>
                </FormSection>
                <FormSection title={t('offers.details')}>
                    {fields
                        .filter(([, v]) => Boolean(v))
                        .map(([label, value]) => (
                            <FormItem
                                key={label}
                                title={value!}
                                subtitle={label}
                            />
                        ))}
                </FormSection>
                {o.template_id ? (
                    <FormSection
                        testID="offer-approval"
                        footer={
                            approval === 'pending'
                                ? t('offers.guide.done.pending')
                                : approval === 'rejected'
                                  ? tpl?.rejected_reason
                                      ? t('offers.guide.done.rejected', {
                                            reason: tpl.rejected_reason,
                                        })
                                      : t('offers.guide.done.rejectedNoReason')
                                  : !startable && can('campaigns.create')
                                    ? t('offers.guide.done.startDisabled')
                                    : undefined
                        }
                    >
                        <FormItem
                            testID="offer-approval-status"
                            title={t(`offers.approval.${approval}`)}
                            subtitle={t('offers.approval.label')}
                            leading={icon(
                                ShieldCheck,
                                approval === 'approved'
                                    ? colors.success
                                    : approval === 'rejected'
                                      ? colors.danger
                                      : colors.textMuted,
                            )}
                        />
                        {can('campaigns.create') ? (
                            <FormItem
                                testID="offer-start-campaign"
                                title={t('offers.startCampaign')}
                                leading={icon(
                                    Megaphone,
                                    startable
                                        ? colors.primary
                                        : colors.textMuted,
                                )}
                                tone={startable ? 'accent' : 'default'}
                                chevron={startable}
                                onPress={
                                    startable
                                        ? () =>
                                              router.push({
                                                  pathname: '/campaigns/new',
                                                  params: { offer: o.id },
                                              } as never)
                                        : undefined
                                }
                            />
                        ) : null}
                    </FormSection>
                ) : null}
                {reply ? (
                    <FormSection
                        footer={
                            o.status !== 'active'
                                ? t('offers.send.notActive')
                                : undefined
                        }
                    >
                        <FormItem
                            testID="offer-send"
                            title={t('offers.send.action')}
                            leading={icon(
                                Send,
                                o.status === 'active'
                                    ? colors.primary
                                    : colors.textMuted,
                            )}
                            tone={o.status === 'active' ? 'accent' : 'default'}
                            onPress={
                                o.status === 'active'
                                    ? () => setSending(true)
                                    : undefined
                            }
                        />
                    </FormSection>
                ) : null}
                {manage ? (
                    <FormSection title={t('offers.manage')}>
                        <FormItem
                            testID="offer-edit"
                            title={t('offers.edit')}
                            leading={icon(Pencil)}
                            chevron
                            onPress={() => actions.edit(o)}
                        />
                        {canEnd(o) ? (
                            <FormItem
                                testID="offer-end"
                                title={t('offers.end')}
                                leading={icon(Square, colors.danger)}
                                tone="destructive"
                                onPress={
                                    actions.ending
                                        ? undefined
                                        : () => actions.end(o)
                                }
                            />
                        ) : null}
                        <FormItem
                            testID="offer-delete"
                            title={t('offers.delete')}
                            leading={icon(Trash2, colors.danger)}
                            tone="destructive"
                            onPress={
                                actions.deleting
                                    ? undefined
                                    : () => actions.remove(o)
                            }
                        />
                    </FormSection>
                ) : null}
            </Form>
            <SendOfferSheet
                offer={o}
                visible={sending}
                onClose={() => setSending(false)}
            />
        </>
    );
}
