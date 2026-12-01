import { ChevronLeft, ChevronRight, Images, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Platform,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
} from 'react-native';

import { unwrap, type Schemas } from '@/api/client';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { LibraryPicker } from '@/features/library/picker';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { NativeSheet, StateView, systemType } from '@/ui/kit';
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

function PillButton({
    label,
    onPress,
    disabled,
    loading,
    tone = 'filled',
    icon,
    testID,
    hint,
}: {
    label: string;
    onPress: () => void;
    disabled?: boolean;
    loading?: boolean;
    tone?: 'filled' | 'tinted';
    icon?: React.ReactNode;
    testID?: string;
    hint?: string;
}) {
    const { colors } = useTheme();
    const off = disabled || loading;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityHint={hint}
            accessibilityState={{ disabled: off, busy: loading }}
            disabled={off}
            onPress={onPress}
            style={({ pressed }) => ({
                minHeight: 50,
                borderRadius: Platform.OS === 'ios' ? 14 : 25,
                paddingHorizontal: 18,
                flexDirection: 'row',
                gap: 8,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: off ? 0.45 : pressed ? 0.8 : 1,
                backgroundColor:
                    tone === 'filled' ? colors.primary : colors.primarySoft,
            })}
        >
            {loading ? (
                <ActivityIndicator
                    color={
                        tone === 'filled' ? colors.onPrimary : colors.primary
                    }
                />
            ) : (
                icon
            )}
            <Text
                numberOfLines={1}
                style={[
                    systemType.headline,
                    {
                        color:
                            tone === 'filled'
                                ? colors.onPrimary
                                : colors.onPrimarySoft,
                    },
                ]}
            >
                {label}
            </Text>
        </Pressable>
    );
}

