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
import { View } from 'react-native';

import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { Badge, Text } from '@/ui';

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
 * not include it. Deliberately no upgrade button, price or billing link.
 */
export function LockedFeature({
    feature,
    compact = false,
}: {
    feature: GatedFeature;
    /** A card inside a screen instead of a full-screen state. */
    compact?: boolean;
}) {
    const t = useT();
    const { colors, spacing, radius } = useTheme();
    const Icon = ICONS[feature];
    const k = (s: string) => `gates.${feature}.${s}` as MessageKey;
    return (
        <View
            testID={`locked-${feature}`}
            accessible
            accessibilityLabel={`${t(k('title'))}. ${t('gates.locked')}. ${t(k('body'))}`}
            style={{
                flex: compact ? undefined : 1,
                alignItems: 'center',
                justifyContent: 'center',
                padding: compact ? spacing.lg : spacing.xxl,
                gap: spacing.md,
                ...(compact
                    ? {
                          margin: spacing.lg,
                          borderRadius: radius.xl,
                          borderWidth: 1,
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
                    borderRadius: radius.xxl,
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
                        borderRadius: radius.full,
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
            <Badge tone="neutral" label={t('gates.locked')} />
            <Text variant="heading" align="center">
                {t(k('title'))}
            </Text>
            <Text color="textMuted" align="center" style={{ maxWidth: 420 }}>
                {t(k('body'))}
            </Text>
            <View style={{ gap: spacing.xs, maxWidth: 420 }}>
                {(['b1', 'b2', 'b3'] as const).map((b) => (
                    <Text key={b} variant="caption" color="textMuted">
                        {'• '}
                        {t(k(b))}
                    </Text>
                ))}
            </View>
            <Text
                variant="caption"
                color="textMuted"
                align="center"
                style={{ maxWidth: 420 }}
            >
                {t('gates.explain')}
            </Text>
        </View>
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
