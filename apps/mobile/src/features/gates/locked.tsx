import {
    Bot,
    Code2,
    Globe,
    KeyRound,
    Lock,
    Mail,
    Plug,
    Sparkles,
    Webhook,
    type LucideIcon,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';

import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { MAX_FONT_SCALE, systemType, useBottomSpace } from '@/ui/kit';

import { planHas, type GatedFeature } from './gates';

const ICONS: Record<GatedFeature, LucideIcon> = {
    public_api: Code2,
    webhooks: Webhook,
    ai_agents: Bot,
    byo_ai_keys: KeyRound,
    custom_smtp: Mail,
    custom_domain: Globe,
    mcp_server: Plug,
    ai_assistant: Sparkles,
};

/** Whether the active workspace's plan includes a feature. */
export function useFeature(feature: GatedFeature): boolean {
    const me = useMe();
    return planHas(me.data, feature);
}

/**
 * The locked state of a plan feature: what it does and that the plan does
 * not include it, in the platform's empty-state style. Deliberately no
 * upgrade button, price or billing link.
 */
export function LockedFeature({
    feature,
    compact = false,
}: {
    feature: GatedFeature;
    /** A grouped box inside a screen instead of a full-screen state. */
    compact?: boolean;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const bottom = useBottomSpace();
    const Icon = ICONS[feature];
    const k = (s: string) => `gates.${feature}.${s}` as MessageKey;
    const body = (
        <View
            testID={`locked-${feature}`}
            accessible
            accessibilityLabel={`${t(k('title'))}. ${t('gates.locked')}. ${t(k('body'))}`}
            style={{
                alignItems: 'center',
                gap: spacing.md,
                padding: compact ? spacing.lg : spacing.xxl,
                width: '100%',
                maxWidth: 480,
                alignSelf: 'center',
                ...(compact
                    ? {
                          borderRadius: Platform.OS === 'ios' ? 12 : 16,
                          borderWidth: Platform.OS === 'ios' ? 0 : 1,
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                      }
                    : null),
            }}
        >
            <View
                style={{
                    width: 64,
                    height: 64,
                    borderRadius: 20,
                    backgroundColor: colors.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <Icon color={colors.primary} size={28} />
                <View
                    style={{
                        position: 'absolute',
                        right: -6,
                        bottom: -6,
                        width: 26,
                        height: 26,
                        borderRadius: 13,
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        borderWidth: 1,
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <Lock color={colors.textMuted} size={14} />
                </View>
            </View>
            <View
                style={{
                    paddingHorizontal: 10,
                    paddingVertical: 3,
                    borderRadius: 999,
                    backgroundColor: colors.surfaceSunken,
                }}
            >
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.caption,
                        { color: colors.textMuted, fontWeight: '600' },
                    ]}
                >
                    {t('gates.locked')}
                </Text>
            </View>
            <Text
                role="heading"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.title,
                    { color: colors.text, textAlign: 'center' },
                ]}
            >
                {t(k('title'))}
            </Text>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    { color: colors.textMuted, textAlign: 'center' },
                ]}
            >
                {t(k('body'))}
            </Text>
            <View style={{ gap: spacing.xs, alignSelf: 'stretch' }}>
                {(['b1', 'b2', 'b3'] as const).map((b) => (
                    <Text
                        key={b}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {'• '}
                        {t(k(b))}
                    </Text>
                ))}
            </View>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { color: colors.textMuted, textAlign: 'center' },
                ]}
            >
                {t('gates.explain')}
            </Text>
        </View>
    );
    if (compact) return <View style={{ padding: spacing.lg }}>{body}</View>;
    return (
        <ScrollView
            style={{ flex: 1, backgroundColor: colors.background }}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{
                flexGrow: 1,
                justifyContent: 'center',
                paddingBottom: bottom,
            }}
        >
            {body}
        </ScrollView>
    );
}

/** Renders children when the plan has the feature, else the locked state. */
export function FeatureGate({
    feature,
    compact,
    children,
}: {
    feature: GatedFeature;
    compact?: boolean;
    children: ReactNode;
}) {
    const has = useFeature(feature);
    if (!has) return <LockedFeature feature={feature} compact={compact} />;
    return <>{children}</>;
}
