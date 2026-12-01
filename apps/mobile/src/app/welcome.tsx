import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { systemReduceMotion } from '@/design/motion';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { MAX_FONT_SCALE, NativeButton, systemType } from '@/ui/kit';
import { MessoraMark } from '@/ui/logo';

/**
 * The first screen: the brand mark in the middle, what the app is for and
 * one native button to add a workspace.
 */
export default function Welcome() {
    const t = useT();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    return (
        <View
            testID="welcome-screen"
            style={{
                flex: 1,
                backgroundColor: colors.background,
                paddingTop: insets.top + spacing.xl,
                paddingBottom: insets.bottom + spacing.xl,
                paddingHorizontal: spacing.xl,
                alignItems: 'center',
            }}
        >
            <View
                style={{
                    flex: 1,
                    width: '100%',
                    maxWidth: 440,
                    justifyContent: 'center',
                    alignItems: 'center',
                    gap: spacing.lg,
                }}
            >
                <MessoraMark size={88} title={t('common.appName')} />
                <Animated.View
                    entering={FadeInDown.duration(400).reduceMotion(
                        systemReduceMotion,
                    )}
                    style={{ gap: spacing.sm, alignItems: 'center' }}
                >
                    <Text
                        role="heading"
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.title,
                            {
                                fontSize: 28,
                                lineHeight: 34,
                                color: colors.text,
                                textAlign: 'center',
                            },
                        ]}
                    >
                        {t('welcome.title')}
                    </Text>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.body,
                            { color: colors.textMuted, textAlign: 'center' },
                        ]}
                    >
                        {t('welcome.body')}
                    </Text>
                </Animated.View>
            </View>
            <View style={{ width: '100%', maxWidth: 440 }}>
                <NativeButton
                    testID="welcome-start"
                    label={t('welcome.start')}
                    block
                    onPress={() => router.push('/workspace/add')}
                />
            </View>
        </View>
    );
}
