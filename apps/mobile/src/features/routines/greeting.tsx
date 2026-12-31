import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import { ChevronRight, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { OraMono } from '@/features/assistant/ora-icon';
import { calm } from '@/features/feedback/logic';
import { useT } from '@/i18n/i18n';
import {
    IconTap,
    MAX_FONT_SCALE,
    SheetButton,
    systemType,
    useToast,
} from '@/ui/kit';

import { useChangePersonal, useGreet } from './api';
import { greetingLines, wasAway, type GreetingItem } from './logic';

/** When the workspace was last in front of its member. */
export const lastActiveKey = (ws: string) => `messora.last-active.v1:${ws}`;

/** The tab bar the card stays above. */
const TAB_BAR = 64;

/**
 * What is open, after a break of half an hour: a small card that takes no
 * focus and waits for a screen where nobody is writing. The server decides
 * whether the member wants it and what they heard today already.
 */
export function Greeting() {
    const t = useT();
    const toast = useToast();
    const router = useRouter();
    const path = usePathname();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    const { ws } = useApi();
    const greet = useGreet();
    const personal = useChangePersonal();
    const [items, setItems] = useState<GreetingItem[]>([]);

    const ask = useRef(greet);
    useEffect(() => {
        ask.current = greet;
    });
    useEffect(() => {
        const key = lastActiveKey(ws.id);
        let alive = true;
        const seen = () =>
            AsyncStorage.setItem(key, String(Date.now())).catch(
                () => undefined,
            );
        const back = async () => {
            const raw = await AsyncStorage.getItem(key).catch(() => null);
            const last = raw === null ? NaN : Number(raw);
            await seen();
            if (
                !alive ||
                !wasAway(Number.isFinite(last) ? last : null, Date.now())
            )
                return;
            const open = await ask.current();
            if (alive && open.length > 0) setItems(open);
        };
        // iOS says "inactive" before "background" and on the way back.
        let front = AppState.currentState === 'active';
        if (front) void back();
        const sub = AppState.addEventListener('change', (s) => {
            const now = s === 'active';
            if (now === front) return;
            front = now;
            void (now ? back() : seen());
        });
        return () => {
            alive = false;
            sub.remove();
        };
    }, [ws.id]);

    const lines = greetingLines(t, items);
    if (lines.length === 0 || !calm(path)) return null;
    const close = () => setItems([]);
    return (
        <View
            pointerEvents="box-none"
            style={{
                position: 'absolute',
                left: spacing.lg,
                right: spacing.lg,
                bottom: insets.bottom + TAB_BAR,
                alignItems: 'center',
            }}
        >
            <View
                testID="greeting"
                accessibilityLiveRegion="polite"
                style={{
                    width: '100%',
                    maxWidth: 420,
                    padding: spacing.lg,
                    gap: spacing.sm,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    boxShadow: '0 6px 20px rgba(0,0,0,0.18)',
                }}
            >
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                    }}
                >
                    <OraMono size={22} color={colors.primary} />
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.headline,
                            { color: colors.text, flex: 1 },
                        ]}
                    >
                        {t('routines.greeting.title')}
                    </Text>
                    <IconTap
                        testID="greeting-close"
                        icon={X}
                        label={t('common.close')}
                        onPress={close}
                    />
                </View>
                {lines.map((l) => (
                    <Pressable
                        key={l.kind}
                        testID={`greeting-${l.kind}`}
                        accessibilityRole="button"
                        onPress={() => {
                            close();
                            router.push(l.href as never);
                        }}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            minHeight: 44,
                            gap: spacing.sm,
                        }}
                    >
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.body,
                                { color: colors.text, flex: 1 },
                            ]}
                        >
                            {l.text}
                        </Text>
                        <ChevronRight color={colors.textMuted} size={16} />
                    </Pressable>
                ))}
                <SheetButton
                    plain
                    testID="greeting-off"
                    label={t('routines.greeting.off')}
                    onPress={() => {
                        close();
                        personal.mutate(
                            { do: 'set', body: { greeting: false } },
                            {
                                onSuccess: () =>
                                    toast.show(t('routines.greeting.offDone')),
                            },
                        );
                    }}
                />
            </View>
        </View>
    );
}
