import { MessageSquareHeart } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { MAX_FONT_SCALE, SheetButton, systemType } from '@/ui/kit';

import { moduleName, type Form } from './logic';

/** The small card that asks first; the form never opens by itself. */
export function Invitation({
    form,
    onAnswer,
    onLater,
}: {
    form: Form;
    onAnswer: () => void;
    onLater: () => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const module = form.parts[0]?.module;
    return (
        <View
            testID="feedback-invite"
            accessibilityLiveRegion="polite"
            style={{
                width: '100%',
                maxWidth: 420,
                padding: spacing.lg,
                gap: spacing.md,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                boxShadow: '0 6px 20px rgba(0,0,0,0.18)',
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    gap: spacing.md,
                    alignItems: 'center',
                }}
            >
                <MessageSquareHeart color={colors.primary} size={26} />
                <View style={{ flex: 1, gap: 2 }}>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.headline, { color: colors.text }]}
                    >
                        {t('feedback.invite.title')}
                    </Text>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted },
                        ]}
                    >
                        {t(`feedback.invite.${form.kind}`, {
                            module: module ? moduleName(t, module) : '',
                        })}
                    </Text>
                </View>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <SheetButton
                    plain
                    testID="feedback-later"
                    label={t('feedback.invite.later')}
                    onPress={onLater}
                    style={{ flex: 1 }}
                />
                <SheetButton
                    testID="feedback-answer"
                    label={t('feedback.invite.answer')}
                    onPress={onAnswer}
                    style={{ flex: 1 }}
                />
            </View>
        </View>
    );
}
