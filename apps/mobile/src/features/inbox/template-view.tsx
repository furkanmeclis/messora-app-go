import * as Clipboard from 'expo-clipboard';
import {
    Copy,
    ExternalLink,
    FileQuestion,
    FileText,
    LayoutTemplate,
    MapPin,
    Phone,
    Reply,
    Timer,
} from 'lucide-react-native';
import { Linking, ScrollView, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { useToast } from '@/ui/kit';
import { PressableScale } from '@/ui/pressable';
import { Text } from '@/ui/text';
import type { Workspace } from '@/workspace/workspaces';

import {
    DocumentMedia,
    ImageMedia,
    VideoMedia,
    conversationMediaUrl,
    libraryAssetUrl,
    type Headers,
    type SaveFile,
} from './media';
import { templateView, type TemplateView } from './template-snapshot';
import {
    fillVariables,
    parseComponents,
    type ParsedCard,
    type TemplateButton,
} from './templates';
import { WaText } from './wa-text';
import { safeHref } from './wa-format';

/** The view of a sent template (InboxMessage.template). */
export function snapshotView(
    ws: Workspace,
    conversationId: string,
    snapshot: Schemas['TemplateSnapshot'],
): TemplateView {
    return templateView(
        snapshot,
        (id) => conversationMediaUrl(ws, conversationId, id),
        (id) => libraryAssetUrl(ws, id, conversationId),
    );
}

/** The view of a template definition with the values typed so far. */
export function definitionView(
    t: Schemas['Template'],
    values: { header?: Record<string, string>; body?: Record<string, string> },
): TemplateView {
    const parsed = parseComponents(t.components);
    return {
        name: t.name,
        language: t.language,
        category: t.category,
        missing: false,
        reconstructed: false,
        missingParams: false,
        parsed,
        header: values.header ?? {},
        body: values.body ?? {},
        cards: parsed.cards.map(() => ({})),
        cardMedia: parsed.cards.map(() => undefined),
    };
}

function ButtonRow({ b, coupon }: { b: TemplateButton; coupon?: string }) {
    const { colors, spacing } = useTheme();
    const { t } = useI18n();
    const toast = useToast();
    const type = b.type.toUpperCase();
    const code = b.code ?? (type === 'COPY_CODE' ? coupon : undefined);
    const Icon =
        type === 'URL'
            ? ExternalLink
            : type === 'PHONE_NUMBER'
              ? Phone
              : type === 'COPY_CODE' || type === 'OTP'
                ? Copy
                : Reply;
    const onPress = () => {
        if (type === 'URL') {
            const href = safeHref(b.url);
            if (href) void Linking.openURL(href);
        } else if (type === 'PHONE_NUMBER' && b.phone_number) {
            void Linking.openURL(`tel:${b.phone_number}`);
        } else if (code) {
            void Clipboard.setStringAsync(code).then(() =>
                toast.show(t('common.copied'), 'success'),
            );
        }
    };
    const label =
        b.text ||
        (type === 'COPY_CODE' || type === 'OTP'
            ? t('inbox.template.copyCode')
            : '');
    return (
        <PressableScale
            role="button"
            accessibilityLabel={label}
            onPress={onPress}
            pressedScale={0.99}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.xs + 2,
                minHeight: 40,
                borderTopWidth: 1,
                borderTopColor: colors.border,
            }}
        >
            <Icon color={colors.primary} size={15} />
            <Text variant="label" style={{ color: colors.primary }}>
                {label}
            </Text>
        </PressableScale>
    );
}

