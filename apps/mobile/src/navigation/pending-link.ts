import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * A link that waits for a sign-in (docs/DEEP_LINKS.md): kept in memory and
 * in storage, so a cold start during the sign-in keeps it, for at most ten
 * minutes. Taking it removes it.
 */
const KEY = 'messora.pending-link.v1';
const TTL = 10 * 60 * 1000;

type Stored = { url: string; at: number };

let memory: Stored | null = null;

export async function keepPendingLink(url: string, now = Date.now()) {
    memory = { url, at: now };
    await AsyncStorage.setItem(KEY, JSON.stringify(memory)).catch(
        () => undefined,
    );
}

export async function takePendingLink(
    now = Date.now(),
): Promise<string | null> {
    let stored = memory;
    memory = null;
    if (!stored) {
        try {
            const raw = await AsyncStorage.getItem(KEY);
            stored = raw ? (JSON.parse(raw) as Stored) : null;
        } catch {
            stored = null;
        }
    }
    await AsyncStorage.removeItem(KEY).catch(() => undefined);
    if (!stored || typeof stored.url !== 'string') return null;
    return now - stored.at <= TTL ? stored.url : null;
}
