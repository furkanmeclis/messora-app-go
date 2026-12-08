import { Button } from '@expo/ui';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import {
    ActivityIndicator,
    Platform,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import { useTheme } from '@/design/theme';

import { NativeHost } from './host';
import { AndroidSegmented } from './segmented-android';

export type NativeButtonVariant = 'filled' | 'outlined' | 'text';

/**
 * A native button (SwiftUI `Button`, Material 3 `Button`) sized to its
 * label, or to the full width with `block`. `loading` shows a spinner and
 * disables it.
 */
export function NativeButton({
    label,
    onPress,
    variant = 'filled',
    disabled,
    loading,
    block,
    style,
    testID,
}: {
    label: string;
    onPress: () => void;
    variant?: NativeButtonVariant;
    disabled?: boolean;
    loading?: boolean;
    block?: boolean;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}) {
    const { colors } = useTheme();
    if (loading)
        return (
            <View
                style={[
                    { minHeight: 44, justifyContent: 'center' },
                    block ? { alignSelf: 'stretch' } : null,
                    style,
                ]}
            >
                <ActivityIndicator
                    color={colors.primary}
                    accessibilityLabel={label}
                />
            </View>
        );
    return (
        <NativeHost
            matchContents={block ? { vertical: true } : true}
            style={[block ? { alignSelf: 'stretch' } : null, style]}
        >
            <Button
                label={label}
                variant={variant}
                disabled={disabled}
                onPress={onPress}
                testID={testID}
                style={block ? { width: '100%' } : undefined}
            />
        </NativeHost>
    );
}

/**
 * The platform's segmented control: SwiftUI's segmented picker; on Android
 * Material 3 segmented buttons in the brand colours, or a chip row for more
 * than three choices (`segmented-android.tsx`).
 */
export function Segmented<T extends string>({
    value,
    options,
    onChange,
    label,
    testID,
    style,
}: {
    value: T;
    options: readonly { value: T; label: string }[];
    onChange: (value: T) => void;
    label: string;
    testID?: string;
    style?: StyleProp<ViewStyle>;
}) {
    const { scheme } = useTheme();
    if (Platform.OS === 'android')
        return (
            <AndroidSegmented
                value={value}
                options={options}
                onChange={onChange}
                label={label}
                testID={testID}
                style={style}
            />
        );
    const index = Math.max(
        0,
        options.findIndex((o) => o.value === value),
    );
    return (
        <SegmentedControl
            testID={testID}
            accessibilityLabel={label}
            values={options.map((o) => o.label)}
            selectedIndex={index}
            appearance={scheme}
            style={style}
            onChange={(e) => {
                const picked = options[e.nativeEvent.selectedSegmentIndex];
                if (picked) onChange(picked.value);
            }}
        />
    );
}
