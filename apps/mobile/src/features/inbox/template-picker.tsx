import {
    ChevronLeft,
    ChevronRight,
    FileText,
    Film,
    Image as ImageIcon,
    Images,
    LayoutTemplate,
    MapPin,
    Search,
    Send,
    type LucideIcon,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { LibraryPicker } from '@/features/library/picker';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey, Translate } from '@/i18n/translate';
import {
    ChipBar,
    FieldFrame,
    FilterChip,
    MAX_FONT_SCALE,
    Notice,
    Pill,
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
    contactFields,
    prefill,
    stepValue,
    templateSteps,
    withStepValue,
    type ContactField,
    type FieldContact,
    type TemplateStep,
} from './template-fields';
import {
    BODY_PARAM_MAX,
    fieldErrors,
    HEADER_PARAM_MAX,
    metaComponents,
    templateParams,
    templatePreview,
    type TemplateValues,
} from './template-params';
import { definitionView, TemplateMessage } from './template-view';
import { parseComponents, slotsOf } from './templates';
import { plainWhatsApp } from './wa-format';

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

export const categoryLabel = (t: Translate, c: string | undefined) =>
    t(
        `inbox.picker.category.${CATEGORIES.includes(c?.toUpperCase() as never) ? c!.toUpperCase() : 'other'}` as MessageKey,
    );

/** Templates matching a search (name, language or text), by category. */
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
                x.language.toLowerCase().startsWith(s) ||
                parseComponents(x.components).body.toLowerCase().includes(s)),
    );
}

const HEADER_ICON: Record<string, LucideIcon> = {
    IMAGE: ImageIcon,
    VIDEO: Film,
    DOCUMENT: FileText,
    LOCATION: MapPin,
};

function TemplateRow({
    x,
    onPress,
}: {
    x: Template;
    onPress: (x: Template) => void;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const p = parseComponents(x.components);
    const slots = slotsOf(x);
    const values =
        slots.header.length +
        slots.body.length +
        slots.urlButtons.length +
        (slots.headerMediaKind ? 1 : 0);
    const Icon = HEADER_ICON[p.headerFormat ?? ''] ?? LayoutTemplate;
    const facts = [
        x.language,
        values ? t('inbox.picker.values', { count: values }) : '',
        p.buttons.length
            ? t('inbox.picker.buttons', { count: p.buttons.length })
            : '',
        p.cards.length
            ? t('inbox.picker.cards', { count: p.cards.length })
            : '',
    ].filter(Boolean);
    const body = plainWhatsApp(
        [p.headerFormat === 'TEXT' || !p.headerFormat ? p.header : '', p.body]
            .filter(Boolean)
            .join('\n'),
    );
    return (
        <Pressable
            testID="template-option"
            role="button"
            accessibilityLabel={[
                x.name.replace(/_/g, ' '),
                categoryLabel(t, x.category),
                ...facts,
                body,
            ].join(', ')}
            onPress={() => onPress(x)}
            android_ripple={{ color: colors.border }}
            style={({ pressed }) => ({
                flexDirection: 'row',
                gap: spacing.md,
                marginHorizontal: spacing.lg,
                marginBottom: spacing.sm,
                padding: spacing.md,
                borderRadius: 14,
                overflow: 'hidden',
                backgroundColor: colors.sheetCard,
                opacity: pressed ? 0.75 : 1,
            })}
        >
            <View
                style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.primarySoft,
                }}
            >
                <Icon color={colors.onPrimarySoft} size={20} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                    }}
                >
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            {
                                color: colors.text,
                                fontWeight: '600',
                                flex: 1,
                            },
                        ]}
                    >
                        {x.name}
                    </Text>
                    <Pill label={categoryLabel(t, x.category)} />
                </View>
                <Text
                    numberOfLines={3}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.text }]}
                >
                    {body}
                </Text>
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.caption, { color: colors.textMuted }]}
                >
                    {facts.join(' · ')}
                </Text>
            </View>
        </Pressable>
    );
}

/**
 * The approved templates of the conversation's account: what each says,
 * its category, language and how many values it needs. `search` shows the
 * search field (the panel hides it until it is tall).
 */
