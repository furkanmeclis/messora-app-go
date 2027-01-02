import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import {
    BellOff,
    CircleHelp,
    Eye,
    FileSpreadsheet,
    FolderOpen,
    Megaphone,
    PencilLine,
    Reply,
    X,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApi, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { touchSlop } from '@/design/tokens';
import { OraLive } from '@/features/assistant/ora-icon';
import { HueBox } from '@/features/assistant/parts';
import { calm } from '@/features/feedback/logic';
import { useT } from '@/i18n/i18n';
import { Avatar } from '@/ui/avatar';
import {
    IconTap,
    MAX_FONT_SCALE,
    SheetButton,
    systemType,
    useToast,
} from '@/ui/kit';

import { useChangePersonal, useGreet } from './api';
import {
    firstName,
    greetingLines,
    wasAway,
    type GreetingItem,
    type GreetingLine,
} from './logic';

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

    const name = firstName(useMe().data?.user.name);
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
                        gap: spacing.md,
                    }}
                >
                    <OraLive
                        state={
                            lines.some((l) => l.kind === 'question')
                                ? 'question'
                                : lines.some((l) => l.kind === 'approval')
                                  ? 'approval'
                                  : 'news'
                        }
                        size={30}
                    />
                    <View style={{ flex: 1 }}>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.headline,
                                { color: colors.text },
                            ]}
                        >
                            {name
                                ? t('routines.greeting.titleName', { name })
                                : t('routines.greeting.title')}
                        </Text>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color: colors.textMuted },
                            ]}
                        >
                            {t('routines.greeting.total', {
                                count: lines.reduce((n, l) => n + l.count, 0),
                            })}
                        </Text>
                    </View>
                    <IconTap
                        testID="greeting-close"
                        icon={X}
                        label={t('common.close')}
                        onPress={close}
                    />
                </View>
                {lines.map((l, i) => (
                    <Line
                        key={l.kind}
                        line={l}
                        first={i === 0}
                        onPress={() => {
                            close();
                            router.push(l.href as never);
                        }}
                    />
                ))}
                <Pressable
                    testID="greeting-off"
                    role="button"
                    accessibilityLabel={t('routines.greeting.off')}
                    hitSlop={touchSlop(36)}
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
                    style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        alignSelf: 'center',
                        gap: 6,
                        minHeight: 36,
                        opacity: pressed ? 0.6 : 1,
                    })}
                >
                    <BellOff color={colors.textMuted} size={15} />
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted, fontWeight: '600' },
                        ]}
                    >
                        {t('routines.greeting.off')}
                    </Text>
                </Pressable>
            </View>
        </View>
    );
}

const OPEN_ICON = { question: Reply, approval: Eye, file: FolderOpen } as const;

/** One thing that waits: who or what it is, and the button that opens it. */
function Line({
    line: l,
    first,
    onPress,
}: {
    line: GreetingLine;
    first: boolean;
    onPress: () => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const act = t(`assistant.waiting.open.${l.kind}`);
    return (
        <View
            style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: 6,
            }}
        >
            {l.person ? (
                <Avatar name={l.person} size={42} />
            ) : (
                <HueBox
                    size={42}
                    {...(l.kind === 'question'
                        ? { icon: CircleHelp, hue: 'violet' }
                        : l.kind === 'file'
                          ? { icon: FileSpreadsheet, hue: 'teal' }
                          : l.campaign
                            ? { icon: Megaphone, hue: 'orange' }
                            : { icon: PencilLine, hue: 'orange' })}
                />
            )}
            <View style={{ flex: 1, minWidth: 120, gap: 1 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '600' },
                    ]}
                >
                    {l.title}
                </Text>
                {l.note ? (
                    <Text
                        numberOfLines={2}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {l.note}
                    </Text>
                ) : null}
            </View>
            <SheetButton
                testID={`greeting-${l.kind}`}
                plain={!first}
                size="card"
                fit
                style={{ alignSelf: 'center' }}
                icon={OPEN_ICON[l.kind]}
                label={act}
                accessibilityLabel={`${act}: ${l.title}`}
                onPress={onPress}
            />
        </View>
    );
}
