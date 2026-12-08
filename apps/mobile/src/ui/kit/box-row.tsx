import { ChevronRight } from 'lucide-react-native';
import { Fragment, type ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';

import { CellSeparator } from './cell';
import { rowsOf } from './sections';
import { MAX_FONT_SCALE, systemType } from './type';

/**
 * A row of a `GroupBox` (`padded={false}`): something round in front (an
 * `Avatar`, a `SheetIcon`), a title with a note below it, and a chevron
 * when it leads somewhere. Without `onPress` it is plain text.
 */
export function BoxRow({
    title,
    note,
    leading,
    trailing,
    strong,
    titleLines = 2,
    noteLines = 2,
    hint,
    onPress,
    testID,
}: {
    title: string;
    note?: string;
    leading?: ReactNode;
    /** Something short at the end (a count, a pill). */
    trailing?: ReactNode;
    strong?: boolean;
    titleLines?: number;
    noteLines?: number;
    /** What a tap does, for screen readers. */
    hint?: string;
    onPress?: () => void;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const content = (
        <>
            {leading}
            <View style={{ flex: 1, gap: 2 }}>
                <Text
                    numberOfLines={titleLines}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.body,
                        {
                            color: colors.text,
                            fontWeight: strong ? '600' : undefined,
                        },
                    ]}
                >
                    {title}
                </Text>
                {note ? (
                    <Text
                        numberOfLines={noteLines || undefined}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {note}
                    </Text>
                ) : null}
            </View>
            {trailing}
            {onPress ? (
                <ChevronRight color={colors.textMuted} size={16} />
            ) : null}
        </>
    );
    const style = {
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 56,
        paddingHorizontal: spacing.lg,
        paddingVertical: 10,
    } as const;
    if (!onPress)
        return (
            <View testID={testID} accessible={!trailing} style={style}>
                {content}
            </View>
        );
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={note ? `${title}, ${note}` : title}
            accessibilityHint={hint}
            onPress={onPress}
            android_ripple={{ color: colors.border }}
            style={({ pressed }) => [
                style,
                {
                    backgroundColor:
                        pressed && Platform.OS === 'ios'
                            ? colors.surfaceSunken
                            : 'transparent',
                },
            ]}
        >
            {content}
        </Pressable>
    );
}

/** Rows with hairlines between them (`inset` as wide as what is in front). */
export function BoxRows({
    children,
    inset = 62,
}: {
    children: ReactNode;
    inset?: number;
}) {
    return (
        <>
            {rowsOf(children).map((c, i) => (
                <Fragment key={i}>
                    {i > 0 ? <CellSeparator inset={inset} /> : null}
                    {c}
                </Fragment>
            ))}
        </>
    );
}
