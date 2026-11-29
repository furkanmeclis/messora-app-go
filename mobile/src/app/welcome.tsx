import { useRouter } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout } from '@/design/layout';
import { systemReduceMotion } from '@/design/motion';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { Button, MessoraLogo, Text } from '@/ui';

export default function Welcome() {
    const t = useT();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    const { size } = useLayout();
    return (
        <View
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
                    maxWidth: size === 'compact' ? undefined : 480,
                    justifyContent: 'space-between',
                }}
            >
                <MessoraLogo />
                <Animated.View
                    entering={FadeInDown.duration(400).reduceMotion(
                        systemReduceMotion,
                    )}
                    style={{ gap: spacing.md }}
                >
                    <Text variant="display">{t('welcome.title')}</Text>
                    <Text color="textMuted">{t('welcome.body')}</Text>
                </Animated.View>
                <Button
                    testID="welcome-start"
                    label={t('welcome.start')}
                    size="lg"
                    block
                    onPress={() => router.push('/workspace/add')}
                />
            </View>
        </View>
    );
}
