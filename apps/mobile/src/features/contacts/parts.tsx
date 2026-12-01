import { Search, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { minTouchTarget } from '@/design/tokens';
import { useI18n } from '@/i18n/i18n';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

/** value, updated `ms` after the last change. */
export function useDebounced<T>(value: T, ms = 300): T {
    const [out, setOut] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setOut(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return out;
}

/** Day, month and year in the app language. */
export function useFormatDate() {
    const { intl } = useI18n();
    return (iso: string | null | undefined, time = false) => {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        return new Intl.DateTimeFormat(intl, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
        }).format(d);
    };
}

/**
 * A search box for places without a native header search bar (sheets):
 * an icon, the field and a clear button.
 */
export function SearchField({
    value,
    onChangeText,
    label,
    placeholder,
    testID,
}: {
    value: string;
    onChangeText: (v: string) => void;
    label: string;
    placeholder: string;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const { t } = useI18n();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: minTouchTarget,
                borderRadius: 10,
                backgroundColor: colors.surfaceSunken,
                paddingLeft: spacing.md,
                gap: spacing.sm,
            }}
        >
            <Search color={colors.textMuted} size={18} />
            <TextInput
                testID={testID}
                accessibilityLabel={label}
                role="searchbox"
                value={value}
                onChangeText={onChangeText}
                placeholder={placeholder}
                placeholderTextColor={colors.textMuted}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                selectionColor={colors.primary}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={[
                    systemType.body,
                    { flex: 1, color: colors.text, paddingVertical: 8 },
                ]}
            />
            {value ? (
                <Pressable
                    role="button"
                    accessibilityLabel={t('common.clear')}
                    hitSlop={8}
                    onPress={() => onChangeText('')}
                    style={{
                        width: minTouchTarget,
                        height: minTouchTarget,
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <X color={colors.textMuted} size={18} />
                </Pressable>
            ) : null}
        </View>
    );
}
