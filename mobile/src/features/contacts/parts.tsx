import { Search, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { TextInput, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { minTouchTarget } from '@/design/tokens';
import { useI18n } from '@/i18n/i18n';
import { IconButton, Text } from '@/ui';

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

/** The list's search box: an icon, the field and a clear button. */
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
    const { colors, radius, spacing, typography } = useTheme();
    const { t } = useI18n();
    const { maxScale, ...type } = typography.body;
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: minTouchTarget,
                borderRadius: radius.lg,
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
                maxFontSizeMultiplier={maxScale}
                selectionColor={colors.primary}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={[
                    type,
                    { flex: 1, color: colors.text, paddingVertical: 8 },
                ]}
            />
            {value ? (
                <IconButton
                    icon={X}
                    label={t('common.clear')}
                    tone="textMuted"
                    size={18}
                    onPress={() => onChangeText('')}
                />
            ) : null}
        </View>
    );
}

/** A label/value line of the detail screen. */
export function InfoRow({
    label,
    value,
    trailing,
}: {
    label: string;
    value: string;
    trailing?: ReactNode;
}) {
    const { spacing } = useTheme();
    return (
        <View
            accessible
            accessibilityLabel={`${label}: ${value}`}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: minTouchTarget,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
            }}
        >
            <Text variant="label" color="textMuted" style={{ width: 120 }}>
                {label}
            </Text>
            <Text style={{ flex: 1 }} selectable>
                {value}
            </Text>
            {trailing}
        </View>
    );
}
