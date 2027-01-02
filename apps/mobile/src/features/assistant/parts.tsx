import { Eye, FolderOpen, Reply, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { IconBox, MAX_FONT_SCALE, SheetButton, systemType } from '@/ui/kit';

import { colorOf } from './look';
import { OraLive } from './ora-icon';

/** An icon in the soft box of a chat's, a job's or a choice's colour. */
export const HueBox = ({
    icon,
    hue,
    size = 40,
}: {
    icon: LucideIcon;
    /** A colour's name or hex (`colorOf`). */
    hue: string;
    size?: number;
}) => <IconBox icon={icon} color={colorOf(hue)} size={size} />;

/** A heading of a block, a count beside it and an action at its end. */
export function BlockTitle({
    title,
    count,
    children,
}: {
    title: string;
    count?: number;
    children?: ReactNode;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                minHeight: 32,
            }}
        >
            <Text
                role="heading"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.headline,
                    { color: colors.text, flexShrink: 1 },
                ]}
            >
                {title}
            </Text>
            {count !== undefined ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {count}
                </Text>
            ) : null}
            <View style={{ flex: 1 }} />
            {children}
        </View>
    );
}

const OPEN_ICON = { question: Reply, approval: Eye, done: FolderOpen };

/** Something waits for the member: Ora's icon, what it is, one button. */
export function WaitingCard({
    state = 'approval',
    title,
    body,
    action,
    onPress,
    testID,
}: {
    state?: keyof typeof OPEN_ICON;
    title: string;
    body?: string;
    action: string;
    onPress: () => void;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            testID={testID}
            style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: spacing.md,
                padding: spacing.md,
                borderRadius: 18,
                backgroundColor: colors.warningSoft,
            }}
        >
            <View
                style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.surface,
                }}
            >
                <OraLive state={state} size={26} />
            </View>
            <View style={{ flex: 1, minWidth: 130, gap: 1 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.bodyStrong, { color: colors.text }]}
                >
                    {title}
                </Text>
                {body ? (
                    <Text
                        numberOfLines={2}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.onWarningSoft },
                        ]}
                    >
                        {body}
                    </Text>
                ) : null}
            </View>
            <SheetButton
                size="card"
                fit
                style={{ alignSelf: 'center' }}
                icon={OPEN_ICON[state]}
                label={action}
                accessibilityLabel={[action, body].filter(Boolean).join(': ')}
                onPress={onPress}
                testID={testID ? `${testID}-open` : undefined}
            />
        </View>
    );
}
