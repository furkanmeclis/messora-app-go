// What a member sent whose arrival is not confirmed: the connection dropped
// before the answer came, or the page was closed. Each entry keeps the
// Idempotency-Key it went out with, so trying it again never sends it twice,
// also when the server had received it. In the browser tab, like the drafts
// (reply-drafts.ts), and gone once the server has answered.

export type Unsent<T> = {
    key: string;
    /** What was sent, exactly: the server refuses the key with another body. */
    content: T;
    at: number;
};

const PREFIX = 'unsent:';
/** The server knows a key for 24 hours; after that it would send again. */
const KEPT_MS = 23 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
/** On their way now: not unsent yet. */
const underway = new Set<string>();
/** Stands in for a blocked or full storage, until the page is left. */
const memory = new Map<string, string>();

function read(name: string): string | null {
    try {
        return memory.get(name) ?? window.sessionStorage.getItem(name);
    } catch {
        return null;
    }
}

function write(name: string, value: string | null) {
    memory.delete(name);
    try {
        if (value === null) window.sessionStorage.removeItem(name);
        else window.sessionStorage.setItem(name, value);
    } catch {
        if (value !== null) memory.set(name, value);
    }
}

function entries<T>(scope: string): Unsent<T>[] {
    const raw = read(PREFIX + scope);
    if (!raw) return [];
    try {
        const all = JSON.parse(raw) as Unsent<T>[];
        return all.filter((u) => Date.now() - u.at < KEPT_MS);
    } catch {
        return [];
    }
}

function save<T>(scope: string, list: Unsent<T>[]) {
    write(PREFIX + scope, list.length > 0 ? JSON.stringify(list) : null);
    listeners.forEach((l) => l());
}

/**
 * Notes content as on its way and returns its entry: the one of the first
 * attempt when the same content is unconfirmed, else one with a new key.
 * identity is the part that makes two contents the same message.
 */
export function beginSend<T>(
    scope: string,
    content: T,
    newKey: () => string,
    identity: (content: T) => unknown = (c) => c,
): Unsent<T> {
    const list = entries<T>(scope);
    const same = JSON.stringify(content);
    const id = JSON.stringify(identity(content));
    let entry = list.find((u) => JSON.stringify(identity(u.content)) === id);
    if (!entry) {
        // As it will be read back, so that a retry has the same body.
        entry = { key: newKey(), content: JSON.parse(same), at: Date.now() };
        list.push(entry);
    }
    underway.add(entry.key);
    save(scope, list);
    return entry;
}

/** The attempt is over; without an answer of the server the entry stays. */
export function endSend(scope: string, key: string, answered: boolean) {
    underway.delete(key);
    save(
        scope,
        entries(scope).filter((u) => !answered || u.key !== key),
    );
}

/** The unconfirmed entries that are not on their way, as one string. */
export function unsentSnapshot(scope: string): string {
    const list = entries(scope).filter((u) => !underway.has(u.key));
    return list.length > 0 ? JSON.stringify(list) : '';
}

export function onUnsent(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** Codes of an answer that leaves open whether the server did it. */
const UNCONFIRMED = new Set([
    'NOT_DELIVERED',
    'API_UNREACHABLE',
    'UNEXPECTED_RESPONSE',
    'IDEMPOTENCY_IN_PROGRESS',
]);

export function isAnswered(r: { ok: boolean; code?: string }): boolean {
    return r.ok || !UNCONFIRMED.has(r.code ?? '');
}
