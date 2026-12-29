import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';
import { KeyboardController } from 'react-native-keyboard-controller';

/** Longer than the keyboard takes to go; leaving never waits for more. */
const LONGEST_WAIT = 400;

/**
 * Closes the keyboard and resolves once it is gone. iOS only; elsewhere it
 * resolves at once.
 *
 * When React removes a native `Form` whose field is still active, UIKit closes
 * the keyboard in the middle of the list's own update and throws, which ends
 * the app. This asks the active field itself, through UIKit; blurring through
 * SwiftUI's focus state (what Expo UI does on unmount) comes too late.
 */
export async function closeKeyboard(): Promise<void> {
    if (Platform.OS !== 'ios') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
        KeyboardController.dismiss({ animated: false }),
        new Promise<void>((resolve) => {
            timer = setTimeout(resolve, LONGEST_WAIT);
        }),
    ]);
    clearTimeout(timer);
}

/**
 * Leaves a screen with a native form that has text fields (Cancel, saved):
 * the keyboard goes first, then `go` runs, once however often it is tapped.
 */
export function useLeaveForm() {
    const leaving = useRef(false);
    return useCallback(async (go: () => void) => {
        if (leaving.current) return;
        leaving.current = true;
        try {
            await closeKeyboard();
            go();
        } finally {
            leaving.current = false;
        }
    }, []);
}
