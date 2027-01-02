import { ArrowUpRight, Timer, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { softColors } from '@/design/color';
import { useTheme } from '@/design/theme';
import { touchSlop } from '@/design/tokens';
import {
    Avatar,
    MAX_FONT_SCALE,
    Pill,
    systemType,
    type PillTone,
} from '@/ui/kit';

import { colorOf } from './look';
import { OraLive } from './ora-icon';

/*
 * What the questions of Ora and of colleagues share: the button over every
 * screen, the words of a chat and the boxes around them.
 */

/** Ora's question icon on a light disc: a badge, or on a filled button. */
export function OraAsks({ size = 24 }: { size?: number }) {
    const { scheme } = useTheme();
    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: size / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: scheme === 'dark' ? '#22232B' : '#FFFFFF',
            }}
        >
            <OraLive state="question" size={Math.max(16, size - 6)} />
        </View>
    );
}

/** An icon in its own colour, for a button that is not filled. */
export function HueIcon({
    icon: Icon,
    hue,
    size = 17,
}: {
    icon: LucideIcon;
    hue: string;
    size?: number;
}) {
    const { scheme } = useTheme();
    return <Icon size={size} color={softColors(colorOf(hue), scheme).fg} />;
}

/** The time left: green, and another tone when it runs out. */
export const TimeLeft = ({
    time,
    tone,
    testID,
}: {
    time: string;
    tone: PillTone;
    testID?: string;
}) => <Pill testID={testID} icon={Timer} tone={tone} label={time} />;

/**
 * The button of a question, over every screen: who asks with Ora's question
 * icon, what about and the time left. Above the tab bar; over a chat below
 * its title, away from the composer.
 */
export function AskButton({
    name,
    title,
    note,
    label,
    trailing,
    thread,
    up = 0,
    onPress,
    testID,
}: {
    /** The person in front; Ora alone without one. */
    name?: string;
    title: string;
    note: string;
    /** All of it in words, for screen readers. */
    label: string;
    trailing?: ReactNode;
    /** A conversation or a chat is open. */
    thread: boolean;
    /** Room for another button at the same place. */
    up?: number;
    onPress: () => void;
    testID: string;
}) {
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            onPress={onPress}
            style={({ pressed }) => ({
                position: 'absolute',
                right: spacing.md,
                maxWidth: '88%',
                ...(thread
                    ? { top: insets.top + 56 + up }
                    : { bottom: insets.bottom + 72 + up }),
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                minHeight: 52,
                paddingVertical: 6,
                paddingLeft: 8,
                paddingRight: trailing ? 10 : spacing.lg,
                borderRadius: 26,
                backgroundColor: colors.surfaceRaised,
                borderWidth: 0.5,
                borderColor: colors.border,
                elevation: 6,
                shadowColor: '#000',
                shadowOpacity: 0.16,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 4 },
                opacity: pressed ? 0.85 : 1,
            })}
        >
            {name ? (
                <View>
                    <Avatar name={name} size={36} />
                    <View
                        style={{ position: 'absolute', right: -5, bottom: -4 }}
                    >
                        <OraAsks size={22} />
                    </View>
                </View>
            ) : (
                <OraLive state="question" size={32} />
            )}
            <View style={{ flexShrink: 1, paddingLeft: name ? 4 : 0 }}>
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.4}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '600' },
                    ]}
                >
                    {title}
                </Text>
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.4}
                    style={[systemType.caption, { color: colors.textMuted }]}
                >
                    {note}
                </Text>
            </View>
            {trailing}
        </Pressable>
    );
}

const TONES = {
    /** What somebody else wrote. */
    theirs: ['sheetCard', 'text'],
    ours: ['primarySoft', 'onPrimarySoft'],
    /** An answer that came in. */
    answer: ['successSoft', 'onSuccessSoft'],
    /** A message that came in meanwhile. */
    fresh: ['warningSoft', 'onWarningSoft'],
} as const;

/**
 * Words in a chat's balloon, always plain text: ours at the end of the line,
 * everybody else's at its start with their picture.
 */
