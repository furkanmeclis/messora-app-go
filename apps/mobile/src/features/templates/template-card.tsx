import {
    Check,
    Copy,
    ExternalLink,
    FileText,
    Film,
    GalleryHorizontal,
    Image as ImageIcon,
    MapPin,
    Phone,
    Reply,
    Timer,
    Workflow,
    type LucideIcon,
} from 'lucide-react-native';
import { memo, useMemo } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { fillVariables, parseComponents } from '@/features/inbox/templates';
import { Marked } from '@/features/inbox/highlight';
import { WaText } from '@/features/inbox/wa-text';
import { TagDot } from '@/features/contacts/tag-picker';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { MAX_FONT_SCALE, Pill, systemType } from '@/ui/kit';

import { exampleText } from './browse';
import { rejectionOf, statusTone } from './draft';
import {
    categoryIcon,
    categoryLabel,
    rejectionText,
    statusLabel,
} from './labels';
import { languageName } from './languages';
import { CARD_BUTTONS, excerpt, matchTemplate } from './search';

type Template = Schemas['Template'];

const BUTTON_ICON: Record<string, LucideIcon> = {
    URL: ExternalLink,
    PHONE_NUMBER: Phone,
    COPY_CODE: Copy,
    OTP: Copy,
    FLOW: Workflow,
};

const MEDIA: Record<string, { icon: LucideIcon; label: MessageKey }> = {
    IMAGE: { icon: ImageIcon, label: 'inbox.media.image' },
    VIDEO: { icon: Film, label: 'inbox.media.video' },
    DOCUMENT: { icon: FileText, label: 'inbox.media.document' },
    LOCATION: { icon: MapPin, label: 'inbox.kind.location' },
};

/** A small muted line with an icon (a file header, a carousel, buttons). */
function Part({
    icon: Icon,
    label,
    words,
}: {
    icon: LucideIcon;
    label: string;
    words?: readonly string[];
}) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 8,
                backgroundColor: colors.surfaceSunken,
                flexShrink: 1,
            }}
        >
            <Icon color={colors.textMuted} size={13} />
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
                style={[
                    systemType.caption,
                    { color: colors.textMuted, flexShrink: 1 },
                ]}
            >
                <Marked text={label} words={words} />
            </Text>
        </View>
    );
}

/**
 * A template as a card, wherever templates are listed or chosen: what it is
 * for (category icon), its name, language and status, and what it says: the
 * header, the first lines of the body with Meta's example values, and its
 * buttons. Plain React Native, so it works in lists and in sheets.
 *
 * `selected` draws a check and an outline; without `onPress` it is a view.
 */