function Header({
    v,
    format,
    src,
    ws,
    headers,
    onSave,
}: {
    v: TemplateView;
    format?: string;
    src?: string;
    ws: Workspace;
    headers?: Headers;
    onSave?: SaveFile;
}) {
    const { colors, radius, spacing } = useTheme();
    const { t, intl } = useI18n();
    switch (format) {
        case 'IMAGE':
            return src ? (
                <ImageMedia
                    uri={src}
                    ws={ws}
                    headers={headers}
                    label={t('inbox.media.image')}
                    width={256}
                    onSave={onSave}
                />
            ) : (
                <Placeholder icon="image" label={t('inbox.media.image')} />
            );
        case 'VIDEO':
            return src ? (
                <VideoMedia
                    uri={src}
                    ws={ws}
                    headers={headers}
                    label={v.mediaName ?? t('inbox.media.video')}
                    onSave={onSave}
                />
            ) : (
                <Placeholder icon="video" label={t('inbox.media.video')} />
            );
        case 'DOCUMENT':
            return src ? (
                <DocumentMedia
                    uri={src}
                    ws={ws}
                    headers={headers}
                    filename={v.mediaName ?? t('inbox.media.document')}
                    intl={intl}
                />
            ) : (
                <Placeholder
                    icon="document"
                    label={v.mediaName ?? t('inbox.media.document')}
                />
            );
        case 'LOCATION':
            return (
                <View
                    style={{
                        flexDirection: 'row',
                        gap: spacing.sm,
                        padding: spacing.md,
                        borderRadius: radius.lg,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    <MapPin color={colors.primary} size={20} />
                    <View style={{ flex: 1 }}>
                        <Text variant="label">
                            {v.location?.name ?? t('inbox.kind.location')}
                        </Text>
                        {v.location?.address ? (
                            <Text variant="caption" color="textMuted">
                                {v.location.address}
                            </Text>
                        ) : null}
                    </View>
                </View>
            );
        default:
            return v.parsed.header ? (
                <Text variant="bodyStrong">
                    {fillVariables(v.parsed.header, v.header ?? {})}
                </Text>
            ) : null;
    }
}

function Placeholder({
    icon,
    label,
}: {
    icon: 'image' | 'video' | 'document';
    label: string;
}) {
    const { colors, radius } = useTheme();
    const Icon = icon === 'document' ? FileText : LayoutTemplate;
    return (
        <View
            style={{
                height: icon === 'document' ? 56 : 120,
                borderRadius: radius.lg,
                backgroundColor: colors.surfaceSunken,
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                gap: 8,
            }}
        >
            <Icon color={colors.textMuted} size={20} />
            <Text variant="caption" color="textMuted">
                {label}
            </Text>
        </View>
    );
}

function Card({
    card,
    values,
    src,
    ws,
    headers,
    v,
}: {
    card: ParsedCard;
    values: Record<string, string>;
    src?: string;
    ws: Workspace;
    headers?: Headers;
    v: TemplateView;
}) {
    const { colors, radius, spacing } = useTheme();
    return (
        <View
            style={{
                width: 220,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                overflow: 'hidden',
            }}
        >
            <View style={{ padding: spacing.sm, gap: spacing.sm }}>
                <Header
                    v={v}
                    format={card.headerFormat}
                    src={src}
                    ws={ws}
                    headers={headers}
                />
                {card.body ? (
                    <WaText text={fillVariables(card.body, values)} />
                ) : null}
            </View>
            {card.buttons.map((b, i) => (
                <ButtonRow key={i} b={b} />
            ))}
        </View>
    );
}

/**
 * A template as the customer saw it on WhatsApp: header media or text,
 * body with its values, footer, buttons, a limited-time offer, the one
 * time code and carousel cards (the panel's renderer, in native views).
 */
export function TemplateMessage({
    v,
    ws,
    headers,
    onSave,
    compact = false,
}: {
    v: TemplateView;
    ws: Workspace;
    headers?: Headers;
    /** A sent message: its header's photo or video can be saved. */
    onSave?: SaveFile;
    /** Without the meta line (the picker's preview). */
    compact?: boolean;
}) {
    const { colors, spacing, radius } = useTheme();
    const { t, intl } = useI18n();
    if (v.missing)
        return (
            <View
                testID="template-message"
                style={{ gap: spacing.sm, padding: spacing.xs }}
            >
                <Meta v={v} />
                <View
                    style={{
                        flexDirection: 'row',
                        gap: spacing.sm,
                        alignItems: 'center',
                        padding: spacing.sm,
                        borderRadius: radius.md,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    <FileQuestion color={colors.textMuted} size={18} />
                    <Text variant="caption" color="textMuted">
                        {t('inbox.template.notFound')}
                    </Text>
                </View>
            </View>
        );
    const p = v.parsed;
    return (
        <View testID="template-message" style={{ gap: spacing.sm }}>
            {!compact ? <Meta v={v} /> : null}
            <Header
                v={v}
                format={p.headerFormat}
                src={v.mediaSrc}
                ws={ws}
                headers={headers}
                onSave={onSave}
            />
            {p.lto ? (
                <View
                    style={{
                        flexDirection: 'row',
                        gap: spacing.sm,
                        alignItems: 'center',
                    }}
                >
                    <Timer color={colors.danger} size={16} />
                    <View style={{ flex: 1 }}>
                        <Text variant="bodyStrong">{p.lto.text}</Text>
                        {v.expiresAt ? (
                            <Text variant="caption" color="textMuted">
                                {t('inbox.template.offerEnds', {
                                    time: new Intl.DateTimeFormat(intl, {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                    }).format(v.expiresAt),
                                })}
                            </Text>
                        ) : null}
                    </View>
                </View>
            ) : null}
            {p.body ? (
                <WaText text={fillVariables(p.body, v.body ?? {})} />
            ) : null}
            {v.otp ? (
                <Text variant="heading" selectable>
                    {t('inbox.template.code', { code: v.otp })}
                </Text>
            ) : null}
            {p.footer ? (
                <Text variant="caption" color="textMuted">
                    {p.footer}
                </Text>
            ) : null}
            {p.buttons.length ? (
                <View>
                    {p.buttons.map((b, i) => (
                        <ButtonRow
                            key={i}
                            b={{ ...b, code: b.code ?? v.otp }}
                            coupon={v.coupon}
                        />
                    ))}
                </View>
            ) : null}
            {p.cards.length ? (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: spacing.sm }}
                >
                    {p.cards.map((c, i) => (
                        <Card
                            key={i}
                            card={c}
                            values={v.cards[i] ?? {}}
                            src={v.cardMedia[i]}
                            ws={ws}
                            headers={headers}
                            v={v}
                        />
                    ))}
                </ScrollView>
            ) : null}
            {v.reconstructed || v.missingParams ? (
                <Text
                    variant="caption"
                    color="textMuted"
                    style={{ fontStyle: 'italic' }}
                >
                    {v.missingParams
                        ? t('inbox.template.unknownParams')
                        : t('inbox.template.reconstructed')}
                </Text>
            ) : null}
        </View>
    );
}

function Meta({ v }: { v: TemplateView }) {
    const { colors, spacing } = useTheme();
    const { t } = useI18n();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.xs,
            }}
        >
            <LayoutTemplate color={colors.textMuted} size={12} />
            <Text variant="caption" color="textMuted" numberOfLines={1}>
                {t('inbox.template.meta', {
                    name: v.name,
                    language: v.language || '—',
                })}
            </Text>
        </View>
    );
}
