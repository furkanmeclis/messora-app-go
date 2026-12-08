import type { LucideIcon } from 'lucide-react-native';
import { Pressable } from 'react-native';

import { useTheme } from '@/design/theme';

/** A 44 pt icon button in the brand tint (toolbars, composers). */
export function IconTap({
    icon: Icon,
    label,
    onPress,
    disabled,
    active,
    color,
    size = 20,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    onPress: () => void;
    disabled?: boolean;
    /** Highlighted (a toggle that is on). */
    active?: boolean;
    color?: string;
    size?: number;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{
                disabled: Boolean(disabled),
                selected: active,
            }}
            disabled={disabled}
            hitSlop={4}
            onPress={onPress}
            style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
                backgroundColor: active ? colors.primarySoft : 'transparent',
            })}
        >
            <Icon
                color={
                    color ?? (active ? colors.onPrimarySoft : colors.primary)
                }
                size={size}
            />
        </Pressable>
    );
}
