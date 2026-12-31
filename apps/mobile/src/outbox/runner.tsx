import { onlineManager, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';
import { noteMoment } from '@/review/review';

import {
    enqueue,
    markFailed,
    markSending,
    markSent,
    nextDue,
    outbox,
    type OutboxItem,
    type OutboxMedia,
    type OutboxPayload,
} from './outbox';
import { sendItem } from './send';

/**
 * Sends the active workspace's outbox: one item at a time, whenever the
 * device is online, the app is in the foreground and an item is due.
 */
export function OutboxRunner() {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const running = useRef(false);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        let stopped = false;
        const tick = async () => {
            if (stopped || running.current) return;
            if (
                !onlineManager.isOnline() ||
                AppState.currentState === 'background'
            )
                return;
            const item = nextDue(outbox.snapshot, ws.id, Date.now());
            if (!item) return schedule();
            running.current = true;
            outbox.update((items) => markSending(items, item.id));
            try {
                await sendItem(api, ws, item);
                outbox.update((items) => markSent(items, item.id));
                removeLocalCopy(item);
                void noteMoment('reply');
                void queryClient.invalidateQueries({
                    queryKey: qk.messages(ws.id, item.conversationId),
                });
                void queryClient.invalidateQueries({
                    queryKey: qk.conversations(ws.id),
                });
            } catch (err) {
                outbox.update((items) =>
                    markFailed(items, item.id, err, Date.now()),
                );
            } finally {
                running.current = false;
            }
            void tick();
        };
        // The earliest backoff that ends decides the next look.
        const schedule = () => {
            clearTimeout(timer);
            const waits = outbox.snapshot
                .filter((i) => i.workspaceId === ws.id && !i.blocked)
                .map((i) => i.nextAttemptAt - Date.now())
                .filter((ms) => ms > 0);
            if (waits.length > 0)
                timer = setTimeout(() => void tick(), Math.min(...waits) + 50);
        };
        void outbox.load().then(() => void tick());
        const unsub = outbox.subscribe(() => void tick());
        const unOnline = onlineManager.subscribe((online) => {
            if (online) void tick();
        });
        const app = AppState.addEventListener('change', (s) => {
            if (s === 'active') void tick();
        });
        return () => {
            stopped = true;
            clearTimeout(timer);
            unsub();
            unOnline();
            app.remove();
        };
    }, [api, ws, queryClient]);

    return null;
}

function removeLocalCopy(item: OutboxItem) {
    if (item.payload.type !== 'media') return;
    try {
        const f = new File(item.payload.media.uri);
        if (f.exists) f.delete();
    } catch {
        // A leftover copy in the outbox folder is harmless.
    }
}

/** Copies a picked file into the app's documents so it survives restarts. */
export function keepLocalCopy(media: OutboxMedia): OutboxMedia {
    try {
        const dir = new Directory(Paths.document, 'outbox');
        if (!dir.exists) dir.create({ intermediates: true });
        const src = new File(media.uri);
        const ext = media.filename.includes('.')
            ? media.filename.slice(media.filename.lastIndexOf('.'))
            : '';
        const dest = new File(dir, `${Crypto.randomUUID()}${ext}`);
        src.copy(dest);
        return { ...media, uri: dest.uri, size: media.size ?? src.size };
    } catch {
        return media;
    }
}

/** Queues a message of the active workspace (shown at once, sent soon). */
export function queueMessage(
    workspaceId: string,
    conversationId: string,
    payload: OutboxPayload,
    phoneNumberId?: string,
    seen?: string,
): OutboxItem['id'] {
    const id = `mob_${Crypto.randomUUID()}`;
    const p =
        payload.type === 'media'
            ? { ...payload, media: keepLocalCopy(payload.media) }
            : payload;
    outbox.update((items) =>
        enqueue(items, {
            id,
            workspaceId,
            conversationId,
            phoneNumberId,
            payload: p,
            seen,
            createdAt: new Date().toISOString(),
        }),
    );
    return id;
}
