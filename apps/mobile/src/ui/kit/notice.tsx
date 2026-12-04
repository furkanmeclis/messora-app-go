import {
    CircleAlert,
    CircleCheck,
    Info,
    TriangleAlert,
    type LucideIcon,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { useT } from '@/i18n/i18n';

import { MAX_FONT_SCALE, systemType } from './type';

export type NoticeTone = 'info' | 'success' | 'warning' | 'danger';

const TONES: Record<
    NoticeTone,
    {
        bg: keyof Palette;
        fg: keyof Palette;
        icon: keyof Palette;
        glyph: LucideIcon;
    }
> = {
    info: {
        bg: 'primarySoft',
        fg: 'onPrimarySoft',
        icon: 'primary',
        glyph: Info,
    },
    success: {
        bg: 'successSoft',
        fg: 'onSuccessSoft',
        icon: 'success',
        glyph: CircleCheck,
    },
    warning: {
        bg: 'warningSoft',
        fg: 'onWarningSoft',
        icon: 'onWarningSoft',
        glyph: TriangleAlert,
    },
    danger: {
        bg: 'dangerSoft',
        fg: 'onDangerSoft',
        icon: 'danger',
        glyph: CircleAlert,
    },
};

/**
 * A box above or between content, tinted by its tone: `info` explains,
 * `success` confirms, `warning` wants attention, `danger` is a problem that
 * stops the person (it also has an outline). The icon follows the tone
 * unless given. For React Native content (`ScrollBody`, a sheet); in a
 * `Form` use `FormNotice`.
 */
export function Notice({
    title,
    body,
    tone = 'info',
    icon,
    action,
    testID,
}: {
    title: string;
    body?: string;
    tone?: NoticeTone;
    icon?: LucideIcon;
    /** A button (`NoticeAction`, or a `NativeButton` outside sheets). */
    action?: ReactNode;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const tones = TONES[tone];
    const Icon = icon ?? tones.glyph;
    return (
        <View
            testID={testID}
            role={tone === 'danger' || tone === 'warning' ? 'alert' : undefined}
            accessibilityLiveRegion={tone === 'danger' ? 'assertive' : 'none'}
            accessible={!action}
            accessibilityLabel={
                action ? undefined : body ? `${title}. ${body}` : title
            }
            style={{
                flexDirection: 'row',
                gap: spacing.md,
                padding: spacing.md,
                borderRadius: Platform.OS === 'ios' ? 14 : 16,
                borderWidth: tone === 'danger' ? 1.5 : 0,
                borderColor: colors.danger,
                backgroundColor: colors[tones.bg],
            }}
        >
            <Icon color={colors[tones.icon]} size={22} strokeWidth={2.25} />
            <View style={{ flex: 1, gap: 2, paddingTop: 1 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors[tones.fg], fontWeight: '600' },
                    ]}
                >
                    {title}
                </Text>
                {body ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors[tones.fg] },
                        ]}
                    >
                        {body}
                    </Text>
                ) : null}
                {action ? (
                    <View
                        style={{
                            alignSelf: 'flex-start',
                            marginTop: spacing.xs,
                        }}
                    >
                        {action}
                    </View>
                ) : null}
            </View>
        </View>
    );
}

/** A small button inside a `Notice`, in the notice's own colour. */
export function NoticeAction({
    label,
    onPress,
    tone = 'info',
    testID,
}: {
    label: string;
    onPress: () => void;
    tone?: NoticeTone;
    testID?: string;
}) {
    const { colors } = useTheme();
    const fg = colors[TONES[tone].fg];
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            hitSlop={8}
            onPress={onPress}
            style={({ pressed }) => ({
                minHeight: 34,
                justifyContent: 'center',
                paddingHorizontal: 12,
                borderRadius: 17,
                borderWidth: 1,
                borderColor: fg,
                opacity: pressed ? 0.6 : 1,
            })}
        >
            <Text
                maxFontSizeMultiplier={1.4}
                style={[systemType.footnote, { color: fg, fontWeight: '600' }]}
            >
                {label}
            </Text>
        </Pressable>
    );
}

/**
 * Something failed or is missing: a red box with an icon that cannot be
 * taken for a hint. `onRetry` adds "Try again", `onFix` takes the person to
 * the place that is wrong.
 */
export function ErrorNotice({
    title,
    body,
    onRetry,
    onFix,
    testID,
}: {
    /** What is wrong, in the app's language (`errorMessage(t, err)`). */
    title: string;
    body?: string;
    onRetry?: () => void;
    onFix?: () => void;
    testID?: string;
}) {
    const t = useT();
    const press = onFix ?? onRetry;
    return (
        <Notice
            testID={testID}
            tone="danger"
            title={title}
            body={body}
            action={
                press ? (
                    <NoticeAction
                        testID={testID ? `${testID}-action` : undefined}
                        tone="danger"
                        label={onFix ? t('ui.fix') : t('common.retry')}
                        onPress={press}
                    />
                ) : undefined
            }
        />
    );
}
