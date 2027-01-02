import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import {
    Pressable,
    ScrollView,
    Text,
    useWindowDimensions,
    View,
} from 'react-native';

import { useTheme } from '@/design/theme';
import { touchSlop } from '@/design/tokens';
import { useT } from '@/i18n/i18n';
import type { Translate } from '@/i18n/translate';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import type { SuggestionKey } from './logic';
import { SUGGESTION_LOOK } from './look';
import { BlockTitle, HueBox } from './parts';

export const suggestionPrompt = (t: Translate, key: SuggestionKey) =>
    t(`assistant.suggestions.${key}.prompt`);

/** The question as a card says it, in a few words. */
const suggestionShort = (t: Translate, key: SuggestionKey) =>
    t(`assistant.suggestions.${key}.short`);

/**
 * First questions to start with: a row of chips with their short names, or
 * opened, cards with the whole question.
 */
export function Suggestions({
    keys,
    opened = false,
    onPick,
}: {
    keys: SuggestionKey[];
    /** Whether the cards show at first. */
    opened?: boolean;
    onPick: (key: SuggestionKey) => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    // Large text: one under the other, so no word is cut.
    const large = useWindowDimensions().fontScale >= 1.35;
    const [open, setOpen] = useState(opened);
    if (keys.length === 0) return null;
    const Chevron = open ? ChevronUp : ChevronDown;
    const more = t(open ? 'assistant.samples.less' : 'assistant.samples.all');
    return (
        <View style={{ gap: spacing.sm }}>
            <BlockTitle
                title={t('assistant.samples.title')}
                count={keys.length}
            >
                <Pressable
                    testID="assistant-samples-toggle"
                    role="button"
                    accessibilityLabel={`${t('assistant.samples.title')}: ${more}`}
                    accessibilityState={{ expanded: open }}
                    hitSlop={touchSlop(32)}
                    onPress={() => setOpen(!open)}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        minHeight: 32,
                    }}
                >
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.primary, fontWeight: '600' },
                        ]}
                    >
                        {more}
                    </Text>
                    <Chevron color={colors.primary} size={16} />
                </Pressable>
            </BlockTitle>
            {open ? (
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: 10,
                    }}
                >
                    {keys.map((k) => (
                        <Pressable
                            key={k}
                            testID={`assistant-suggestion-${k}`}
                            role="button"
                            accessibilityLabel={suggestionShort(t, k)}
                            onPress={() => onPick(k)}
                            android_ripple={{ color: colors.border }}
                            style={({ pressed }) => ({
                                flexGrow: 1,
                                flexBasis: large ? '100%' : 150,
                                maxWidth: large ? undefined : 340,
                                justifyContent: 'space-between',
                                gap: spacing.md,
                                padding: spacing.md,
                                borderWidth: 1,
                                borderColor: colors.border,
                                borderRadius: 18,
                                backgroundColor: pressed
                                    ? colors.surfaceSunken
                                    : colors.surface,
                            })}
                        >
                            <HueBox {...SUGGESTION_LOOK[k]} size={36} />
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.subhead,
                                    { color: colors.text, fontWeight: '600' },
                                ]}
                            >
                                {suggestionShort(t, k)}
                            </Text>
                        </Pressable>
                    ))}
                </View>
            ) : (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    // Out to the screen's edges, past the page's padding.
                    style={{ marginHorizontal: -spacing.lg }}
                    contentContainerStyle={{
                        gap: spacing.sm,
                        paddingHorizontal: spacing.lg,
                    }}
                >
                    {keys.map((k) => (
                        <Pressable
                            key={k}
                            testID={`assistant-suggestion-${k}`}
                            role="button"
                            accessibilityLabel={suggestionPrompt(t, k)}
                            onPress={() => onPick(k)}
                            android_ripple={{ color: colors.border }}
                            style={({ pressed }) => ({
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: spacing.sm,
                                minHeight: 44,
                                paddingLeft: 6,
                                paddingRight: 16,
                                borderWidth: 1,
                                borderColor: colors.border,
                                borderRadius: 22,
                                backgroundColor: pressed
                                    ? colors.surfaceSunken
                                    : colors.surface,
                            })}
                        >
                            <HueBox {...SUGGESTION_LOOK[k]} size={30} />
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.subhead,
                                    { color: colors.text, fontWeight: '600' },
                                ]}
                            >
                                {t(`assistant.suggestions.${k}.title`)}
                            </Text>
                        </Pressable>
                    ))}
                </ScrollView>
            )}
        </View>
    );
}