export function TemplateChooser({
    accountId,
    onPick,
    search = true,
    bottomSpace = 24,
}: {
    accountId: string | undefined;
    onPick: (t: Template) => void;
    search?: boolean;
    bottomSpace?: number;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const templates = useTemplates(accountId);
    const [q, setQ] = useState('');
    const [category, setCategory] = useState<string | null>(null);
    const list = filterTemplates(
        templates.data ?? [],
        search ? q : '',
        category,
    );
    return (
        <View style={{ flex: 1 }}>
            {search ? (
                <View
                    style={{
                        paddingHorizontal: spacing.lg,
                        paddingBottom: spacing.xs,
                    }}
                >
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
                </View>
            ) : null}
            <View>
                <ChipBar label={t('inbox.filters.label')}>
                    {[null, ...CATEGORIES].map((c) => (
                        <FilterChip
                            key={c ?? 'all'}
                            testID={`template-category-${c ?? 'all'}`}
                            label={
                                c ? categoryLabel(t, c) : t('inbox.picker.all')
                            }
                            selected={category === c}
                            onPress={() => setCategory(c)}
                        />
                    ))}
                </ChipBar>
            </View>
            {templates.isError && !templates.data ? (
                <StateView
                    kind="error"
                    body={errorMessage(t, templates.error)}
                    onRetry={() => void templates.refetch()}
                />
            ) : templates.isPending ? (
                <StateView kind="loading" />
            ) : list.length === 0 ? (
                <StateView
                    kind="empty"
                    icon={LayoutTemplate}
                    title={
                        templates.data?.length
                            ? t('inbox.picker.noMatch')
                            : t('inbox.template.none')
                    }
                />
            ) : (
                <FlatList
                    data={list}
                    keyExtractor={(x) => x.id}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ paddingBottom: bottomSpace }}
                    initialNumToRender={8}
                    renderItem={({ item }) => (
                        <TemplateRow x={item} onPress={onPick} />
                    )}
                />
            )}
        </View>
    );
}

/** A contact field's name ("First name", or the attribute's own). */
function fieldLabel(t: Translate, f: ContactField): string {
    return f.custom ? f.key : t(`inbox.fields.${f.key}` as MessageKey);
}

/**
 * A chosen template, filled in one value at a time: the message as the
 * customer will see it stays on top and changes while typing; under it the
 * value that is due, the words around it, and the customer's own data to
 * pick with a tap. What the data already answers is filled in. Meta's
 * rules are checked before the next value and before sending.
 */
