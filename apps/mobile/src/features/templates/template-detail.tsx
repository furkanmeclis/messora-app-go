import { RNHostView } from '@expo/ui';
import { Stack } from 'expo-router';
import {
    Copy,
    LayoutTemplate,
    Trash2,
    TriangleAlert,
} from 'lucide-react-native';
import { Alert, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { Notice, StatusPill } from '@/features/campaigns/pills';
import { planReadOnly } from '@/features/gates/gates';
import { useAuthHeaders } from '@/features/inbox/media';
import { definitionView } from '@/features/inbox/template-view';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Form,
    FormItem,
    FormSection,
    MAX_FONT_SCALE,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import { useDeleteTemplate, useTemplate } from './api';
import { rejectionOf, statusTone } from './draft';
import { TemplatePreviewBubble } from './preview';
import { categoryLabel, statusLabel } from './template-list';

/**
 * One template as a native grouped list: status and Meta's verdict, its
 * facts, the message as the customer sees it, and copy or delete. With
 * `header` (phones) its name is the native header's title.
 */
export function TemplateDetail({
    id,
    onDeleted,
    onCopy,
    header,
}: {
    id: string;
    onDeleted: () => void;
    /** Opens the builder with this template's content. */
    onCopy?: (id: string) => void;
    header?: boolean;
}) {
    const { t, intl } = useI18n();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const can = useCan();
    const me = useMe();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const tpl = useTemplate(id);
    const del = useDeleteTemplate();
    const manage = can('templates.manage') && !planReadOnly(me.data);

    if (tpl.isPending) return <StateView kind="loading" />;
    if (tpl.isError || !tpl.data)
        return (
            <StateView
                kind="error"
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
        <View testID="template-detail" style={{ flex: 1 }}>
            {header ? <Stack.Screen options={{ title: x.name }} /> : null}
            <Form>
                <FormSection>
                    <RNHostView matchContents={{ vertical: true }}>
                        <View style={{ gap: spacing.sm, paddingVertical: 4 }}>
                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: spacing.sm,
                                }}
                            >
                                <LayoutTemplate
                                    color={colors.primary}
                                    size={22}
                                />
                                <Text
                                    role="heading"
                                    selectable
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.headline,
                                        { color: colors.text, flex: 1 },
                                    ]}
                                >
                                    {x.name}
                                </Text>
                                <StatusPill
                                    tone={statusTone(x.status)}
                                    label={statusLabel(t, x.status)}
                                />
                            </View>
                            {rejected ? (
                                <Notice
                                    tone="danger"
                                    icon={TriangleAlert}
                                    title={t('templates.detail.rejected')}
                                    body={rejected}
                                />
                            ) : null}
                        </View>
                    </RNHostView>
                </FormSection>
                <FormSection>
                    {x.account_name ? (
                        <FormItem
                            title={t('templates.detail.account')}
                            trailing={x.account_name}
                        />
                    ) : null}
                    <FormItem
                        title={t('templates.detail.language')}
                        trailing={x.language}
                    />
                    <FormItem
                        title={t('templates.detail.category')}
                        trailing={categoryLabel(t, x.category)}
                    />
                    <FormItem
                        title={t('templates.detail.format')}
                        trailing={
                            x.parameter_format?.toUpperCase() === 'NAMED'
                                ? t('templates.builder.named')
                                : t('templates.builder.positional')
                        }
                    />
                    {quality &&
                    ['GREEN', 'YELLOW', 'RED', 'UNKNOWN'].includes(quality) ? (
                        <FormItem
                            title={t('templates.detail.quality')}
                            trailing={t(
                                `templates.quality.${quality}` as MessageKey,
                            )}
                        />
                    ) : null}
                </FormSection>
                <FormSection
                    title={t('templates.detail.preview')}
                    footer={
                        x.synced_at
                            ? t('templates.detail.synced', {
                                  time: formatWhen(x.synced_at, intl),
                              })
                            : undefined
                    }
                >
                    <RNHostView matchContents>
                        <View style={{ paddingVertical: 4 }}>
                            <TemplatePreviewBubble
                                testID="template-preview"
                                label={t('templates.detail.preview')}
                                view={definitionView(x, {})}
                                ws={ws}
                                headers={headers}
                            />
                        </View>
                    </RNHostView>
                </FormSection>
                {manage ? (
                    <FormSection footer={t('templates.detail.noEdit')}>
                        {onCopy ? (
                            <FormItem
                                testID="template-copy"
                                title={t('templates.detail.copy')}
                                leading={
                                    <Copy color={colors.primary} size={20} />
                                }
                                tone="accent"
                                onPress={() => onCopy(x.id)}
                            />
                        ) : null}
                        <FormItem
                            testID="template-delete"
                            title={
                                del.isPending
                                    ? `${t('templates.delete.action')}…`
                                    : t('templates.delete.action')
                            }
                            leading={<Trash2 color={colors.danger} size={20} />}
                            tone="destructive"
                            onPress={del.isPending ? undefined : confirmDelete}
                        />
                    </FormSection>
                ) : null}
            </Form>
        </View>
    );
}

export function NoTemplateSelected() {
    const { t } = useI18n();
    return (
        <StateView
            kind="empty"
            icon={LayoutTemplate}
            title={t('templates.select')}
        />
    );
}
