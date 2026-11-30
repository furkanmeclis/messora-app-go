import { Copy, LayoutTemplate, Trash2 } from 'lucide-react-native';
import { Alert, ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { useAuthHeaders } from '@/features/inbox/media';
import {
    definitionView,
    TemplateMessage,
} from '@/features/inbox/template-view';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Badge,
    Banner,
    Button,
    EmptyState,
    ErrorState,
    LoadingState,
    Text,
    useToast,
} from '@/ui';

import { useDeleteTemplate, useTemplate } from './api';
import { rejectionOf, statusTone } from './draft';
import { categoryLabel, statusLabel } from './template-list';

function Row({ label, value }: { label: string; value: string }) {
    const { spacing } = useTheme();
    return (
        <View
            accessible
            accessibilityLabel={`${label}: ${value}`}
            style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: spacing.md,
                paddingVertical: spacing.xs,
            }}
        >
            <Text color="textMuted">{label}</Text>
            <Text style={{ flexShrink: 1, textAlign: 'right' }}>{value}</Text>
        </View>
    );
}

/** One template: status, Meta's verdict, and the message as it looks. */
export function TemplateDetail({
    id,
    onDeleted,
    onCopy,
}: {
    id: string;
    onDeleted: () => void;
    /** Opens the builder with this template's content. */
    onCopy?: (id: string) => void;
}) {
    const { t, intl } = useI18n();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const can = useCan();
    const me = useMe();
    const toast = useToast();
    const { colors, spacing, radius } = useTheme();
    const tpl = useTemplate(id);
    const del = useDeleteTemplate();
    const manage = can('templates.manage') && !planReadOnly(me.data);

    if (tpl.isPending) return <LoadingState />;
    if (tpl.isError || !tpl.data)
        return (
            <ErrorState
                body={errorMessage(t, tpl.error)}
                onRetry={() => void tpl.refetch()}
            />
        );
    const x = tpl.data;
    const rejected = rejectionOf(x);
    const quality = x.quality_score?.toUpperCase();
    const confirmDelete = () =>
        Alert.alert(
            t('templates.delete.title', { name: x.name }),
            t('templates.delete.body'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('common.delete'),
                    style: 'destructive',
                    onPress: () =>
                        del.mutate(x.id, {
                            onSuccess: () => {
                                toast.show(
                                    t('templates.delete.done'),
                                    'success',
                                );
                                onDeleted();
                            },
                            onError: (e) =>
                                toast.show(errorMessage(t, e), 'error'),
                        }),
                },
            ],
        );

    return (
        <ScrollView
            testID="template-detail"
            contentContainerStyle={{
                padding: spacing.lg,
                gap: spacing.lg,
                paddingBottom: spacing.xxl,
            }}
        >
            <View style={{ gap: spacing.xs }}>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                    }}
                >
                    <LayoutTemplate color={colors.primary} size={22} />
                    <Text variant="heading" style={{ flex: 1 }} selectable>
                        {x.name}
                    </Text>
                    <Badge
                        tone={statusTone(x.status)}
                        label={statusLabel(t, x.status)}
                    />
                </View>
            </View>
            {rejected ? (
                <Banner
                    tone="danger"
                    title={t('templates.detail.rejected')}
                    body={rejected}
                />
            ) : null}
            <View
                style={{
                    padding: spacing.md,
                    borderRadius: radius.xl,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                }}
            >
                {x.account_name ? (
                    <Row
                        label={t('templates.detail.account')}
                        value={x.account_name}
                    />
                ) : null}
                <Row
                    label={t('templates.detail.language')}
                    value={x.language}
                />
                <Row
                    label={t('templates.detail.category')}
                    value={categoryLabel(t, x.category)}
                />
                <Row
                    label={t('templates.detail.format')}
                    value={
                        x.parameter_format?.toUpperCase() === 'NAMED'
                            ? t('templates.builder.named')
                            : t('templates.builder.positional')
                    }
                />
                {quality &&
                ['GREEN', 'YELLOW', 'RED', 'UNKNOWN'].includes(quality) ? (
                    <Row
                        label={t('templates.detail.quality')}
                        value={t(`templates.quality.${quality}` as MessageKey)}
                    />
                ) : null}
            </View>
            <View style={{ gap: spacing.sm }}>
                <Text variant="overline" color="textMuted">
                    {t('templates.detail.preview')}
                </Text>
                <View
                    style={{
                        padding: spacing.md,
                        borderRadius: radius.xl,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    <View style={{ alignSelf: 'flex-end', maxWidth: '92%' }}>
                        <TemplateMessage
                            v={definitionView(x, {})}
                            ws={ws}
                            headers={headers}
                        />
                    </View>
                </View>
                {x.synced_at ? (
                    <Text variant="caption" color="textMuted">
                        {t('templates.detail.synced', {
                            time: formatWhen(x.synced_at, intl),
                        })}
                    </Text>
                ) : null}
            </View>
            {manage ? (
                <View style={{ gap: spacing.sm }}>
                    <Text variant="caption" color="textMuted">
                        {t('templates.detail.noEdit')}
                    </Text>
                    {onCopy ? (
                        <Button
                            testID="template-copy"
                            variant="secondary"
                            icon={Copy}
                            label={t('templates.detail.copy')}
                            onPress={() => onCopy(x.id)}
                        />
                    ) : null}
                    <Button
                        testID="template-delete"
                        variant="danger"
                        icon={Trash2}
                        label={t('templates.delete.action')}
                        loading={del.isPending}
                        onPress={confirmDelete}
                    />
                </View>
            ) : null}
        </ScrollView>
    );
}

export function NoTemplateSelected() {
    const { t } = useI18n();
    return <EmptyState icon={LayoutTemplate} title={t('templates.select')} />;
}