export const TemplateCard = memo(function TemplateCard({
    template,
    onPress,
    selected,
    bodyLines = 3,
    showAccount,
    hideApproved,
    words,
    note,
    testID,
}: {
    template: Template;
    onPress?: (t: Template) => void;
    selected?: boolean;
    bodyLines?: number;
    /** Names the WhatsApp account (workspaces with more than one). */
    showAccount?: boolean;
    /** Only a status other than "Approved" is worth a pill. */
    hideApproved?: boolean;
    /** The words searched for: marked, and named where they are not shown. */
    words?: readonly string[];
    /** One more fact, in a line of its own (when it was last used). */
    note?: string;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const t = useT();
    const { parsed, header, body, hidden } = useMemo(() => {
        const p = parseComponents(template.components);
        const ex = exampleText(template);
        return {
            parsed: p,
            header: p.header ? fillVariables(p.header, ex.header) : undefined,
            body: fillVariables(p.body, ex.body),
            hidden: matchTemplate(template, words ?? [])?.hidden ?? [],
        };
    }, [template, words]);
    const Category = categoryIcon(template.category);
    const media = parsed.headerFormat ? MEDIA[parsed.headerFormat] : undefined;
    const approved = template.status.toUpperCase() === 'APPROVED';
    const reason =
        template.status.toUpperCase() === 'REJECTED'
            ? rejectionOf(template)
            : undefined;
    const category = categoryLabel(t, template.category);
    const language = languageName(template.language);
    const account = showAccount ? template.account_name : undefined;
    const meta = [category, language, account].filter(Boolean).join(' · ');
    const tags = template.tags ?? [];
    const buttons = parsed.buttons.map(
        (b) =>
            b.text ||
            (b.type === 'COPY_CODE' || b.type === 'OTP'
                ? t('inbox.template.copyCode')
                : b.type),
    );
    const foundIn = hidden.length
        ? t('templates.foundIn.title', {
              parts: hidden.map((x) => t(`templates.foundIn.${x}`)).join(', '),
          })
        : undefined;
    const card = (pressed: boolean) => (
        <View
            style={{
                gap: spacing.sm,
                padding: spacing.md,
                borderRadius: Platform.OS === 'ios' ? 14 : 16,
                borderWidth: selected ? 2 : 1,
                margin: selected ? 0 : 1,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: pressed
                    ? colors.surfaceSunken
                    : colors.sheetCard,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                }}
            >
                <View
                    style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.primarySoft,
                    }}
                >
                    <Category color={colors.onPrimarySoft} size={17} />
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.text, fontWeight: '600' },
                        ]}
                    >
                        <Marked text={template.name} words={words} />
                    </Text>
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {category} · <Marked text={language} words={words} />
                        {account ? ` · ${account}` : ''}
                    </Text>
                </View>
                {approved && hideApproved ? null : (
                    <Pill
                        tone={statusTone(template.status)}
                        label={statusLabel(t, template.status)}
                    />
                )}
                {selected ? (
                    <View
                        style={{
                            width: 24,
                            height: 24,
                            borderRadius: 12,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: colors.primary,
                        }}
                    >
                        <Check
                            color={colors.onPrimary}
                            size={15}
                            strokeWidth={3}
                        />
                    </View>
                ) : null}
            </View>
            {media || parsed.lto || parsed.cards.length ? (
                <View
                    style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}
                >
                    {media ? (
                        <Part icon={media.icon} label={t(media.label)} />
                    ) : null}
                    {parsed.lto ? (
                        <Part
                            icon={Timer}
                            label={parsed.lto.text || t('templates.card.offer')}
                            words={words}
                        />
                    ) : null}
                    {parsed.cards.length ? (
                        <Part
                            icon={GalleryHorizontal}
                            label={t('templates.card.carousel', {
                                count: parsed.cards.length,
                            })}
                        />
                    ) : null}
                </View>
            ) : null}
            {header && !media ? (
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '700' },
                    ]}
                >
                    <Marked text={header} words={words} />
                </Text>
            ) : null}
            {body ? (
                <WaText
                    system
                    selectable={false}
                    text={words?.length ? excerpt(body, words) : body}
                    words={words}
                    numberOfLines={bodyLines}
                    style={systemType.subhead}
                />
            ) : null}
            {buttons.length ? (
                <View
                    style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}
                >
                    {buttons.slice(0, CARD_BUTTONS).map((label, i) => (
                        <Part
                            key={i}
                            icon={BUTTON_ICON[parsed.buttons[i]!.type] ?? Reply}
                            label={label}
                            words={words}
                        />
                    ))}
                    {buttons.length > CARD_BUTTONS ? (
                        <Text
                            maxFontSizeMultiplier={1.4}
                            style={[
                                systemType.caption,
                                {
                                    color: colors.textMuted,
                                    alignSelf: 'center',
                                },
                            ]}
                        >
                            +{buttons.length - CARD_BUTTONS}
                        </Text>
                    ) : null}
                </View>
            ) : null}
            {tags.length ? (
                <View
                    testID="template-card-tags"
                    style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}
                >
                    {tags.map((x) => (
                        <View
                            key={x.id}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 5,
                                maxWidth: '100%',
                            }}
                        >
                            <TagDot color={x.color} />
                            <Text
                                numberOfLines={1}
                                maxFontSizeMultiplier={1.4}
                                style={[
                                    systemType.caption,
                                    { color: colors.textMuted, flexShrink: 1 },
                                ]}
                            >
                                <Marked text={x.name} words={words} />
                            </Text>
                        </View>
                    ))}
                </View>
            ) : null}
            {note ? (
                <Text
                    testID="template-card-note"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {note}
                </Text>
            ) : null}
            {hidden.length ? (
                <Text
                    testID="template-found-in"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {foundIn}
                </Text>
            ) : null}
            {reason ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.footnote,
                        { color: colors.danger, fontWeight: '500' },
                    ]}
                >
                    {rejectionText(t, reason)}
                </Text>
            ) : null}
        </View>
    );
    if (!onPress) return <View testID={testID}>{card(false)}</View>;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={[
                template.name,
                meta,
                statusLabel(t, template.status),
                header,
                body,
                ...buttons,
                ...tags.map((x) => x.name),
                note,
                foundIn,
            ]
                .filter(Boolean)
                .join(', ')}
            accessibilityState={{ selected }}
            onPress={() => onPress(template)}
        >
            {({ pressed }) => card(pressed)}
        </Pressable>
    );
});
