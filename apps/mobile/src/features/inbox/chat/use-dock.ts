import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import {
    KeyboardController,
    KeyboardEvents,
    useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/design/motion';

import { dockLift, panelHeight } from './dock-logic';

/** The last keyboard height, so the panel opens right the first time. */
const KEY = 'messora.chat.keyboard';
let known = 0;
const remember = (height: number) => {
    if (height < 150 || Math.abs(height - known) < 1) return;
    known = height;
    AsyncStorage.setItem(KEY, String(Math.round(height))).catch(
        () => undefined,
    );
};
AsyncStorage.getItem(KEY)
    .then((v) => {
        if (!known) known = Number(v) || 0;
    })
    .catch(() => undefined);

const MOVE = 240;
/** Enough for a change of `freeze` to reach the thread before the next. */
const SETTLE = 60;

export type Dock<Page extends string> = {
    /** The page the panel shows, or null when it is closed. */
    page: Page | null;
    expanded: boolean;
    height: number;
    /** Opens a page: in the keyboard's place, or `tall` over the thread. */
    open: (page: Page, opts?: { tall?: boolean }) => void;
    /** Another page of the open panel. */
    go: (page: Page, opts?: { tall?: boolean }) => void;
    expand: () => void;
    collapse: () => void;
    close: () => void;
    /** The composer's field got the focus: the keyboard takes over. */
    toKeyboard: () => void;
    /** For the thread's scroll view. */
    extra: SharedValue<number>;
    freeze: SharedValue<boolean>;
    /** 0 at the keyboard's height, 1 over the whole thread. */
    grow: SharedValue<number>;
    composerStyle: ReturnType<typeof useAnimatedStyle>;
};

/**
 * Keeps the composer, the thread and the attachment panel together.
 *
 * The thread follows the keyboard by itself (`KeyboardChatScrollView`).
 * For the panel it gets `extra` room instead, and while one takes over
 * from the other it is frozen, so it stands still:
 *
 * - keyboard → panel: freeze, give the same room as `extra`, let the
 *   keyboard go (the panel is already behind it), thaw.
 * - panel → keyboard: freeze, let the keyboard come up over the panel,
 *   thaw (its room is now the keyboard's), then take `extra` away frozen.
 * - fields inside the tall panel: the thread and the composer ignore that
 *   keyboard (`locked`).
 */
export function useDock<Page extends string>(bottom: number): Dock<Page> {
    const win = useWindowDimensions();
    const still = useReducedMotion();
    const [page, setPage] = useState<Page | null>(null);
    const [expanded, setExpanded] = useState(false);
    const [height, setHeight] = useState(() =>
        panelHeight(known, win.height, bottom),
    );
    const extra = useSharedValue(0);
    const freeze = useSharedValue(false);
    const locked = useSharedValue(false);
    const grow = useSharedValue(0);
    const keyboard = useReanimatedKeyboardAnimation();
    const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
    /** What the next keyboard event finishes. */
    const waiting = useRef<'hide' | 'show' | null>(null);
    const ms = still ? 0 : MOVE;

    const later = useCallback((fn: () => void, after: number) => {
        timers.current.push(setTimeout(fn, after));
    }, []);
    const cancel = useCallback(() => {
        for (const id of timers.current) clearTimeout(id);
        timers.current = [];
    }, []);
    useEffect(() => cancel, [cancel]);

    const thaw = useCallback(() => {
        waiting.current = null;
        freeze.set(false);
        locked.set(false);
    }, [freeze, locked]);

    /** The keyboard has taken the panel's place. */
    const handOver = useCallback(() => {
        waiting.current = null;
        cancel();
        locked.set(false);
        freeze.set(false);
        later(() => freeze.set(true), SETTLE);
        later(() => {
            extra.set(withTiming(0, { duration: 100 }));
            grow.set(0);
        }, SETTLE * 2);
        later(
            () => {
                freeze.set(false);
                setPage(null);
                setExpanded(false);
            },
            SETTLE * 3 + 100,
        );
    }, [cancel, later, extra, freeze, grow, locked]);

    useEffect(() => {
        const shown = KeyboardEvents.addListener('keyboardDidShow', (e) => {
            remember(e.height);
            if (waiting.current === 'show') handOver();
        });
        const hidden = KeyboardEvents.addListener('keyboardDidHide', () => {
            if (waiting.current === 'hide') later(thaw, SETTLE);
        });
        return () => {
            shown.remove();
            hidden.remove();
        };
    }, [handOver, later, thaw]);

    const lockTall = useCallback(() => {
        freeze.set(true);
        locked.set(true);
    }, [freeze, locked]);

    const expand = useCallback(() => {
        cancel();
        waiting.current = null;
        setExpanded(true);
        grow.set(withTiming(1, { duration: ms }));
        // The thread may still be taking its room for the panel.
        later(lockTall, ms + 20);
    }, [cancel, grow, later, lockTall, ms]);

    const open = useCallback(
        (next: Page, opts?: { tall?: boolean }) => {
            cancel();
            const up = KeyboardController.isVisible();
            if (up) remember(KeyboardController.state()?.height ?? 0);
            const h = panelHeight(known, win.height, bottom);
            setHeight(h);
            setPage(next);
            if (up) {
                freeze.set(true);
                extra.set(h - bottom);
                waiting.current = 'hide';
                void KeyboardController.dismiss();
                // In case the event never comes (a hardware keyboard).
                later(() => {
                    if (waiting.current === 'hide') thaw();
                }, 900);
            } else {
                thaw();
                extra.set(withTiming(h - bottom, { duration: ms }));
            }
            setExpanded(Boolean(opts?.tall));
            grow.set(withTiming(opts?.tall ? 1 : 0, { duration: ms }));
            if (opts?.tall)
                later(() => {
                    waiting.current = null;
                    lockTall();
                }, 420);
        },
        [
            cancel,
            win.height,
            bottom,
            extra,
            freeze,
            grow,
            later,
            lockTall,
            ms,
            thaw,
        ],
    );

    const collapse = useCallback(() => {
        cancel();
        const up = KeyboardController.isVisible();
        if (up) void KeyboardController.dismiss();
        grow.set(withTiming(0, { duration: ms }));
        setExpanded(false);
        // Frozen until the panel's own keyboard is gone.
        later(thaw, up ? 420 : SETTLE);
    }, [cancel, grow, later, ms, thaw]);

    const close = useCallback(() => {
        cancel();
        const up = KeyboardController.isVisible();
        if (up) void KeyboardController.dismiss();
        grow.set(withTiming(0, { duration: ms }));
        const down = () => {
            thaw();
            later(() => {
                extra.set(withTiming(0, { duration: ms }));
            }, SETTLE);
            later(() => {
                setPage(null);
                setExpanded(false);
            }, SETTLE + ms);
        };
        if (up) later(down, 320);
        else down();
    }, [cancel, extra, grow, later, ms, thaw]);

    const toKeyboard = useCallback(() => {
        if (!page) return;
        cancel();
        freeze.set(true);
        waiting.current = 'show';
        if (KeyboardController.isVisible()) handOver();
        // No keyboard on the screen (a hardware one): just close.
        else
            later(() => {
                if (waiting.current === 'show') close();
            }, 900);
    }, [page, cancel, close, freeze, handOver, later]);

    const go = useCallback(
        (next: Page, opts?: { tall?: boolean }) => {
            setPage(next);
            if (opts?.tall && !expanded) expand();
            else if (!opts?.tall && expanded) collapse();
        },
        [expanded, expand, collapse],
    );

    const composerStyle = useAnimatedStyle(() => ({
        transform: [
            {
                translateY: -dockLift(
                    locked.value ? 0 : -keyboard.height.value,
                    locked.value ? 0 : keyboard.progress.value,
                    extra.value,
                    bottom,
                ),
            },
        ],
    }));

    return useMemo(
        () => ({
            page,
            expanded,
            height,
            open,
            go,
            expand,
            collapse,
            close,
            toKeyboard,
            extra,
            freeze,
            grow,
            composerStyle,
        }),
        [
            page,
            expanded,
            height,
            open,
            go,
            expand,
            collapse,
            close,
            toKeyboard,
            extra,
            freeze,
            grow,
            composerStyle,
        ],
    );
}
