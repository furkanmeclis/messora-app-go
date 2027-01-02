import {
    Ban,
    Check,
    ChevronDown,
    ChevronRight,
    TriangleAlert,
    type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { useI18n, useT } from '@/i18n/i18n';
import type { MessageKey, Translate } from '@/i18n/translate';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import { stepProblem, toolTitle } from './facts';
import type { AssistantPart } from './logic';
import { durationOf } from './newer';
import { HueBox } from './parts';
import { toolIcon } from './tools';

const MARK: Record<string, { icon: LucideIcon; tone: keyof Palette }> = {
    done: { icon: Check, tone: 'success' },
    error: { icon: TriangleAlert, tone: 'danger' },
    denied: { icon: Ban, tone: 'textMuted' },
    cancelled: { icon: Ban, tone: 'textMuted' },
};

/** How a step went: "3 items", "Denied", or why it failed. */
function outcome(t: Translate, p: AssistantPart): string {
    const state = p.state ?? 'running';
    if (state === 'error') return stepProblem(t, p.summary?.code);
    if (state === 'done' && p.summary?.count !== undefined)
        return t('assistant.tool.items', { count: p.summary.count });
    return t(`assistant.tool.${state}` as MessageKey);
}

function Mark({ state, size = 15 }: { state: string; size?: number }) {
    const { colors } = useTheme();
    if (state === 'running')
        return (
            <ActivityIndicator
                size="small"
                color={colors.primary}
                style={{
                    width: size,
                    height: size,
                    transform: [{ scale: 0.75 }],
                }}
            />
        );
    const m = MARK[state] ?? MARK.done!;
    return <m.icon color={colors[m.tone]} size={size} strokeWidth={2.5} />;
}

/**
 * What Ora looked at on the way to an answer: open while it works, one line
 * once it is done, and open when something failed. A tap opens or closes it.
 */
export function Steps({ parts }: { parts: AssistantPart[] }) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const [chosen, setChosen] = useState<boolean | null>(null);
    const now = parts.findLast((p) => (p.state ?? 'running') === 'running');
    const failed = parts.filter((p) => p.state === 'error').length;
    const state = now ? 'running' : failed ? 'error' : 'done';
    const open = chosen ?? state !== 'done';
    const label = now
        ? `${toolTitle(t, now)}…`
        : failed
          ? t('assistant.steps.failed', {
                count: failed,
                total: parts.length,
            })
          : t('assistant.steps.done', { count: parts.length });
    const ms = now ? 0 : parts.reduce((a, p) => a + durationOf(p), 0);
    const took = ms
        ? new Intl.NumberFormat(intl, {
              style: 'unit',
              unit: 'second',
              unitDisplay: 'short',
              maximumFractionDigits: ms < 1000 ? 1 : 0,
          }).format(ms / 1000)
        : '';
    const Chevron = open ? ChevronDown : ChevronRight;
    return (
        <View testID="assistant-steps">
            <Pressable
                testID="assistant-steps-toggle"
                role="button"
                accessibilityLabel={[label, took].filter(Boolean).join(', ')}
                accessibilityState={{ expanded: open }}
                accessibilityLiveRegion="polite"
                hitSlop={{ top: 4, bottom: 4 }}
                onPress={() => setChosen(!open)}
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    alignSelf: 'flex-start',
                    gap: spacing.sm,
                    minHeight: 40,
                }}
            >
                <Mark state={state} size={16} />
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        {
                            color: colors.textMuted,
                            fontWeight: '600',
                            flexShrink: 1,
                        },
                    ]}
                >
                    {label}
                </Text>
                {took ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {took}
                    </Text>
                ) : null}
                <Chevron color={colors.textMuted} size={16} />
            </Pressable>
            {open ? (
                <View
                    style={{
                        marginLeft: 7,
                        paddingLeft: spacing.lg,
                        borderLeftWidth: 1,
                        borderLeftColor: colors.border,
                        gap: spacing.md,
                        paddingVertical: spacing.xs,
                    }}
                >
                    {parts.map((p, i) => {
                        const s = p.state ?? 'running';
                        const title = toolTitle(t, p);
                        const how = s === 'running' ? '' : outcome(t, p);
                        return (
                            <View
                                key={p.id ?? i}
                                testID="assistant-step"
                                accessible
                                accessibilityLabel={[title, how]
                                    .filter(Boolean)
                                    .join(', ')}
                                style={{
                                    flexDirection: 'row',
                                    gap: spacing.sm,
                                }}
                            >
                                <View style={{ paddingTop: 3 }}>
                                    <Mark state={s} size={14} />
                                </View>
                                <View style={{ flex: 1, gap: 1 }}>
                                    <Text
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        style={[
                                            systemType.subhead,
                                            { color: colors.text },
                                        ]}
                                    >
                                        {title}
                                    </Text>
                                    {how ? (
                                        <Text
                                            maxFontSizeMultiplier={
                                                MAX_FONT_SCALE
                                            }
                                            style={[
                                                systemType.footnote,
                                                {
                                                    color:
                                                        s === 'error'
                                                            ? colors.danger
                                                            : colors.textMuted,
                                                },
                                            ]}
                                        >
                                            {how}
                                        </Text>
                                    ) : null}
                                </View>
                            </View>
                        );
                    })}
                </View>
            ) : null}
        </View>
    );
}

/** A change that was decided on: what it was and how it went, in a row. */
export function DecidedRow({ part }: { part: AssistantPart }) {
    const t = useT();
    const { colors } = useTheme();
    const state = part.state ?? 'done';
    const title = toolTitle(t, part);
    const how = outcome(t, part);
    return (
        <CompactRow
            testID="assistant-decided"
            icon={toolIcon(part.name)}
            hue={state === 'done' ? 'teal' : 'grey'}
            small={title}
            strong={how}
            color={state === 'error' ? colors.danger : undefined}
            mark={<Mark state={state} size={18} />}
        />
    );
}

/** What a card becomes once it is over: an icon, two lines and a mark. */
export function CompactRow({
    icon,
    hue,
    small,
    strong,
    color,
    mark,
    label,
    testID,
}: {
    icon: LucideIcon;
    hue: string;
    small: string;
    strong: string;
    color?: string;
    mark?: ReactNode;
    /** Replaces the label read from the two lines. */
    label?: string;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            testID={testID}
            accessible
            accessibilityLabel={label ?? `${small}, ${strong}`}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: spacing.md,
                paddingVertical: 10,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 16,
                backgroundColor: colors.surface,
            }}
        >
            <HueBox icon={icon} hue={hue} size={36} />
            <View style={{ flex: 1, gap: 1 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {small}
                </Text>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: color ?? colors.text, fontWeight: '600' },
                    ]}
                >
                    {strong}
                </Text>
            </View>
            {mark}
        </View>
    );
}
