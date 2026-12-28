import { useCallback, useSyncExternalStore } from 'react';

const EVENT = 'messora:stored-flag';

function read(key: string, fallback: boolean): boolean {
    try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : raw === '1';
    } catch {
        return fallback; // storage unavailable
    }
}

/** A yes/no choice kept in this browser, shared by everything on the page. */
export function useStoredFlag(
    key: string,
    fallback: boolean,
): [boolean, (value: boolean) => void] {
    const value = useSyncExternalStore(
        subscribe,
        () => read(key, fallback),
        () => fallback,
    );
    const set = useCallback(
        (next: boolean) => {
            try {
                localStorage.setItem(key, next ? '1' : '0');
            } catch {
                // storage unavailable: nothing to keep
            }
            window.dispatchEvent(new Event(EVENT));
        },
        [key],
    );
    return [value, set];
}

function subscribe(onChange: () => void) {
    window.addEventListener(EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
        window.removeEventListener(EVENT, onChange);
        window.removeEventListener('storage', onChange);
    };
}

/** One of several choices kept in this browser, shared by the whole page. */
export function useStoredChoice<T extends string>(
    key: string,
    choices: readonly T[],
    fallback: T,
): [T, (value: T) => void] {
    const read = () => {
        try {
            const raw = localStorage.getItem(key);
            return choices.find((c) => c === raw) ?? fallback;
        } catch {
            return fallback; // storage unavailable
        }
    };
    const value = useSyncExternalStore(subscribe, read, () => fallback);
    const set = useCallback(
        (next: T) => {
            try {
                localStorage.setItem(key, next);
            } catch {
                // storage unavailable: nothing to keep
            }
            window.dispatchEvent(new Event(EVENT));
        },
        [key],
    );
    return [value, set];
}