export function Words({
    text,
    tone,
    who,
    name,
    icon,
    badge,
    selectable,
    testID,
}: {
    text: string;
    tone: keyof typeof TONES;
    /** Who wrote it, for screen readers. */
    who?: string;
    /** Their picture in front of it. */
    name?: string;
    icon?: ReactNode;
    badge?: ReactNode;
    selectable?: boolean;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const [bg, fg] = TONES[tone];
    const ours = tone === 'ours';
    return (
        <View
            testID={testID}
            style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                justifyContent: ours ? 'flex-end' : 'flex-start',
                gap: spacing.sm,
            }}
        >
            {name ? <Avatar name={name} size={28} /> : null}
            <View
                style={{
                    flexShrink: 1,
                    maxWidth: '88%',
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: spacing.sm,
                    paddingHorizontal: spacing.md,
                    paddingVertical: 9,
                    borderRadius: 16,
                    borderBottomRightRadius: ours ? 5 : 16,
                    borderBottomLeftRadius: ours ? 16 : 5,
                    backgroundColor: colors[bg],
                }}
            >
                {icon}
                <Text
                    selectable={selectable}
                    accessibilityLabel={who ? `${who}: ${text}` : undefined}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.callout,
                        { color: colors[fg], flexShrink: 1 },
                    ]}
                >
                    {text}
                </Text>
                {badge}
            </View>
        </View>
    );
}

/** A link to the conversation something is about. */
export function AboutLink({
    label,
    name,
    onPress,
    testID,
}: {
    label: string;
    name: string;
    onPress: () => void;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="link"
            accessibilityLabel={label}
            hitSlop={touchSlop(34)}
            onPress={onPress}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: 'flex-start',
                maxWidth: '100%',
                gap: 6,
                minHeight: 34,
                paddingLeft: 5,
                paddingRight: 11,
                paddingVertical: 4,
                borderRadius: 17,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.sheetCard,
                opacity: pressed ? 0.7 : 1,
            })}
        >
            <Avatar name={name} size={24} />
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { color: colors.primary, fontWeight: '600', flexShrink: 1 },
                ]}
            >
                {label}
            </Text>
            <ArrowUpRight color={colors.primary} size={14} />
        </Pressable>
    );
}

/** A small icon and a muted line: a rule, a promise. */
export function IconNote({
    icon: Icon,
    children,
    testID,
}: {
    icon: LucideIcon;
    children: string;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            style={{ flexDirection: 'row', gap: spacing.sm, paddingRight: 4 }}
        >
            <View style={{ paddingTop: 2 }}>
                <Icon color={colors.textMuted} size={15} />
            </View>
            <Text
                testID={testID}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { color: colors.textMuted, flex: 1 },
                ]}
            >
                {children}
            </Text>
        </View>
    );
}

/** A tinted box: an icon or a picture, a heading and what belongs to it. */
export function TintBox({
    tone,
    leading,
    title,
    note,
    children,
    testID,
}: {
    tone: 'primary' | 'success' | 'warning' | 'danger';
    leading: ReactNode;
    title: string;
    note?: string;
    children?: ReactNode;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const fg =
        colors[
            (
                {
                    primary: 'onPrimarySoft',
                    success: 'onSuccessSoft',
                    warning: 'onWarningSoft',
                    danger: 'onDangerSoft',
                } as const
            )[tone]
        ];
    return (
        <View
            testID={testID}
            role={tone === 'danger' || tone === 'warning' ? 'alert' : undefined}
            style={{
                gap: spacing.sm,
                padding: spacing.md,
                borderRadius: 16,
                backgroundColor: colors[`${tone}Soft`],
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                }}
            >
                {leading}
                <View style={{ flex: 1, gap: 1 }}>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: fg, fontWeight: '600' },
                        ]}
                    >
                        {title}
                    </Text>
                    {note ? (
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[systemType.footnote, { color: fg }]}
                        >
                            {note}
                        </Text>
                    ) : null}
                </View>
            </View>
            {children}
        </View>
    );
}
