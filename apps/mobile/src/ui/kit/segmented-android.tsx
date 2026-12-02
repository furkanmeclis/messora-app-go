/**
 * Android `Segmented`: Material 3 segmented buttons in the kit's host
 * (brand colours; Expo UI's community control has its own host, which
 * followed the wallpaper and drew the selection green), labels on one line
 * with an ellipsis, and a scrolling chip row for more than three choices,
 * where a label would otherwise wrap ("Çalışmal/ar").
 */
import {
    SegmentedButton,
    SingleChoiceSegmentedButtonRow,
    Text,
} from '@expo/ui/jetpack-compose';
import { fillMaxWidth } from '@expo/ui/jetpack-compose/modifiers';
import { ScrollView, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/design/theme';

import { SEGMENTED_MAX } from './android-logic';
import { FilterChip } from './chips';
import { NativeHost } from './host';

export function AndroidSegmented<T extends string>({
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
    const { colors } = useTheme();
    if (options.length > SEGMENTED_MAX)
        return (
            <ScrollView
                horizontal
                testID={testID}
                accessibilityLabel={label}
                accessibilityRole="tablist"
                showsHorizontalScrollIndicator={false}
                style={[{ flexGrow: 0 }, style]}
                contentContainerStyle={{ gap: 8, alignItems: 'center' }}
            >
                {options.map((o) => (
                    <FilterChip
                        key={o.value}
                        testID={testID ? `${testID}-${o.value}` : undefined}
                        label={o.label}
                        selected={o.value === value}
                        onPress={() => onChange(o.value)}
                    />
                ))}
            </ScrollView>
        );
    return (
        <NativeHost
            testID={testID}
            accessibilityLabel={label}
            matchContents={{ vertical: true }}
            style={style}
        >
            <SingleChoiceSegmentedButtonRow modifiers={[fillMaxWidth()]}>
                {options.map((o) => (
                    <SegmentedButton
                        key={o.value}
                        selected={o.value === value}
                        onClick={() => onChange(o.value)}
                        colors={{
                            activeContainerColor: colors.primarySoft,
                            activeContentColor: colors.onPrimarySoft,
                            activeBorderColor: colors.primary,
                            inactiveContainerColor: 'transparent',
                            inactiveContentColor: colors.text,
                            inactiveBorderColor: colors.borderStrong,
                        }}
                    >
                        <SegmentedButton.Label>
                            <Text maxLines={1} overflow="ellipsis">
                                {o.label}
                            </Text>
                        </SegmentedButton.Label>
                    </SegmentedButton>
                ))}
            </SingleChoiceSegmentedButtonRow>
        </NativeHost>
    );
}
