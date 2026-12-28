import { useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import {
    Building2,
    CalendarClock,
    Clock,
    Copy,
    Gauge,
    Languages,
    LayoutTemplate,
    Pencil,
    RefreshCw,
    Tag,
    Trash2,
    UserRound,
    Users,
    Variable,
} from 'lucide-react-native';
import { Alert, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    GroupBox,
    MAX_FONT_SCALE,
    Notice,
    Pill,
    ScrollBody,
    SheetInfo,
    SheetRow,
    SheetSection,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    templateKeys,
    useDeleteTemplate,
    useTemplate,
    useTemplateUsage,
} from './api';
import { useTemplateDates } from './dates';
import {
    TemplateFigures,
    TemplateTimeline,
    TemplateUses,
} from './detail-sections';
import { rejectionOf, statusTone } from './draft';
import { blockedText, editableHere, editsLeft } from './edit';
import { categoryNews, codeWords, qualityLabel, QUALITIES } from './insight';
import { categoryIcon, categoryLabel, statusLabel } from './labels';
import { languageName } from './languages';
import { shapeOf } from './params';
import { TemplateTagsSection } from './tag-sheets';
import { TemplateFullPreview, TemplateStatusNotice } from './template-picker';

/** Whether this member may change a submitted template (or ask for it). */
export function useCanEditTemplate(): boolean {
    const can = useCan();
    const me = useMe();
    return (
        (can('templates.manage') || can('templates.create')) &&
        !planReadOnly(me.data)
    );
}

/**
 * One template: its status and, when Meta said no, why and what to do; the
 * message as the customer sees it; its tags and facts; its figures, where
 * it is used and what happened to it; edit, copy and delete. What a server
 * does not know yet is left out. With `header` (phones) its name is the
 * native header's title.
 */
export function TemplateDetail({
    id,
    onDeleted,
    onCopy,
    onEdit,
    header,
}: {
    id: string;
    onDeleted: () => void;
    /** Opens the builder with this template's content. */
    onCopy?: (id: string) => void;
    /** Opens the builder to change this template. */
    onEdit?: (id: string) => void;
    header?: boolean;
}) {
    const { t, intl } = useI18n();
    const can = useCan();
    const me = useMe();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const tpl = useTemplate(id);
    const { ws } = useApi();
    const qc = useQueryClient();
    const { when, day } = useTemplateDates();
    const del = useDeleteTemplate();
    const usage = useTemplateUsage(id);
    const mayEdit = useCanEditTemplate();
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
    const news = categoryNews(t, x, day);
    const departments = (x.departments ?? []).map((v) => v.name).join(', ');
    const edit = mayEdit && onEdit ? usage.data?.edit : undefined;
    const here = editableHere(x);
    const blocked = edit && blockedText(t, edit, when);
    const canCopy = manage && onCopy;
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
                onRefresh={() =>
                    void qc.invalidateQueries({
                        queryKey: templateKeys.all(ws.id),
                    })
                }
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
                {news ? (
                    <Notice
                        testID="template-category-news"
                        tone={news.announced ? 'warning' : 'info'}
                        icon={Tag}
                        title={news.title}
                        body={news.body}
                    />
                ) : null}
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
                <TemplateTagsSection template={x} canChange={manage} />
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
                    {x.sub_category ? (
                        <SheetInfo
                            icon={Tag}
                            label={t('templates.detail.subCategory')}
                            value={codeWords(x.sub_category)}
                        />
                    ) : null}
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
                    {quality && QUALITIES.includes(quality) ? (
                        <SheetInfo
                            testID="template-quality"
                            icon={Gauge}
                            label={t('templates.detail.quality')}
                            value={[
                                qualityLabel(t, quality),
                                t(
                                    `templates.qualityHelp.${quality as 'GREEN'}`,
                                ),
                                x.quality_reasons?.length
                                    ? t('templates.qualityHelp.reasons', {
                                          reasons: x.quality_reasons
                                              .map(codeWords)
                                              .join(', '),
                                      })
                                    : null,
                                x.quality_at
                                    ? t('templates.qualityHelp.since', {
                                          time: day(x.quality_at),
                                      })
                                    : null,
                            ]
                                .filter(Boolean)
                                .join('\n')}
                        />
                    ) : null}
                    {departments ? (
                        <SheetInfo
                            icon={Users}
                            label={t('templates.detail.departments')}
                            value={departments}
                        />
                    ) : null}
                    {x.submitted_by ? (
                        <SheetInfo
                            icon={UserRound}
                            label={t('templates.detail.submittedBy')}
                            value={x.submitted_by.name}
                        />
                    ) : null}
                    {x.submitted_at ? (
                        <SheetInfo
                            icon={CalendarClock}
                            label={t('templates.detail.submittedAt')}
                            value={when(x.submitted_at)}
                        />
                    ) : null}
                    {x.status_at ? (
                        <SheetInfo
                            icon={Clock}
                            label={t('templates.status.since')}
                            value={when(x.status_at)}
                        />
                    ) : null}
                    {x.meta_updated_at ? (
                        <SheetInfo
                            icon={RefreshCw}
                            label={t('templates.detail.metaUpdated')}
                            value={when(x.meta_updated_at)}
                        />
                    ) : null}
                </SheetSection>
                <TemplateFigures id={x.id} />
                {usage.data ? <TemplateUses usage={usage.data} /> : null}
                <TemplateTimeline id={x.id} />
                {edit || canCopy || manage ? (
                    <SheetSection
                        title={t('templates.detail.actions')}
                        footer={
                            edit
                                ? here
                                    ? (blocked ??
                                      editsLeft(t, edit) ??
                                      undefined)
                                    : t('templates.edit.onWeb')
                                : undefined
                        }
                    >
                        {edit && here ? (
                            <SheetRow
                                testID="template-edit"
                                icon={Pencil}
                                title={t('templates.edit.action')}
                                disabled={Boolean(blocked)}
                                chevron
                                onPress={() => onEdit?.(x.id)}
                            />
                        ) : null}
                        {canCopy ? (
                            <SheetRow
                                testID="template-copy"
                                icon={Copy}
                                title={t('templates.detail.copy')}
                                chevron
                                onPress={() => canCopy(x.id)}
                            />
                        ) : null}
                        {manage ? (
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
                        ) : null}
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
