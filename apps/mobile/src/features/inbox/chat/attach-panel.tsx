import {
    Camera,
    ChevronDown,
    ChevronLeft,
    ChevronUp,
    FileText,
    Gift,
    Images,
    LayoutTemplate,
    Library,
    StickyNote,
    Users,
    Zap,
    type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useMemo, type ReactNode } from 'react';
import {
    BackHandler,
    Pressable,
    ScrollView,
    Text,
    useWindowDimensions,
    View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useKeyboardState } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { systemType } from '@/ui/kit';

import { gridColumns } from './dock-logic';
import type { Dock } from './use-dock';

/** The panel's pages; `grid` is the first one. */
export type PanelPage = 'grid' | 'templates' | 'quick' | 'offers' | 'handoff';

/**
 * The panel under the composer: as tall as the keyboard it replaces, or
 * over the whole thread for long lists and forms. Plain React Native in
 * the screen itself, so nothing slides over the chat.
 */
export function AttachPanel({
    dock,
    bottom,
    available,
    children,
}: {
    dock: Dock<PanelPage>;
    bottom: number;
    /** The height of the chat below its header. */
    available: number;
    children: ReactNode;
}) {
    const { colors } = useTheme();
    const keyboard = useKeyboardState((s) => (s.isVisible ? s.height : 0));
    const { extra, grow, height } = dock;
    const tall = Math.max(height, available);
    const style = useAnimatedStyle(() => ({
        height: height + (tall - height) * grow.value,
        transform: [{ translateY: Math.max(0, height - bottom - extra.value) }],
    }));
    if (!dock.page) return null;
    return (
        <Animated.View
            testID="attach-panel"
            accessibilityViewIsModal={dock.expanded}
            style={[
                {
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    overflow: 'hidden',
                    backgroundColor: colors.sheet,
                    borderTopWidth: 0.5,
                    borderTopColor: colors.border,
                },
                style,
            ]}
        >
            <View
                style={{
                    flex: 1,
                    paddingBottom: dock.expanded
                        ? Math.max(bottom, keyboard)
                        : bottom,
                }}
            >
                {children}
            </View>
        </Animated.View>
    );
}

/** A page's head: back, its name, and the grip that makes it tall. */
export function PanelHeader({
    dock,
    title,
    subtitle,
    onBack,
    fixed,
    right,
}: {
    dock: Dock<PanelPage>;
    title: string;
    subtitle?: string;
    onBack: () => void;
    /** A form that is always tall. */
    fixed?: boolean;
    right?: ReactNode;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    useBack(onBack);
    const { expanded, expand, collapse, close } = dock;
    // Pull the head up for more room, down to make it small or close it.
    const pull = useMemo(
        () =>
            Gesture.Pan()
                .activeOffsetY([-12, 12])
                .onEnd((e) => {
                    if (e.translationY < -30 && !expanded) expand();
                    else if (e.translationY > 30) {
                        if (expanded && !fixed) collapse();
                        else close();
                    }
                })
                .runOnJS(true),
        [expanded, expand, collapse, close, fixed],
    );
    const Chevron = expanded ? ChevronDown : ChevronUp;
    return (
        <GestureDetector gesture={pull}>
            <View style={{ paddingBottom: spacing.xs }}>
                <View
                    style={{
                        alignSelf: 'center',
                        width: 36,
                        height: 5,
                        borderRadius: 3,
                        marginTop: 6,
                        backgroundColor: colors.fieldBorder,
                    }}
                />
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        minHeight: 44,
                        paddingHorizontal: spacing.sm,
                    }}
                >
                    <HeadButton
                        testID="panel-back"
                        icon={ChevronLeft}
                        label={t('common.back')}
                        onPress={onBack}
                    />
                    <View style={{ flex: 1, alignItems: 'center' }}>
                        <Text
                            role="heading"
                            numberOfLines={1}
                            maxFontSizeMultiplier={1.4}
                            style={[
                                systemType.headline,
                                { color: colors.text },
                            ]}
                        >
                            {title}
                        </Text>
                        {subtitle ? (
                            <Text
                                numberOfLines={1}
                                maxFontSizeMultiplier={1.4}
                                style={[
                                    systemType.caption,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {subtitle}
                            </Text>
                        ) : null}
                    </View>
                    {right}
                    {fixed ? (
                        right ? null : (
                            <View style={{ width: 44 }} />
                        )
                    ) : (
                        <HeadButton
                            testID="panel-size"
                            icon={Chevron}
                            label={
                                expanded
                                    ? t('inbox.attach.smaller')
                                    : t('inbox.attach.larger')
                            }
                            onPress={expanded ? collapse : expand}
                        />
                    )}
                </View>
            </View>
        </GestureDetector>
    );
}

export function HeadButton({
    icon: Icon,
    label,
    onPress,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    onPress: () => void;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            onPress={onPress}
            style={({ pressed }) => ({
                width: 44,
                height: 44,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.5 : 1,
            })}
        >
            <Icon color={colors.primary} size={22} />
        </Pressable>
    );
}

/** Android's back goes one page back, then closes the panel. */
export function useBack(onBack: () => void) {
    useEffect(() => {
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            onBack();
            return true;
        });
        return () => sub.remove();
    }, [onBack]);
}

