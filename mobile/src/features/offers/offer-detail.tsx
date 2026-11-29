import { useRouter } from 'expo-router';
import { Pencil, Send, Square, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { Button, Card, ErrorState, LoadingState, Text, useToast } from '@/ui';

import {
    useDeleteOffer,
    useEndOffer,
    useOffer,
    useOfferTemplates,
} from './api';
import { formatPeriod, OfferImage, OfferStatusBadge } from './parts';
import { SendOfferSheet } from './send-sheet';

/** One offer: what it says, its template, and send, edit, end, delete. */
export function OfferDetail({
    id,
    onDeleted,
}: {
    id: string;
    onDeleted?: () => void;
}) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const router = useRouter();
    const can = useCan();
    const toast = useToast();
    const q = useOffer(id);
    const templates = useOfferTemplates(Boolean(q.data?.template_id));
    const end = useEndOffer();
    const del = useDeleteOffer();
    const [sending, setSending] = useState(false);
    if (q.isPending) return <LoadingState />;
    if (!q.data)
        return (
            <ErrorState
                body={errorMessage(t, q.error)}
                onRetry={() => void q.refetch()}
            />
        );
    const o = q.data;
    const manage = can('templates.manage');
    const tpl = templates.data?.find((x) => x.id === o.template_id);
    const period = formatPeriod(o, intl);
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

    const row = (label: string, value?: string | null) =>
        value ? (
            <View style={{ gap: 2 }}>
                <Text variant="caption" color="textMuted">
                    {label}
                </Text>
                <Text selectable>{value}</Text>
            </View>
        ) : null;

    return (
        <ScrollView
            testID="offer-detail"
            contentContainerStyle={{
                padding: spacing.lg,
                gap: spacing.md,
                paddingBottom: spacing.xxl,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    gap: spacing.md,
                    alignItems: 'center',
                }}
            >
                <OfferImage
                    assetId={o.image_asset_id}
                    url={o.image_url}
                    size={88}
                />
                <View style={{ flex: 1, gap: spacing.xxs }}>
                    <Text variant="heading" role="heading">
                        {o.title}
                    </Text>
                    {o.discount_text ? (
                        <Text variant="bodyStrong" color="primary">
                            {o.discount_text}
                        </Text>
                    ) : null}
                    <OfferStatusBadge status={o.status} />
                </View>
            </View>
            <Card>
                <View style={{ gap: spacing.sm }}>
                    {row(t('offers.fields.starts'), period.start)}
                    {row(t('offers.fields.ends'), period.end)}
                    {row(t('offers.fields.product'), o.product)}
                    {row(t('offers.fields.description'), o.description)}
                    {row(t('offers.fields.coupon'), o.coupon_code)}
                    {row(t('offers.fields.cta'), o.cta_url)}
                    {row(
                        t('offers.fields.template'),
                        o.template_id
                            ? tpl
                                ? `${tpl.name} (${tpl.language})`
                                : '…'
                            : t('offers.noTemplate'),
                    )}
                </View>
            </Card>
            {can('conversations.reply') ? (
                <Button
                    testID="offer-send"
                    icon={Send}
                    label={t('offers.send.action')}
                    disabled={o.status !== 'active'}
                    accessibilityHint={
                        o.status !== 'active'
                            ? t('offers.send.notActive')
                            : undefined
                    }
                    onPress={() => setSending(true)}
                />
            ) : null}
            {o.status !== 'active' && can('conversations.reply') ? (
                <Text variant="caption" color="textMuted">
                    {t('offers.send.notActive')}
                </Text>
            ) : null}
            {manage ? (
                <View style={{ gap: spacing.sm }}>
                    <Button
                        testID="offer-edit"
                        variant="secondary"
                        icon={Pencil}
                        label={t('offers.edit')}
                        onPress={() =>
                            router.push({
                                pathname: '/offers/edit',
                                params: { id: o.id },
                            } as never)
                        }
                    />
                    {o.status === 'active' || o.status === 'scheduled' ? (
                        <Button
                            variant="secondary"
                            icon={Square}
                            label={t('offers.end')}
                            loading={end.isPending}
                            onPress={() =>
                                confirm(
                                    t('offers.endTitle', { title: o.title }),
                                    t('offers.endBody'),
                                    t('offers.end'),
                                    () =>
                                        end.mutate(o.id, {
                                            onSuccess: () =>
                                                toast.show(
                                                    t('offers.ended'),
                                                    'success',
                                                ),
                                            onError: (err) =>
                                                toast.show(
                                                    errorMessage(t, err),
                                                    'error',
                                                ),
                                        }),
                                )
                            }
                        />
                    ) : null}
                    <Button
                        testID="offer-delete"
                        variant="ghost"
                        icon={Trash2}
                        label={t('offers.delete')}
                        loading={del.isPending}
                        onPress={() =>
                            confirm(
                                t('offers.deleteTitle', { title: o.title }),
                                t('offers.deleteBody'),
                                t('common.delete'),
                                () =>
                                    del.mutate(o.id, {
                                        onSuccess: () => {
                                            toast.show(
                                                t('offers.deleted'),
                                                'success',
                                            );
                                            onDeleted?.();
                                        },
                                        onError: (err) =>
                                            toast.show(
                                                errorMessage(t, err),
                                                'error',
                                            ),
                                    }),
                            )
                        }
                    />
                </View>
            ) : null}
            <SendOfferSheet
                offer={o}
                visible={sending}
                onClose={() => setSending(false)}
            />
        </ScrollView>
    );
}