/** A labelled text field with Meta's validation message. */
function Field({
    label,
    value,
    onChange,
    error,
    testID,
    url,
}: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    error?: string;
    testID?: string;
    url?: boolean;
}) {
    const { colors } = useTheme();
    return (
        <View style={{ gap: 4 }}>
            <Text style={[systemType.footnote, { color: colors.textMuted }]}>
                {label}
            </Text>
            <TextInput
                testID={testID}
                value={value}
                onChangeText={onChange}
                accessibilityLabel={label}
                accessibilityHint={error}
                autoCapitalize={url ? 'none' : 'sentences'}
                autoCorrect={!url}
                keyboardType={url ? 'url' : 'default'}
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.primary}
                style={[
                    systemType.body,
                    {
                        color: colors.text,
                        backgroundColor: colors.surfaceSunken,
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        paddingVertical: Platform.OS === 'ios' ? 11 : 8,
                        borderWidth: error ? 1 : 0,
                        borderColor: colors.danger,
                    },
                ]}
            />
            {error ? (
                <Text
                    accessibilityLiveRegion="polite"
                    style={[systemType.caption, { color: colors.danger }]}
                >
                    {error}
                </Text>
            ) : null}
        </View>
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
    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [tried, setTried] = useState(false);
    const [picking, setPicking] = useState(false);
    const [sending, setSending] = useState(false);
    const { api } = useApi();
    const chosenId = pickedId ?? initialTemplateId ?? null;
    const template = templates.data?.find((x) => x.id === chosenId) ?? null;
    const slots = useMemo(
        () => (template ? slotsOf(template) : null),
        [template],
    );
    const list = filterTemplates(templates.data ?? [], q, category);
    const reset = () => {
        setValues(emptyValues());
        setTouched({});
        setTried(false);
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
    const showError = (key: string) =>
        (tried || touched[key]) && errors[key]
            ? t(`inbox.picker.errors.${errors[key]}` as MessageKey)
            : undefined;
    const setField = (group: 'header' | 'body', name: string, text: string) => {
        setTouched((x) => ({ ...x, [`${group}.${name}`]: true }));
        setValues((v) => ({ ...v, [group]: { ...v[group], [name]: text } }));
    };
    const categoryLabel = (c: string | undefined) =>
        t(
            `inbox.picker.category.${CATEGORIES.includes(c?.toUpperCase() as never) ? c!.toUpperCase() : 'other'}` as MessageKey,
        );

    const send = async () => {
        if (!template) return;
        setTried(true);
        if (Object.keys(errors).length || unsupportedHeader) return;
        let v = values;
        if (v.headerMedia && !v.headerMedia.link) {
            // POST /messages takes Meta's raw components: a short-lived
            // link to the library file. Replies use params.
            setSending(true);
            const link = await headerLink(api, v.headerMedia.assetId);
            setSending(false);
            if (link) v = { ...v, headerMedia: { ...v.headerMedia, link } };
        }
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
            <View style={{ paddingHorizontal: 16, gap: 10, paddingBottom: 8 }}>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        paddingHorizontal: 10,
                        borderRadius: 10,
                        backgroundColor: colors.surfaceSunken,
                        minHeight: 38,
                    }}
                >
                    <Search color={colors.textMuted} size={16} />
                    <TextInput
                        testID="template-search"
                        value={q}
                        onChangeText={setQ}
                        placeholder={t('inbox.picker.search')}
                        placeholderTextColor={colors.textMuted}
                        accessibilityLabel={t('inbox.picker.search')}
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="search"
                        style={[
                            systemType.body,
                            { flex: 1, color: colors.text, paddingVertical: 6 },
                        ]}
                    />
                </View>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                >
                    {[null, ...CATEGORIES].map((c) => {
                        const on = category === c;
                        return (
                            <Pressable
                                key={c ?? 'all'}
                                role="button"
                                accessibilityState={{ selected: on }}
                                onPress={() => setCategory(c)}
                                style={{
                                    paddingHorizontal: 12,
                                    height: 30,
                                    borderRadius: 15,
                                    justifyContent: 'center',
                                    backgroundColor: on
                                        ? colors.primarySoft
                                        : colors.surfaceSunken,
                                }}
                            >
                                <Text
                                    style={[
                                        systemType.footnote,
                                        {
                                            color: on
                                                ? colors.onPrimarySoft
                                                : colors.textMuted,
                                            fontWeight: on ? '600' : '500',
                                        },
                                    ]}
                                >
                                    {c
                                        ? categoryLabel(c)
                                        : t('inbox.picker.all')}
                                </Text>
                            </Pressable>
                        );
                    })}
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
                                        : 'transparent',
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
            <ScrollView
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
                contentContainerStyle={{ paddingBottom: 32, gap: 14 }}
            >
                <Pressable
                    role="button"
                    accessibilityLabel={t('inbox.picker.change')}
                    onPress={() => setPickedId(null)}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 12,
                    }}
                >
                    <ChevronLeft color={colors.primary} size={20} />
                    <Text
                        style={[systemType.subhead, { color: colors.primary }]}
                    >
                        {t('inbox.picker.change')}
                    </Text>
                </Pressable>
                <View style={{ paddingHorizontal: 16, gap: 4 }}>
                    <Text
                        style={[systemType.title, { color: colors.text }]}
                        numberOfLines={2}
                    >
                        {template.name}
                    </Text>
                    <Text
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {categoryLabel(template.category)} · {template.language}
                    </Text>
                </View>
                <View
                    accessibilityLabel={t('inbox.picker.previewTitle')}
                    style={{
                        marginHorizontal: 16,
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
                <Text
                    style={[
                        systemType.footnote,
                        { color: colors.textMuted, paddingHorizontal: 16 },
                    ]}
                >
                    {t('inbox.picker.categoryNote', {
                        category: categoryLabel(template.category),
                    })}
                </Text>
                <View style={{ paddingHorizontal: 16, gap: 12 }}>
                    {unsupportedHeader ? (
                        <Text
                            style={[
                                systemType.subhead,
                                { color: colors.warning },
                            ]}
                        >
                            {t('inbox.template.mediaHeader')}
                        </Text>
                    ) : null}
                    {slots.headerMediaKind ? (
                        <View style={{ gap: 4 }}>
                            <Text
                                style={[
                                    systemType.footnote,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {t('inbox.template.headerFile')}
                            </Text>
                            <PillButton
                                testID="template-header-media"
                                tone="tinted"
                                icon={
                                    <Images color={colors.primary} size={18} />
                                }
                                label={
                                    values.headerMedia?.name ??
                                    t('inbox.template.pickHeaderFile')
                                }
                                hint={t('inbox.template.pickHeaderHint')}
                                onPress={() => setPicking(true)}
                            />
                            {tried && errors['header.media'] ? (
                                <Text
                                    style={[
                                        systemType.caption,
                                        { color: colors.danger },
                                    ]}
                                >
                                    {t('inbox.picker.errors.required')}
                                </Text>
                            ) : null}
                        </View>
                    ) : null}
                    {slots.header.length ||
                    slots.body.length ||
                    slots.urlButtons.length ? (
                        <Text
                            style={[
                                systemType.headline,
                                { color: colors.text },
                            ]}
                        >
                            {t('inbox.picker.fill')}
                        </Text>
                    ) : null}
                    {slots.header.map((k) => (
                        <Field
                            key={`h${k}`}
                            testID={`template-header-${k}`}
                            label={t('inbox.template.header', { name: k })}
                            value={values.header[k] ?? ''}
                            onChange={(x) => setField('header', k, x)}
                            error={showError(`header.${k}`)}
                        />
                    ))}
                    {slots.body.map((k) => (
                        <Field
                            key={`b${k}`}
                            testID={`template-var-${k}`}
                            label={t('inbox.template.variable', { name: k })}
                            value={values.body[k] ?? ''}
                            onChange={(x) => setField('body', k, x)}
                            error={showError(`body.${k}`)}
                        />
                    ))}
                    {slots.urlButtons.map((i) => (
                        <Field
                            key={`u${i}`}
                            testID={`template-button-${i}`}
                            url
                            label={t('inbox.template.button', { index: i + 1 })}
                            value={values.buttons[i] ?? ''}
                            onChange={(x) => {
                                setTouched((v) => ({
                                    ...v,
                                    [`button.${i}`]: true,
                                }));
                                setValues((v) => ({
                                    ...v,
                                    buttons: { ...v.buttons, [i]: x },
                                }));
                            }}
                            error={showError(`button.${i}`)}
                        />
                    ))}
                    <PillButton
                        testID="template-send"
                        label={t('inbox.template.send')}
                        loading={sending}
                        disabled={
                            unsupportedHeader || Object.keys(errors).length > 0
                        }
                        onPress={() => void send()}
                    />
                </View>
            </ScrollView>
        ) : null;

    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            size="full"
            title={t('inbox.picker.title')}
            testID="template-sheet"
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

/** A one-hour public link to a library file, or undefined on failure. */
async function headerLink(
    api: ReturnType<typeof useApi>['api'],
    assetId: string,
): Promise<string | undefined> {
    try {
        const res = await unwrap(
            api.POST('/library/assets/{assetId}/link', {
                params: { path: { assetId } },
                body: { expires_in_seconds: 3600 },
            }),
        );
        return res.data.url;
    } catch {
        return undefined;
    }
}
