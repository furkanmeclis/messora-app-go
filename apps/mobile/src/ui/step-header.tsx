import { Pressable, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';

import { MAX_FONT_SCALE, systemType } from './kit';

/**
 * The top of a step in a guided flow: a bar with one part per step, the
 * step's name and one line about it. A step that was done already opens
 * with a tap on its part (`onStep`).
 */
export function StepHeader({
    steps,
    index,
    hint,
    onStep,
    testID = 'steps',
}: {
    /** The steps' names, in order. */
    steps: readonly string[];
    index: number;
    hint?: string;
    onStep?: (index: number) => void;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const t = useT();
    return (
        <View testID={testID} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
                {steps.map((name, i) => {
                    const done = i < index;
                    return (
                        <Pressable
                            key={name}
                            testID={`${testID}-${i}`}
                            role="button"
                            accessibilityLabel={`${t('ui.step', {
                                index: i + 1,
                                count: steps.length,
                            })}, ${name}`}
                            accessibilityState={{
                                selected: i === index,
                                disabled: !done,
                            }}
                            disabled={!done || !onStep}
                            hitSlop={{ top: 14, bottom: 14 }}
                            onPress={() => onStep?.(i)}
                            style={{
                                flex: 1,
                                height: 5,
                                borderRadius: 3,
                                backgroundColor:
                                    i <= index ? colors.primary : colors.border,
                                opacity: done ? 0.55 : 1,
                            }}
                        />
                    );
                })}
            </View>
            <View style={{ gap: 2 }}>
                <Text
                    maxFontSizeMultiplier={1.4}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {t('ui.step', { index: index + 1, count: steps.length })}
                </Text>
                <Text
                    role="heading"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.title, { color: colors.text }]}
                >
                    {steps[index]}
                </Text>
                {hint ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted },
                        ]}
                    >
                        {hint}
                    </Text>
                ) : null}
            </View>
        </View>
    );
}
