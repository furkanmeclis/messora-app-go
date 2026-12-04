import { ChevronRight, Images, Search, Send } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { LibraryPicker } from '@/features/library/picker';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    FieldFrame,
    FilterChip,
    NativeSheet,
    Notice,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    StateView,
    systemType,
    TextField,
    useFormErrors,
} from '@/ui/kit';
import type { Workspace } from '@/workspace/workspaces';

import { useTemplates } from './api';
import { chatPalette } from './chat/palette';
import { Wallpaper } from './chat/wallpaper';
import { libraryAssetUrl, type Headers } from './media';
import {
    emptyValues,
    fieldErrors,
    metaComponents,
    templateParams,
    templatePreview,
    type TemplateValues,
} from './template-params';
import { definitionView, TemplateMessage } from './template-view';
import { parseComponents, slotsOf } from './templates';

type Template = Schemas['Template'];

export type TemplateChoice = {
    name: string;
    language: string;
    params?: Schemas['CampaignParams'];
    /** The same values as Meta components (POST /messages). */
    components: Record<string, unknown>[];
    preview: string;
};

const CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION'] as const;

/** Templates matching a search (name or language), by category. */
export function filterTemplates(
    list: readonly Template[],
    q: string,
    category: string | null,
): Template[] {
    const s = q.trim().toLowerCase();
    return list.filter(
        (x) =>
            (!category || x.category?.toUpperCase() === category) &&
            (!s ||
                x.name.toLowerCase().includes(s) ||
                x.name.replace(/_/g, ' ').toLowerCase().includes(s) ||
                x.language.toLowerCase().startsWith(s)),
    );
}

/**
 * The template sender, WhatsApp Business style: a native sheet with the
 * approved templates of the conversation's account (search and category),
 * then the chosen one as the customer will see it, filled live while the
 * values are typed, with Meta's rules checked before Send.
 */
