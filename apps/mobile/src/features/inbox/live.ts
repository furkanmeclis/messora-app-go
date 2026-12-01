import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';
import {
    RESYNCED,
    useRealtimeChannel,
    useRealtimeEvents,
} from '@/realtime/realtime';
import { isInboxChannel } from '@/realtime/sync';

/** Runs fn at most once per `ms`, after the last call. */
export function debounce(fn: () => void, ms: number) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
        clearTimeout(timer);
        timer = setTimeout(fn, ms);
    };
    run.cancel = () => clearTimeout(timer);
    return run;
}

/**
 * What an inbox event changes in the cache (the panel's InboxRealtime):
 * conversation and message events refresh the lists and that thread,
 * delivery ticks and reaction changes (`message.updated`) only the
 * thread, AI and handoff events its header.
 */
export function inboxEffects(
    type: string,
    conversationId: string | undefined,
): ('lists' | 'thread' | 'conversation' | 'events')[] {
    switch (type) {
        case 'conversation.updated':
            return conversationId
                ? ['lists', 'conversation', 'events']
                : ['lists'];
        case 'message.created':
            return conversationId
                ? ['lists', 'thread', 'conversation']
                : ['lists'];
        case 'message.status':
        // Something visible on a message changed (changed: reactions).
        case 'message.updated':
            return conversationId ? ['thread'] : [];
        case 'conversation.handoff':
        case 'conversation.activity':
        case 'automation.run.updated':
        case 'ai.status':
            return conversationId ? ['conversation', 'events'] : [];
        case RESYNCED:
            return ['lists'];
        default:
            return [];
    }
}

/**
 * Keeps the inbox current from realtime events, for the whole shell (so
 * lists and badges are fresh when the person comes back to the tab).
 * Only queries someone is looking at refetch; the rest become stale.
 */
export function useInboxLive() {
    const { ws } = useApi();
    const queryClient = useQueryClient();
    const lists = useMemo(
        () =>
            debounce(
                () =>
                    void queryClient.invalidateQueries({
                        queryKey: qk.conversations(ws.id),
                    }),
                400,
            ),
        [queryClient, ws.id],
    );
    useEffect(() => () => lists.cancel(), [lists]);
    useRealtimeEvents((channel, e) => {
        if (!isInboxChannel(channel) && !channel.startsWith('conversation:'))
            return;
        const id =
            typeof e.conversation_id === 'string'
                ? e.conversation_id
                : channel.startsWith('conversation:')
                  ? channel.slice('conversation:'.length)
                  : undefined;
        for (const effect of inboxEffects(e.type, id)) {
            if (effect === 'lists') lists();
            else if (!id) continue;
            else if (effect === 'thread')
                void queryClient.invalidateQueries({
                    queryKey: qk.messages(ws.id, id),
                });
            else if (effect === 'conversation')
                void queryClient.invalidateQueries({
                    queryKey: qk.conversation(ws.id, id),
                    exact: true,
                });
            else
                void queryClient.invalidateQueries({
                    queryKey: qk.events(ws.id, id),
                });
        }
    });
}

/**
 * The open thread's own channel: campaign messages announce their ticks
 * only there, so read receipts of campaigns never reach the inbox channels.
 */
export function useConversationChannel(id: string | undefined) {
    useRealtimeChannel(id ? `conversation:${id}` : undefined);
}

/** Mounted once in the shell. */
export function InboxLive() {
    useInboxLive();
    return null;
}
