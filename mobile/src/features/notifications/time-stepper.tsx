import { Minus, Plus } from 'lucide-react-native';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { IconButton, Text } from '@/ui';

import { stepTime } from './model';

/**
 * A time of day ("22:00") changed in 15-minute steps. Screen readers get
 * an adjustable control (swipe up or down), everyone else two buttons.
 */
export function TimeStepper({
    label,
    value,
    onChange,
    disabled,
    testID,
    step = 15,
}: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    disabled?: boolean;
    testID?: string;
    step?: number;
}) {
    const t = useT();
    const { colors, spacing, radius } = useTheme();
    return (
        <View style={{ flex: 1, gap: spacing.xs, opacity: disabled ? 0.5 : 1 }}>
            <Text variant="label" color="textMuted">
                {label}
            </Text>
            <View
                testID={testID}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={label}
                accessibilityValue={{ text: value }}
                accessibilityState={{ disabled }}
                accessibilityActions={[
                    { name: 'increment' },
                    { name: 'decrement' },
                ]}
                onAccessibilityAction={(e) => {
                    if (disabled) return;
                    if (e.nativeEvent.actionName === 'increment')
                        onChange(stepTime(value, step));
                    if (e.nativeEvent.actionName === 'decrement')
                        onChange(stepTime(value, -step));
                }}
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                    borderRadius: radius.lg,
                    backgroundColor: colors.surface,
                }}
            >
                <IconButton
                    testID={testID ? `${testID}-down` : undefined}
                    icon={Minus}
                    label={t('notifications.timeEarlier', { label })}
                    disabled={disabled}
                    onPress={() => onChange(stepTime(value, -step))}
                />
                <Text
                    variant="heading"
                    style={{ fontVariant: ['tabular-nums'] }}
                    importantForAccessibility="no"
                >
                    {value}
                </Text>
                <IconButton
                    testID={testID ? `${testID}-up` : undefined}
                    icon={Plus}
                    label={t('notifications.timeLater', { label })}
                    disabled={disabled}
                    onPress={() => onChange(stepTime(value, step))}
                />
            </View>
        </View>
    );
}