export function TemplateFill({
    template,
    contact,
    ws,
    headers,
    onSend,
}: {
    template: Template;
    contact?: FieldContact | null;
    ws: Workspace;
    headers?: Headers;
    onSend: (choice: TemplateChoice) => void;
}) {
    const { t } = useI18n();
    const { colors, scheme, spacing } = useTheme();
    const palette = chatPalette(scheme, colors);
    const slots = useMemo(() => slotsOf(template), [template]);
    const steps = useMemo(
        () => templateSteps(template, slots),
        [template, slots],
    );
    const fields = useMemo(() => contactFields(contact), [contact]);
    const [typed, setTyped] = useState<TemplateValues | null>(null);
    // The contact may load after the template: its data fills in until the
    // person changes something.
    const values = useMemo(
        () => typed ?? prefill(template, fields),
        [typed, template, fields],
    );
    const errors = fieldErrors(slots, values);
    const form = useFormErrors<string>();
    const firstOpen = steps.findIndex((s) => errors[s.key]);
    const [picked, setAt] = useState<number | null>(null);
    // Starts at the first value that is still missing; with everything
    // filled in, at the last one, where it can be sent.
    const end = Math.max(0, steps.length - 1);
    const at = Math.min(picked ?? (firstOpen < 0 ? end : firstOpen), end);
    const step = steps[at];
    const last = at >= steps.length - 1;
    const [picking, setPicking] = useState(false);
    const unsupported = Boolean(slots.mediaHeader && !slots.headerMediaKind);

    const message = (key: string) =>
        errors[key] && t(`inbox.picker.errors.${errors[key]}` as MessageKey);
    const set = (s: TemplateStep, value: string) =>
        setTyped(withStepValue(s, values, value));
    const go = (index: number) => {
        form.clear();
        setAt(index);
    };
    const next = () => {
        if (!step || !form.check({ [step.key]: message(step.key) })) return;
        go(at + 1);
    };
    const send = () => {
        if (unsupported) return;
        const wrong = steps.findIndex((s) => errors[s.key]);
        if (wrong >= 0) {
            setAt(wrong);
            form.check({ [steps[wrong]!.key]: message(steps[wrong]!.key) });
            return;
        }
        onSend({
            name: template.name,
            language: template.language,
            params: templateParams(template, values),
            components: metaComponents(template, values),
            preview: templatePreview(template, values),
        });
    };

    const label = (s: TemplateStep) =>
        s.kind === 'media'
            ? t('inbox.template.headerFile')
            : s.kind === 'button'
              ? t('inbox.template.button', { index: Number(s.name) + 1 })
              : s.kind === 'header'
                ? t('inbox.template.header', { name: s.name })
                : t('inbox.template.variable', { name: s.name });

    return (
        <View style={{ flex: 1 }}>
            <ScrollView
                style={{ flex: 1 }}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                    paddingHorizontal: spacing.lg,
                    paddingBottom: spacing.md,
                    gap: spacing.md,
                    flexGrow: 1,
                }}
            >
                <View
                    accessibilityLabel={t('inbox.picker.previewTitle')}
                    style={{
                        borderRadius: 14,
                        overflow: 'hidden',
                        padding: 14,
                        paddingLeft: 36,
                        flexGrow: 1,
                        justifyContent: 'center',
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
                {unsupported ? (
                    <Notice
                        tone="warning"
                        title={t('inbox.template.mediaHeader')}
                    />
                ) : (
                    <SheetText kind="note">
                        {t('inbox.picker.categoryNote', {
                            category: categoryLabel(t, template.category),
                        })}
                    </SheetText>
                )}
            </ScrollView>
            <View
                style={{
                    paddingHorizontal: spacing.lg,
                    paddingTop: spacing.md,
                    paddingBottom: spacing.md,
                    gap: spacing.md,
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                    backgroundColor: colors.sheet,
                }}
            >
                {step ? (
                    <>
                        {steps.length > 1 ? (
                            <Steps
                                steps={steps}
                                at={at}
                                done={(s) => !errors[s.key]}
                                label={label}
                                onGo={go}
                            />
                        ) : null}
                        {step.kind === 'media' ? (
                            <FieldFrame
                                label={label(step)}
                                hint={t('inbox.template.pickHeaderHint')}
                                errorTestID="template-header-media-error"
                                {...form.field(step.key)}
                            >
                                <SheetSection>
                                    <SheetRow
                                        testID="template-header-media"
                                        icon={Images}
                                        title={
                                            stepValue(step, values) ||
                                            t('inbox.template.pickHeaderFile')
                                        }
                                        chevron
                                        onPress={() => setPicking(true)}
                                    />
                                </SheetSection>
                            </FieldFrame>
                        ) : (
                            <StepField
                                key={step.key}
                                step={step}
                                label={label(step)}
                                value={stepValue(step, values)}
                                onChange={(v) => set(step, v)}
                                onSubmit={last ? send : next}
                                last={last}
                                focus={picked !== null}
                                field={form.field(step.key)}
                            />
                        )}
                        {step.kind === 'body' || step.kind === 'header' ? (
                            <ContactChips
                                fields={fields}
                                value={stepValue(step, values)}
                                onPick={(v) => {
                                    form.clear(step.key);
                                    set(step, v);
                                }}
                            />
                        ) : null}
                    </>
                ) : null}
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    {at > 0 ? (
                        <SheetButton
                            testID="template-previous"
                            plain
                            icon={ChevronLeft}
                            label={t('common.back')}
                            onPress={() => go(at - 1)}
                        />
                    ) : null}
                    <SheetButton
                        testID={last ? 'template-send' : 'template-next'}
                        icon={last ? Send : ChevronRight}
                        label={
                            last
                                ? t('inbox.template.send')
                                : t('inbox.picker.next')
                        }
                        disabled={unsupported}
                        onPress={last ? send : next}
                        style={{ flex: 1 }}
                    />
                </View>
            </View>
            {slots.headerMediaKind ? (
                <LibraryPicker
                    visible={picking}
                    onClose={() => setPicking(false)}
                    kinds={[slots.headerMediaKind]}
                    title={t('inbox.template.pickHeaderFile')}
                    onPick={(asset) => {
                        const type = slots.headerMediaKind!;
                        if (asset.kind !== type) return;
                        form.clear('header.media');
                        setTyped({
                            ...values,
                            headerMedia: {
                                type,
                                assetId: asset.id,
                                name: asset.name,
                            },
                        });
                    }}
                />
            ) : null}
        </View>
    );
}

