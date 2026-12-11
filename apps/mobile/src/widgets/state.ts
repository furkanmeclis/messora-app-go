// What the widgets keep on this device: the privacy switch, whether the
// server was told about widgets, and what was last written (to skip writes
// that change nothing). Device-local, never on the server (WIDGETS.md §8).
// Read by the foreground app and the background push task alike.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'messora.widgets.v1';

export type WidgetStore = {
    /**
     * "Show names and messages in widgets". Unset until first known: then
     * it takes the value of the push previews setting (mobile_previews).
     */
    showContent?: boolean;
    /** The device was told widgets_enabled = this (per workspace id). */
    reported?: Record<string, boolean>;
    /** The workspace whose data the widgets show. */
    shownWorkspace?: string | null;
    /** The shown workspace's real data was written (a failed fetch keeps it). */
    shownHasData?: boolean;
    /** Content hash and time of the last write, per widget. */
    written?: Record<string, { hash: string; at: number }>;
};

export function parseWidgetStore(raw: string | null): WidgetStore {
    if (!raw) return {};
    try {
        const v = JSON.parse(raw) as WidgetStore;
        return v && typeof v === 'object' ? v : {};
    } catch {
        return {};
    }
}

export async function readWidgetStore(): Promise<WidgetStore> {
    return parseWidgetStore(await AsyncStorage.getItem(KEY).catch(() => null));
}

let queue: Promise<unknown> = Promise.resolve();

/** Read-modify-write, one at a time. */
export function updateWidgetStore(
    fn: (s: WidgetStore) => WidgetStore,
): Promise<WidgetStore> {
    const next = queue.then(async () => {
        const s = fn(await readWidgetStore());
        await AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(
            () => undefined,
        );
        return s;
    });
    queue = next.catch(() => undefined);
    return next;
}

/**
 * Whether the widgets showed data on this device. SDK 58 cannot list the
 * widgets on the home screen, so this stands for "widgets installed"
 * (WIDGETS.md §9): the server then sends widget_refresh pushes.
 */
export async function widgetsEnabled(): Promise<boolean> {
    const s = await readWidgetStore();
    return Object.values(s.reported ?? {}).some(Boolean);
}

/** A short, stable hash of a JSON value (skip unchanged writes). */
export function hashOf(value: unknown): string {
    const text = JSON.stringify(value) ?? '';
    let h1 = 0x811c9dc5;
    let h2 = 0;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
        h2 = (Math.imul(h2, 31) + c) >>> 0;
    }
    return `${h1.toString(36)}${h2.toString(36)}${text.length.toString(36)}`;
}
