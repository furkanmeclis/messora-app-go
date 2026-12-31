import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { ApiError, isNetworkError } from '@/api/errors';

/**
 * The message outbox. Everything typed in a conversation goes through it:
 * a message is shown at once (optimistically) and sent in the background,
 * in order per conversation. Offline, it waits for the connection; after
 * a temporary failure it retries with backoff; a refusal (4xx) stops and
 * waits for the person to retry or discard it. Each item has its own
 * idempotency key, so a retry after a lost answer never sends twice.
 */

export type OutboxMedia = {
    /** A copy of the file in the app's documents (survives restarts). */
    uri: string;
    filename: string;
    mimeType: string;
    kind: 'image' | 'video' | 'audio' | 'document';
    caption?: string;
    size?: number;
};

export type OutboxPayload =
    | {
          type: 'text';
          body: string;
          /** The quoted message's wamid (a swipe reply). */
          replyTo?: string;
      }
    | { type: 'media'; media: OutboxMedia; replyTo?: string }
    | {
          type: 'template';
          name: string;
          language: string;
          params?: Record<string, unknown>;
          /** What the bubble shows until the real message arrives. */
          preview: string;
      }
    | {
          /** A ready reply body (an offer: media from the library, text). */
          type: 'raw';
          body: Record<string, unknown>;
          preview: string;
      };

export type OutboxState = 'queued' | 'sending' | 'failed';

export type OutboxItem = {
    id: string;
    workspaceId: string;
    conversationId: string;
    /** The conversation's number (media uploads are per number). */
    phoneNumberId?: string;
    payload: OutboxPayload;
    /**
     * The newest message the writer saw: when somebody else wrote to the
     * customer after it, the server sends nothing (CONVERSATION_ADVANCED).
     */
    seen?: string;
    createdAt: string;
    state: OutboxState;
    attempts: number;
    /** Epoch ms before which no automatic retry happens. */
    nextAttemptAt: number;
    /** A refusal that retrying cannot fix: waits for the person. */
    blocked: boolean;
    error?: { code: string; message: string };
    /** Media already uploaded (a retry only sends the reply). */
    uploadedId?: string;
};

/** Automatic attempts before an item waits for the person. */
export const MAX_AUTO_ATTEMPTS = 6;

/** 2 s, 4 s, 8 s … up to a minute. */
export function backoff(attempts: number): number {
    return Math.min(60_000, 2_000 * 2 ** Math.max(0, attempts - 1));
}

export function enqueue(
    items: OutboxItem[],
    item: Omit<
        OutboxItem,
        | 'state'
        | 'attempts'
        | 'nextAttemptAt'
        | 'blocked'
        | 'error'
        | 'uploadedId'
    >,
): OutboxItem[] {
    return [
        ...items,
        {
            ...item,
            state: 'queued',
            attempts: 0,
            nextAttemptAt: 0,
            blocked: false,
        },
    ];
}

export function markSending(items: OutboxItem[], id: string): OutboxItem[] {
    return items.map((i) =>
        i.id === id ? { ...i, state: 'sending', attempts: i.attempts + 1 } : i,
    );
}

export function markSent(items: OutboxItem[], id: string): OutboxItem[] {
    return items.filter((i) => i.id !== id);
}

/** Refusals that cannot succeed later without a change by the person. */
export function isPermanent(err: unknown): boolean {
    return (
        err instanceof ApiError &&
        err.status >= 400 &&
        err.status < 500 &&
        err.status !== 408 &&
        err.status !== 429 &&
        // Signed out: the item stays and goes out after signing in again.
        err.status !== 401
    );
}

export function markFailed(
    items: OutboxItem[],
    id: string,
    err: unknown,
    now: number,
): OutboxItem[] {
    return items.map((i) => {
        if (i.id !== id) return i;
        const blocked = isPermanent(err) || i.attempts >= MAX_AUTO_ATTEMPTS;
        return {
            ...i,
            state: 'failed',
            blocked,
            nextAttemptAt:
                now + (isNetworkError(err) ? 0 : backoff(i.attempts)),
            error:
                err instanceof ApiError
                    ? { code: err.code, message: err.message }
                    : {
                          code: isNetworkError(err) ? 'network' : 'unknown',
                          message: err instanceof Error ? err.message : '',
                      },
        };
    });
}