/** "Value 2 of 3" and a bar per value; a tap goes to that value. */
function Steps({
    steps,
    at,
    done,
    label,
    onGo,
}: {
    steps: TemplateStep[];
    at: number;
    done: (s: TemplateStep) => boolean;
    label: (s: TemplateStep) => string;
    onGo: (index: number) => void;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text
                testID="template-step"
                accessibilityLiveRegion="polite"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.footnote, { color: colors.textMuted }]}
            >
                {t('inbox.picker.step', { at: at + 1, count: steps.length })}
            </Text>
            <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
                {steps.map((s, i) => (
                    <Pressable
                        key={s.key}
                        testID={`template-step-${i}`}
                        role="button"
                        accessibilityLabel={label(s)}
                        accessibilityState={{ selected: i === at }}
                        hitSlop={{ top: 12, bottom: 12 }}
                        onPress={() => onGo(i)}
                        style={{
                            flex: 1,
                            height: i === at ? 6 : 4,
                            alignSelf: 'center',
                            borderRadius: 3,
                            backgroundColor:
                                i === at
                                    ? colors.primary
                                    : done(s)
                                      ? colors.success
                                      : colors.fieldBorder,
                        }}
                    />
                ))}
            </View>
        </View>
    );
}

function StepField({
    step,
    label,
    value,
    onChange,
    onSubmit,
    last,
    focus,
    field,
}: {
    step: TemplateStep;
    label: string;
    value: string;
    onChange: (v: string) => void;
    onSubmit: () => void;
    last: boolean;
    /** Takes the keyboard over from the value before. */
    focus: boolean;
    field: ReturnType<ReturnType<typeof useFormErrors<string>>['field']>;
}) {
    const url = step.kind === 'button';
    return (
        <TextField
            testID={
                step.kind === 'header'
                    ? `template-header-${step.name}`
                    : url
                      ? `template-button-${step.name}`
                      : `template-var-${step.name}`
            }
            label={label}
            hint={step.context}
            value={value}
            onChangeText={onChange}
            autoFocus={focus}
            autoCapitalize={url ? 'none' : 'sentences'}
            autoCorrect={!url}
            keyboardType={url ? 'url' : 'default'}
            maxLength={
                step.kind === 'header' ? HEADER_PARAM_MAX : BODY_PARAM_MAX
            }
            returnKeyType={last ? 'send' : 'next'}
            submitBehavior="submit"
            onSubmitEditing={onSubmit}
            {...field}
        />
    );
}

/** The customer's own data, one tap away from the value. */
function ContactChips({
    fields,
    value,
    onPick,
}: {
    fields: ContactField[];
    value: string;
    onPick: (value: string) => void;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    if (!fields.length) return null;
    return (
        <View style={{ gap: 6 }}>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.footnote, { color: colors.textMuted }]}
            >
                {t('inbox.picker.fromContact')}
            </Text>
            <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -spacing.lg }}
                contentContainerStyle={{
                    paddingHorizontal: spacing.lg,
                    gap: 8,
                }}
            >
                {fields.map((f) => {
                    const on = value.trim() === f.value;
                    return (
                        <Pressable
                            key={f.key}
                            testID={`template-field-${f.key}`}
                            role="button"
                            accessibilityLabel={`${fieldLabel(t, f)}: ${f.value}`}
                            accessibilityState={{ selected: on }}
                            onPress={() => onPick(f.value)}
                            style={({ pressed }) => ({
                                maxWidth: 200,
                                minHeight: 44,
                                paddingHorizontal: 12,
                                paddingVertical: 5,
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: on
                                    ? colors.primary
                                    : colors.fieldBorder,
                                backgroundColor: on
                                    ? colors.primarySoft
                                    : colors.sheetCard,
                                opacity: pressed ? 0.7 : 1,
                            })}
                        >
                            <Text
                                numberOfLines={1}
                                maxFontSizeMultiplier={1.4}
                                style={[
                                    systemType.caption2,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {fieldLabel(t, f)}
                            </Text>
                            <Text
                                numberOfLines={1}
                                maxFontSizeMultiplier={1.4}
                                style={[
                                    systemType.subhead,
                                    { color: colors.text },
                                ]}
                            >
                                {f.value}
                            </Text>
                        </Pressable>
                    );
                })}
            </ScrollView>
        </View>
    );
}
