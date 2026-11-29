import { Text as RNText, type TextProps } from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette, TextVariant } from '@/design/tokens';

export type AppTextProps = TextProps & {
    variant?: TextVariant;
    color?: keyof Palette;
    align?: 'left' | 'center' | 'right';
};

/**
 * Text on the type scale. Dynamic type is on (allowFontScaling); each variant
 * caps the multiplier so headings and chrome stay on screen at the largest
 * accessibility sizes while body text keeps growing.
 */
export function Text({
    variant = 'body',
    color = 'text',
    align,
    style,
    ...rest
}: AppTextProps) {
    const { colors, typography } = useTheme();
    const { maxScale, ...type } = typography[variant];
    return (
        <RNText
            maxFontSizeMultiplier={maxScale}
            {...rest}
            role={
                rest.role ??
                (variant === 'display' || variant === 'title'
                    ? 'heading'
                    : undefined)
            }
            style={[type, { color: colors[color], textAlign: align }, style]}
        />
    );
}