export type AttachChoice =
    | 'photos'
    | 'camera'
    | 'document'
    | 'library'
    | 'templates'
    | 'quick'
    | 'offers'
    | 'handoff'
    | 'note';

const CHOICES: {
    id: AttachChoice;
    icon: LucideIcon;
    /** White on these, in both themes (4.5:1). */
    color: string;
}[] = [
    { id: 'photos', icon: Images, color: '#2563C9' },
    { id: 'camera', icon: Camera, color: '#C02660' },
    { id: 'document', icon: FileText, color: '#6D45C9' },
    { id: 'library', icon: Library, color: '#0F766E' },
    { id: 'templates', icon: LayoutTemplate, color: '#3B4CCA' },
    { id: 'quick', icon: Zap, color: '#A35200' },
    { id: 'offers', icon: Gift, color: '#B4311F' },
    { id: 'handoff', icon: Users, color: '#1F6F43' },
    { id: 'note', icon: StickyNote, color: '#8A5A00' },
];

/** The first page: what can be sent or done, as round icons. */
export function AttachGrid({
    dock,
    can,
    onPick,
}: {
    dock: Dock<PanelPage>;
    /** Choices the member may not use are not shown. */
    can: (id: AttachChoice) => boolean;
    onPick: (id: AttachChoice) => void;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const win = useWindowDimensions();
    useBack(dock.close);
    const columns = gridColumns(win.width, win.fontScale);
    return (
        <ScrollView
            testID="attach-grid"
            accessibilityLabel={t('inbox.attach.title')}
            contentContainerStyle={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                paddingHorizontal: spacing.sm,
                paddingTop: spacing.lg,
                paddingBottom: spacing.sm,
                rowGap: spacing.lg,
                width: '100%',
                maxWidth: 640,
                alignSelf: 'center',
            }}
        >
            {CHOICES.filter((c) => can(c.id)).map(
                ({ id, icon: Icon, color }) => (
                    <Pressable
                        key={id}
                        testID={`attach-${id}`}
                        role="button"
                        accessibilityLabel={t(`inbox.attach.${id}`)}
                        onPress={() => onPick(id)}
                        style={({ pressed }) => ({
                            width: `${100 / columns}%`,
                            alignItems: 'center',
                            gap: 6,
                            paddingHorizontal: 4,
                            opacity: pressed ? 0.6 : 1,
                        })}
                    >
                        <View
                            style={{
                                width: 56,
                                height: 56,
                                borderRadius: 28,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: color,
                            }}
                        >
                            <Icon color="#FFFFFF" size={24} />
                        </View>
                        <Text
                            numberOfLines={2}
                            maxFontSizeMultiplier={1.5}
                            style={[
                                systemType.caption,
                                { color: colors.text, textAlign: 'center' },
                            ]}
                        >
                            {t(`inbox.attach.${id}`)}
                        </Text>
                    </Pressable>
                ),
            )}
        </ScrollView>
    );
}
