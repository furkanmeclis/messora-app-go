import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    useAnimatedStyle,
    Easing,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { unwrap, type Schemas } from '@/api/client';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';
import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { contactLabel } from '@/features/contacts/label';
import { useT } from '@/i18n/i18n';
import { useRealtimeEvents } from '@/realtime/realtime';
import { Avatar } from '@/ui/avatar';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import { rowPreview } from './list-logic';

type Conversation = Schemas['Conversation'];

type Shown = {
    key: string;
    conversationId: string;
    name: string;
    text: string;
};

const VISIBLE_MS = 4000;

/** The id of the conversation on screen, from the route. */
export function openConversationId(pathname: string): string | null {
    const m = /^\/inbox\/([^/?#]+)$/.exec(pathname);
    return m && m[1] !== 'new' && m[1] !== 'info' ? m[1]! : null;
}

/**
 * WhatsApp's in-app banner: a new customer message in another conversation
 * slides down over the app (name, avatar, preview). A tap opens the
 * conversation; a swipe up or four seconds hide it. The thread on screen
 * never announces itself.
 */
export function InAppMessageBanner() {
    const t = useT();
    const router = useRouter();
    const pathname = usePathname();
    const insets = useSafeAreaInsets();
    const haptics = useHaptics();
    const { colors, radius, spacing } = useTheme();
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const [shown, setShown] = useState<Shown | null>(null);
    const [leaving, setLeaving] = useState(false);
    // p: 0 hidden → 1 shown (a short, calm ease, no bounce); drag: the
    // finger's upward pull while swiping it away.
    const p = useSharedValue(0);
    const drag = useSharedValue(0);
    const openRef = useRef<string | null>(null);
    useEffect(() => {
        openRef.current = openConversationId(pathname);
    }, [pathname]);

    const hide = useCallback(() => {
        p.set(withTiming(0, { duration: 200, easing: Easing.in(Easing.quad) }));
        setLeaving(true);
    }, [p]);

    const show = useCallback(
        (s: Shown) => {
            setLeaving(false);
            setShown(s);
            drag.set(0);
            p.set(
                withTiming(1, {
                    duration: 320,
                    easing: Easing.bezier(0.2, 0.8, 0.2, 1),
                }),
            );
            haptics.selection();
        },
        [haptics, p, drag],
    );
    // Four seconds on screen; a new message starts the count again.
    useEffect(() => {
        if (!shown || leaving) return;
        const id = setTimeout(hide, VISIBLE_MS);
        return () => clearTimeout(id);
    }, [shown, leaving, hide]);
    // Unmounted once the slide-out has finished.
    useEffect(() => {
        if (!leaving) return;
        const id = setTimeout(() => setShown(null), 240);
        return () => clearTimeout(id);
    }, [leaving]);

    useRealtimeEvents((_channel, e) => {
        if (e.type !== 'message.created' || e.direction !== 'inbound') return;
        const id =
            typeof e.conversation_id === 'string' ? e.conversation_id : null;
        if (!id || id === openRef.current) return;
        if (e.message_type === 'reaction' || e.message_type === 'system')
            return;
        void queryClient
            .fetchQuery({
                queryKey: qk.conversation(ws.id, id),
                staleTime: 0,
                queryFn: async () =>
                    (
                        await unwrap(
                            api.GET('/conversations/{conversationId}', {
                                params: { path: { conversationId: id } },
                            }),
                        )
                    ).data as Conversation,
            })
            .then((c) => {
                if (openRef.current === id) return;
                const name = contactLabel(t, c.contact);
                const preview = rowPreview(t, c.last_message);
                show({
                    key: `${id}:${String(e.message_id ?? Date.now())}`,
                    conversationId: id,
                    name,
                    text: preview.text,
                });
            })
            .catch(() => undefined);
    });

    const swipe = useMemo(
        () =>
            Gesture.Pan()
                .onUpdate((g) => {
                    drag.set(Math.min(0, g.translationY));
                })
                .onEnd((g) => {
                    if (g.translationY < -24 || g.velocityY < -400) hide();
                    else drag.set(withTiming(0, { duration: 180 }));
                })
                .runOnJS(true),
        [hide, drag],
    );

    const style = useAnimatedStyle(() => ({
        opacity: p.get(),
        transform: [
            { translateY: (1 - p.get()) * -14 + drag.get() },
            { scale: 0.97 + 0.03 * p.get() },
        ],
    }));

    if (!shown) return null;
    return (
        <GestureDetector gesture={swipe}>
            <Animated.View
                pointerEvents="box-none"
                style={[
                    {
                        position: 'absolute',
                        top: insets.top + spacing.xs,
                        left: spacing.sm,
                        right: spacing.sm,
                        zIndex: 1000,
                        alignItems: 'center',
                    },
                    style,
                ]}
            >
                <Pressable
                    testID="in-app-banner"
                    accessibilityRole="button"
                    accessibilityLabel={`${shown.name}: ${shown.text}`}
                    accessibilityHint={t('inbox.banner.open')}
                    onPress={() => {
                        hide();
                        router.push({
                            pathname: '/inbox/[id]',
                            params: { id: shown.conversationId },
                        });
                    }}
                    style={({ pressed }) => ({
                        width: '100%',
                        maxWidth: 520,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.md,
                        padding: spacing.md,
                        borderRadius: radius.xl + 6,
                        backgroundColor: colors.surfaceRaised,
                        borderWidth: 0.5,
                        borderColor: colors.border,
                        shadowColor: '#000',
                        shadowOpacity: 0.18,
                        shadowRadius: 18,
                        shadowOffset: { width: 0, height: 8 },
                        elevation: 8,
                        opacity: pressed ? 0.9 : 1,
                    })}
                >
                    <Avatar name={shown.name} size={40} />
                    <View style={{ flex: 1, gap: 1 }}>
                        <Text
                            numberOfLines={1}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.headline,
                                { color: colors.text },
                            ]}
                        >
                            {shown.name}
                        </Text>
                        <Text
                            numberOfLines={2}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.subhead,
                                { color: colors.textMuted },
                            ]}
                        >
                            {shown.text}
                        </Text>
                    </View>
                </Pressable>
            </Animated.View>
        </GestureDetector>
    );
}
