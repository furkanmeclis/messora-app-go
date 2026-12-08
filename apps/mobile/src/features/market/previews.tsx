import { RNHostView } from '@expo/ui';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { FlowCanvas } from '@/features/automations/canvas';
import { TagDot } from '@/features/contacts/tag-picker';
import { useAuthHeaders } from '@/features/inbox/media';
import { definitionView } from '@/features/inbox/template-view';
import { exampleText } from '@/features/templates/browse';
import { TemplatePreviewBubble } from '@/features/templates/preview';
import { useI18n } from '@/i18n/i18n';
import {
    FilterChip,
    FormItem,
    FormNotice,
    FormSection,
    MAX_FONT_SCALE,
    systemType,
} from '@/ui/kit';

type Previews = Schemas['ExtensionPreviews'];
type AutomationPreview = Schemas['ExtensionAutomationPreview'];
type TemplatePreview = Schemas['ExtensionTemplatePreview'];

/**
 * What a content pack creates, shown in full before installing: only the
 * sections its manifest opts into (extension.yaml previews). Everything
 * comes from the extension's detail; nothing is installed or sent.
 */
export function ExtensionPreviews({ previews }: { previews: Previews }) {
    const { t } = useI18n();
    const { automations, templates, tags, segments } = previews;
    if (
        !automations?.length &&
        !templates?.length &&
        !tags?.length &&
        !segments?.length
    )
        return null;
    return (
        <>
            <FormNotice
                title={t('market.preview.title')}
                body={t('market.preview.hint')}
                tone="info"
            />
            {automations?.length ? (
                <FormSection
                    title={`${t('market.preview.tabs.automations')} (${automations.length})`}
                    footer={t('market.preview.disabled')}
                >
                    <Automations list={automations} />
                </FormSection>
            ) : null}
            {templates?.length ? (
                <FormSection
                    title={`${t('market.preview.tabs.templates')} (${templates.length})`}
                    footer={t('market.preview.draft')}
                >
                    <Templates list={templates} />
                </FormSection>
            ) : null}
            {tags?.length ? (
                <FormSection
                    title={`${t('market.preview.tabs.tags')} (${tags.length})`}
                >
                    {tags.map((tag) => (
                        <FormItem
                            key={tag.key}
                            title={tag.name}
                            leading={<TagDot color={tag.color} />}
                        />
                    ))}
                </FormSection>
            ) : null}
            {segments?.length ? (
                <FormSection
                    title={`${t('market.preview.tabs.segments')} (${segments.length})`}
                >
                    {segments.map((s) => (
                        <FormItem
                            key={s.key}
                            title={s.name}
                            subtitle={s.description || undefined}
                        />
                    ))}
                </FormSection>
            ) : null}
        </>
    );
}

/** The automations as chips; the chosen one on the read-only canvas. */
function Automations({ list }: { list: AutomationPreview[] }) {
    const { colors } = useTheme();
    const [key, setKey] = useState(list[0]!.key);
    const current = list.find((a) => a.key === key) ?? list[0]!;
    return (
        <RNHostView matchContents={{ vertical: true }}>
            <View
                testID="extension-preview-automations"
                style={{ gap: 10, paddingVertical: 6 }}
            >
                <View
                    style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}
                >
                    {list.map((a) => (
                        <FilterChip
                            key={a.key}
                            label={a.name}
                            selected={a.key === current.key}
                            onPress={() => setKey(a.key)}
                        />
                    ))}
                </View>
                {current.description ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {current.description}
                    </Text>
                ) : null}
                <FlowCanvas
                    key={current.key}
                    height={360}
                    automation={{
                        name: current.name,
                        steps: current.steps,
                        layout: {},
                        trigger_type: current.trigger_type,
                        trigger: current.trigger,
                    }}
                />
            </View>
        </RNHostView>
    );
}

/**
 * The template drafts in the chat's bubble with their examples. The
 * preview has the fields the renderer reads (name, language, category,
 * components); it is never a stored template.
 */
function Templates({ list }: { list: TemplatePreview[] }) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const views = useMemo(
        () =>
            list.map((tpl) => {
                const asTemplate = {
                    name: tpl.name,
                    language: tpl.language,
                    category: tpl.category,
                    components: tpl.components,
                } as unknown as Schemas['Template'];
                return {
                    key: tpl.key,
                    name: tpl.name,
                    category: tpl.category,
                    view: definitionView(asTemplate, exampleText(asTemplate)),
                };
            }),
        [list],
    );
    return (
        <RNHostView matchContents={{ vertical: true }}>
            <View
                testID="extension-preview-templates"
                style={{ gap: 14, paddingVertical: 6 }}
            >
                {views.map((v) => (
                    <View key={v.key} style={{ gap: 6 }}>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color: colors.textMuted },
                            ]}
                        >
                            {`${v.name} · ${v.category}`}
                        </Text>
                        <TemplatePreviewBubble
                            view={v.view}
                            ws={ws}
                            headers={headers}
                            label={`${t('market.preview.tabs.templates')}: ${v.name}`}
                        />
                    </View>
                ))}
            </View>
        </RNHostView>
    );
}