export function TemplateSheet({
    visible,
    onClose,
    accountId,
    ws,
    headers,
    onSend,
    initialTemplateId,
}: {
    visible: boolean;
    onClose: () => void;
    accountId: string | undefined;
    ws: Workspace;
    headers?: Headers;
    onSend: (choice: TemplateChoice) => void;
    initialTemplateId?: string;
}) {
    const { t } = useI18n();
    const { colors, scheme } = useTheme();
    const palette = chatPalette(scheme, colors);
    const templates = useTemplates(visible ? accountId : undefined);
    const [pickedId, setPickedId] = useState<string | null>(null);
    const [q, setQ] = useState('');
    const [category, setCategory] = useState<string | null>(null);
    const [values, setValues] = useState<TemplateValues>(emptyValues);
    const form = useFormErrors<string>();
    const [picking, setPicking] = useState(false);
    const chosenId = pickedId ?? initialTemplateId ?? null;
    const template = templates.data?.find((x) => x.id === chosenId) ?? null;
    const slots = useMemo(
        () => (template ? slotsOf(template) : null),
        [template],
    );
    const list = filterTemplates(templates.data ?? [], q, category);
    const reset = () => {
        setValues(emptyValues());
        form.clear();
    };
    const close = () => {
        setPickedId(null);
        reset();
        setQ('');
        setCategory(null);
        onClose();
    };
    const errors = slots ? fieldErrors(slots, values) : {};
    const unsupportedHeader = Boolean(
        slots?.mediaHeader && !slots.headerMediaKind,
    );
    const setField = (group: 'header' | 'body', name: string, text: string) => {
        setValues((v) => ({ ...v, [group]: { ...v[group], [name]: text } }));
    };
    const categoryLabel = (c: string | undefined) =>
        t(
            `inbox.picker.category.${CATEGORIES.includes(c?.toUpperCase() as never) ? c!.toUpperCase() : 'other'}` as MessageKey,
        );

    const send = () => {
        if (!template) return;
        const ok = form.check(
            Object.fromEntries(
                Object.entries(errors).map(([key, code]) => [
                    key,
                    t(`inbox.picker.errors.${code}` as MessageKey),
                ]),
            ),
        );
        if (!ok || unsupportedHeader) return;
        const v = values;
        onSend({
            name: template.name,
            language: template.language,
            params: templateParams(template, v),
            components: metaComponents(template, v),
            preview: templatePreview(template, v),
        });
        close();
    };

    const chooser = (
        <View style={{ flex: 1 }}>
            <View style={{ paddingHorizontal: 16, gap: 12, paddingBottom: 12 }}>
                <TextField
                    testID="template-search"
                    label={t('common.search')}
                    icon={Search}
                    value={q}
                    onChangeText={setQ}
                    placeholder={t('inbox.picker.search')}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                />
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginHorizontal: -16 }}
                    contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
                >
                    {[null, ...CATEGORIES].map((c) => (
                        <FilterChip
                            key={c ?? 'all'}
                            label={c ? categoryLabel(c) : t('inbox.picker.all')}
                            selected={category === c}
                            onPress={() => setCategory(c)}
                        />
                    ))}
                </ScrollView>
            </View>
            {templates.isPending ? (
                <StateView kind="loading" />
            ) : list.length === 0 ? (
                <StateView kind="empty" title={t('inbox.template.none')} />
            ) : (
                <FlatList
                    data={list}
                    keyExtractor={(x) => x.id}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ paddingBottom: 24 }}
                    renderItem={({ item: x }) => {
                        const body = parseComponents(x.components).body;
                        return (
                            <Pressable
                                testID="template-option"
                                role="button"
                                accessibilityLabel={`${x.name}, ${x.language}, ${categoryLabel(x.category)}`}
                                onPress={() => {
                                    setPickedId(x.id);
                                    reset();
                                }}
                                style={({ pressed }) => ({
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 10,
                                    paddingHorizontal: 16,
                                    paddingVertical: 10,
                                    backgroundColor: pressed
                                        ? colors.surfaceSunken
                                        : colors.sheetCard,
                                    borderBottomWidth: 0.5,
                                    borderBottomColor: colors.border,
                                })}
                            >
                                <View style={{ flex: 1, gap: 2 }}>
                                    <Text
                                        numberOfLines={1}
                                        style={[
                                            systemType.bodyStrong,
                                            { color: colors.text },
                                        ]}
                                    >
                                        {x.name}
                                    </Text>
                                    <Text
                                        numberOfLines={2}
                                        style={[
                                            systemType.footnote,
                                            { color: colors.textMuted },
                                        ]}
                                    >
                                        {body}
                                    </Text>
                                    <Text
                                        style={[
                                            systemType.caption,
                                            { color: colors.primary },
                                        ]}
                                    >
                                        {categoryLabel(x.category)} ·{' '}
                                        {x.language}
                                    </Text>
                                </View>
                                <ChevronRight
                                    color={colors.textMuted}
                                    size={18}
                                />
                            </Pressable>
                        );
                    }}
                />
            )}
        </View>
    );

    const composer =
        template && slots ? (
            <>
                <View
                    accessibilityLabel={t('inbox.picker.previewTitle')}
                    style={{
                        borderRadius: 14,
                        overflow: 'hidden',
                        padding: 14,
                        paddingLeft: 40,
                    }}
                >
                    <Wallpaper
                        color={palette.wallpaper}
                        ink={palette.pattern}
                    />
                    <View
                        testID="template-preview"
                        style={{
                            alignSelf: 'flex-end',
                            maxWidth: 300,
                            width: '100%',
                            backgroundColor: palette.outBubble,
                            borderRadius: 12,
                            borderTopRightRadius: 0,
                            padding: 8,
                        }}
                    >
                        <TemplateMessage
                            v={{
                                ...definitionView(template, values),
                                ...(values.headerMedia
                                    ? {
                                          mediaSrc: libraryAssetUrl(
                                              ws,
                                              values.headerMedia.assetId,
                                          ),
                                          mediaName: values.headerMedia.name,
                                      }
                                    : {}),
                            }}
                            ws={ws}
                            headers={headers}
                            compact
                        />
                    </View>
                </View>
                <SheetText kind="note">
                    {t('inbox.picker.categoryNote', {
                        category: categoryLabel(template.category),
                    })}
                </SheetText>
                {unsupportedHeader ? (
                    <Notice
                        tone="warning"
                        title={t('inbox.template.mediaHeader')}
                    />
                ) : null}
                {slots.headerMediaKind ? (
                    <FieldFrame
                        label={t('inbox.template.headerFile')}
                        hint={t('inbox.template.pickHeaderHint')}
                        errorTestID="template-header-media-error"
                        {...form.field('header.media')}
                    >
                        <SheetSection>
                            <SheetRow
                                testID="template-header-media"
                                icon={Images}
                                title={
                                    values.headerMedia?.name ??
                                    t('inbox.template.pickHeaderFile')
                                }
                                chevron
                                onPress={() => setPicking(true)}
                            />
                        </SheetSection>
                    </FieldFrame>
                ) : null}
                {slots.header.length ||
                slots.body.length ||
                slots.urlButtons.length ? (
                    <SheetText kind="heading">
                        {t('inbox.picker.fill')}
                    </SheetText>
                ) : null}
                {slots.header.map((k) => (
                    <TextField
                        key={`h${k}`}
                        testID={`template-header-${k}`}
                        label={t('inbox.template.header', { name: k })}
                        value={values.header[k] ?? ''}
                        onChangeText={(x) => setField('header', k, x)}
                        {...form.field(`header.${k}`)}
                    />
                ))}
                {slots.body.map((k) => (
                    <TextField
                        key={`b${k}`}
                        testID={`template-var-${k}`}
                        label={t('inbox.template.variable', { name: k })}
                        value={values.body[k] ?? ''}
                        onChangeText={(x) => setField('body', k, x)}
                        {...form.field(`body.${k}`)}
                    />
                ))}
                {slots.urlButtons.map((i) => (
                    <TextField
                        key={`u${i}`}
                        testID={`template-button-${i}`}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        label={t('inbox.template.button', { index: i + 1 })}
                        value={values.buttons[i] ?? ''}
                        onChangeText={(x) =>
                            setValues((v) => ({
                                ...v,
                                buttons: { ...v.buttons, [i]: x },
                            }))
                        }
                        {...form.field(`button.${i}`)}
                    />
                ))}
            </>
        ) : null;

    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            size="full"
            onBack={template ? () => setPickedId('') : undefined}
            title={template ? template.name : t('inbox.picker.title')}
            subtitle={
                template
                    ? `${categoryLabel(template.category)} · ${template.language}`
                    : undefined
            }
            testID="template-sheet"
            scroll={Boolean(template)}
            padded={Boolean(template)}
            footer={
                template ? (
                    <SheetButton
                        testID="template-send"
                        icon={Send}
                        label={t('inbox.template.send')}
                        disabled={unsupportedHeader}
                        onPress={send}
                    />
                ) : undefined
            }
        >
            {template ? composer : chooser}
            {slots?.headerMediaKind ? (
                <LibraryPicker
                    visible={picking}
                    onClose={() => setPicking(false)}
                    kinds={[slots.headerMediaKind]}
                    title={t('inbox.template.pickHeaderFile')}
                    onPick={(asset) => {
                        const type = slots.headerMediaKind!;
                        if (asset.kind !== type) return;
                        form.clear('header.media');
                        setValues((v) => ({
                            ...v,
                            headerMedia: {
                                type,
                                assetId: asset.id,
                                name: asset.name,
                            },
                        }));
                    }}
                />
            ) : null}
        </NativeSheet>
    );
}