/**
 * The person asked to try again (resets the automatic attempts). After
 * somebody else wrote to the customer that means "send anyway".
 */
export function retry(items: OutboxItem[], id: string): OutboxItem[] {
    return items.map((i) =>
        i.id === id
            ? {
                  ...i,
                  state: 'queued',
                  attempts: 0,
                  nextAttemptAt: 0,
                  blocked: false,
                  error: undefined,
                  // Only then: the same key goes with the same request.
                  seen:
                      i.error?.code === 'CONVERSATION_ADVANCED'
                          ? undefined
                          : i.seen,
              }
            : i,
    );
}

export function discard(items: OutboxItem[], id: string): OutboxItem[] {
    return items.filter((i) => i.id !== id);
}

/**
 * The next item to send for a workspace: the oldest one of a conversation
 * whose earlier items are all gone (messages keep their order), that is
 * not blocked and whose backoff has passed. One at a time.
 */
export function nextDue(
    items: OutboxItem[],
    workspaceId: string,
    now: number,
): OutboxItem | null {
    if (
        items.some(
            (i) => i.workspaceId === workspaceId && i.state === 'sending',
        )
    )
        return null;
    const seen = new Set<string>();
    const sorted = items
        .filter((i) => i.workspaceId === workspaceId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const i of sorted) {
        if (seen.has(i.conversationId)) continue;
        seen.add(i.conversationId);
        if (i.blocked) continue;
        if (i.nextAttemptAt > now) continue;
        return i;
    }
    return null;
}

/** Items in flight after a crash or a kill were never confirmed: resend. */
export function recover(items: OutboxItem[]): OutboxItem[] {
    return items.map((i) =>
        i.state === 'sending' ? { ...i, state: 'queued' } : i,
    );
}

export function parseOutbox(raw: string | null): OutboxItem[] {
    if (!raw) return [];
    try {
        const v = JSON.parse(raw) as unknown;
        if (!Array.isArray(v)) return [];
        return recover(
            v.filter(
                (i): i is OutboxItem =>
                    !!i &&
                    typeof i === 'object' &&
                    typeof (i as OutboxItem).id === 'string' &&
                    typeof (i as OutboxItem).conversationId === 'string' &&
                    typeof (i as OutboxItem).workspaceId === 'string' &&
                    !!(i as OutboxItem).payload,
            ),
        );
    } catch {
        return [];
    }
}

// ── The app's store ────────────────────────────────────────────────────

const STORAGE_KEY = 'messora.outbox.v1';

type Listener = () => void;

export class OutboxStore {
    private items: OutboxItem[] = [];
    private readonly listeners = new Set<Listener>();
    private loaded: Promise<void> | null = null;

    constructor(private readonly persist = true) {}

    load(): Promise<void> {
        this.loaded ??= (
            this.persist
                ? AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
                      // Items added before the load finished stay.
                      const stored = parseOutbox(raw);
                      const ids = new Set(this.items.map((i) => i.id));
                      this.items = [
                          ...stored.filter((i) => !ids.has(i.id)),
                          ...this.items,
                      ];
                      this.emit(false);
                  })
                : Promise.resolve()
        ).catch(() => undefined);
        return this.loaded;
    }

    get snapshot(): OutboxItem[] {
        return this.items;
    }

    update(fn: (items: OutboxItem[]) => OutboxItem[]) {
        const next = fn(this.items);
        if (next === this.items) return;
        this.items = next;
        this.emit(true);
    }

    subscribe = (fn: Listener) => {
        this.listeners.add(fn);
        return () => {
            this.listeners.delete(fn);
        };
    };

    private emit(save: boolean) {
        if (save && this.persist)
            AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(this.items)).catch(
                () => undefined,
            );
        this.listeners.forEach((fn) => fn());
    }
}

export const outbox = new OutboxStore();

/** Outbox items of a conversation, oldest first. */
export function useOutboxItems(
    workspaceId: string,
    conversationId: string,
): OutboxItem[] {
    const all = useSyncExternalStore(outbox.subscribe, () => outbox.snapshot);
    return all
        .filter(
            (i) =>
                i.workspaceId === workspaceId &&
                i.conversationId === conversationId,
        )
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
