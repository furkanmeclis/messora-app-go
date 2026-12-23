/**
 * Values read from the API, kept per key for a while and, after that, as
 * the last known answer for when the API cannot be reached.
 *
 * The entries live on globalThis: the production server loads this module
 * once for the pages and once for the route handlers, and what a route
 * handler invalidates must be gone for the pages too.
 */
type Entry = { value: unknown; expires: number };

export class LastKnown<T> {
    private readonly entries: Map<string, Entry>;
    private readonly max: number;

    constructor(name: string, max = 1_000) {
        const store = globalThis as typeof globalThis & {
            __messoraLastKnown?: Record<string, Map<string, Entry>>;
        };
        store.__messoraLastKnown ??= {};
        this.entries = store.__messoraLastKnown[name] ??= new Map();
        this.max = max;
    }

    /** The value while it is fresh. */
    fresh(key: string, now = Date.now()): T | undefined {
        const hit = this.entries.get(key);
        return hit && hit.expires > now ? (hit.value as T) : undefined;
    }

    /** The value however old it is. */
    known(key: string): T | undefined {
        return this.entries.get(key)?.value as T | undefined;
    }

    set(key: string, value: T, ttlMs: number, now = Date.now()) {
        this.entries.delete(key);
        // The oldest entry makes room (a Map keeps insertion order).
        if (this.entries.size >= this.max) {
            const oldest = this.entries.keys().next().value;
            if (oldest !== undefined) this.entries.delete(oldest);
        }
        this.entries.set(key, { value, expires: now + ttlMs });
    }

    /** Nothing is fresh any more; the last known values stay. */
    expire() {
        for (const e of this.entries.values()) e.expires = 0;
    }
}
