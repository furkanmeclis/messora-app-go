import { BottomSheet, Button, RNHostView } from '@expo/ui';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
    ActivityIndicator,
    Platform,
    Pressable,
    Text as RNText,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';

import { NativeHost } from './host';
import { AndroidSegmented } from './segmented-android';
import { systemType } from './type';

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

export type SheetSize = 'auto' | 'half' | 'full';

/**
 * A native sheet: SwiftUI's sheet with detents on iOS (Liquid Glass on
 * iOS 26), Material 3's modal bottom sheet on Android. Its content is
 * React Native. `auto` fits the content; `half` opens at half height and
 * can be dragged up; `full` opens tall (lists, forms). A title adds a
 * header with a close button.
 *
 * Inside a sheet, use plain pressables and scroll views; gesture-handler
 * gestures do not reach a sheet's own window.
 */
export function NativeSheet({
    visible,
    onClose,
    title,
    size = 'auto',
    headerRight,
    children,
    testID,
}: {
    visible: boolean;
    onClose: () => void;
    title?: string;
    size?: SheetSize;
    headerRight?: ReactNode;
    children: ReactNode;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const t = useT();
    return (
        <BottomSheet
            isPresented={visible}
            onDismiss={onClose}
            testID={testID}
            snapPoints={
                size === 'auto'
                    ? undefined
                    : size === 'half'
                      ? ['half', 'full']
                      : ['full']
            }
            contentPadding={0}
            containerColor={
                Platform.OS === 'android' ? colors.surface : undefined
            }
        >
            {/* Android: the sheet's width, the content's height (with
                both axes from the content, rows with flex collapse and
                long text runs past the edge). */}
            <RNHostView
                matchContents={
                    size !== 'auto'
                        ? false
                        : Platform.OS === 'android'
                          ? { vertical: true }
                          : true
                }
            >
                <View
                    style={
                        size === 'auto'
                            ? { paddingBottom: spacing.lg }
                            : { flex: 1 }
                    }
                >
                    {title ? (
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: spacing.sm,
                                paddingHorizontal: spacing.lg,
                                paddingTop: spacing.lg,
                                paddingBottom: spacing.sm,
                            }}
                        >
                            <RNText
                                role="heading"
                                numberOfLines={1}
                                style={[
                                    systemType.headline,
                                    { color: colors.text, flex: 1 },
                                ]}
                            >
                                {title}
                            </RNText>
                            {headerRight}
                            <Pressable
                                testID="sheet-close"
                                role="button"
                                accessibilityLabel={t('common.close')}
                                hitSlop={8}
                                onPress={onClose}
                                style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: 15,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: colors.surfaceSunken,
                                }}
                            >
                                <X color={colors.textMuted} size={16} />
                            </Pressable>
                        </View>
                    ) : null}
                    {children}
                </View>
            </RNHostView>
        </BottomSheet>
    );
}
