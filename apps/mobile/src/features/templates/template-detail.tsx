import { Stack } from 'expo-router';
import {
    Building2,
    Copy,
    Gauge,
    Languages,
    LayoutTemplate,
    Trash2,
    Variable,
} from 'lucide-react-native';
import { Alert, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    GroupBox,
    MAX_FONT_SCALE,
    Pill,
    ScrollBody,
    SheetInfo,
    SheetRow,
    SheetSection,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import { useDeleteTemplate, useTemplate } from './api';
import { rejectionOf, statusTone } from './draft';
import { categoryIcon, categoryLabel, statusLabel } from './labels';
import { languageName } from './languages';
import { shapeOf } from './params';
import { TemplateFullPreview, TemplateStatusNotice } from './template-picker';

/**
 * One template: its status and, when Meta said no, why and what to do; the
 * message as the customer sees it; its facts; copy and delete. With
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
    const hasExamples = Object.keys(shapeOf(x).examples).length > 0;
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
            <ScrollBody
                grouped
                refreshing={tpl.isRefetching}
                onRefresh={() => void tpl.refetch()}
            >
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: spacing.sm,
                    }}
                >
                    {/* On phones the name is in the header already. */}
                    {header ? null : (
                        <Text
                            role="heading"
                            selectable
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.title,
                                { color: colors.text, flexShrink: 1 },
                            ]}
                        >
                            {x.name}
                        </Text>
                    )}
                    <Pill
                        testID="template-status"
                        tone={statusTone(x.status)}
                        label={statusLabel(t, x.status)}
                    />
                </View>
                <TemplateStatusNotice template={x} />
                <GroupBox
                    title={t('templates.detail.preview')}
                    footer={
                        hasExamples
                            ? t('templates.detail.previewHint')
                            : undefined
                    }
                    padded={false}
                >
                    <TemplateFullPreview template={x} />
                </GroupBox>
                <SheetSection
                    title={t('templates.detail.facts')}
                    footer={
                        [
                            x.synced_at
                                ? t('templates.detail.synced', {
                                      time: formatWhen(x.synced_at, intl),
                                  })
                                : null,
                            rejected
                                ? t('templates.detail.metaReason', {
                                      code: rejected,
                                  })
                                : null,
                        ]
                            .filter(Boolean)
                            .join(' · ') || undefined
                    }
                >
                    <SheetInfo
                        icon={categoryIcon(x.category)}
                        label={t('templates.detail.category')}
                        value={categoryLabel(t, x.category)}
                    />
                    <SheetInfo
                        icon={Languages}
                        label={t('templates.detail.language')}
                        value={`${languageName(x.language)} (${x.language})`}
                    />
                    {x.account_name ? (
                        <SheetInfo
                            icon={Building2}
                            label={t('templates.detail.account')}
                            value={x.account_name}
                        />
                    ) : null}
                    {hasExamples ? (
                        <SheetInfo
                            icon={Variable}
                            label={t('templates.detail.format')}
                            value={
                                x.parameter_format?.toUpperCase() === 'NAMED'
                                    ? t('templates.builder.named')
                                    : t('templates.builder.positional')
                            }
                        />
                    ) : null}
                    {quality &&
                    ['GREEN', 'YELLOW', 'RED', 'UNKNOWN'].includes(quality) ? (
                        <SheetInfo
                            icon={Gauge}
                            label={t('templates.detail.quality')}
                            value={t(
                                `templates.quality.${quality}` as MessageKey,
                            )}
                        />
                    ) : null}
                </SheetSection>
                {manage ? (
                    <SheetSection
                        title={t('templates.detail.actions')}
                        footer={t('templates.detail.noEdit')}
                    >
                        {onCopy ? (
                            <SheetRow
                                testID="template-copy"
                                icon={Copy}
                                title={t('templates.detail.copy')}
                                chevron
                                onPress={() => onCopy(x.id)}
                            />
                        ) : null}
                        <SheetRow
                            testID="template-delete"
                            icon={Trash2}
                            title={
                                del.isPending
                                    ? `${t('templates.delete.action')}…`
                                    : t('templates.delete.action')
                            }
                            destructive
                            disabled={del.isPending}
                            onPress={confirmDelete}
                        />
                    </SheetSection>
                ) : null}
            </ScrollBody>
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
