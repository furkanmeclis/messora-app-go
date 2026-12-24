'use client';

import {
    RESYNCED,
    useDebouncedRefresh,
    useRealtimeChannel,
    useRealtimeEvents,
} from '@/components/realtime';
import { isInboxChannel } from '@/lib/realtime-sync';
import { useInboxDepartments } from './departments-context';

/** One department's channel while the inbox is open. */
function DepartmentChannel({ id }: { id: string }) {
    useRealtimeChannel(`inbox:department:${id}`);
    return null;
}

/**
 * Keeps the inbox current: the list and the open thread re-render when a
 * conversation changes or a message arrives. Delivery ticks (message.status)
 * and reactions (message.updated) change only the thread they belong to.
 * The open thread's own channel is subscribed too: campaign messages
 * announce their ticks only there, so a campaign's read receipts never
 * reach the inbox channels.
 */
export function InboxRealtime({ selected }: { selected?: string }) {
    // A busy inbox changes all the time; every refresh reads the list and
    // the open chat again.
    const refresh = useDebouncedRefresh(500, 2500);
    const own = selected ? `conversation:${selected}` : undefined;
    useRealtimeChannel(own);
    useRealtimeEvents((channel, e) => {
        if (!isInboxChannel(channel) && channel !== own) return;
        switch (e.type) {
            case 'conversation.updated':
            case 'message.created':
            case RESYNCED:
                refresh();
                break;
            case 'message.status':
            // A reaction on a message of the thread arrived, changed or
            // was removed.
            case 'message.updated':
                if (selected && e.conversation_id === selected) refresh();
                break;
            // The open thread's AI state, handoffs, timeline and
            // automation runs (published on its own channel).
            case 'conversation.handoff':
            case 'conversation.activity':
            case 'automation.run.updated':
            case 'ai.status':
                if (selected && e.conversation_id === selected) refresh();
                break;
        }
    });
    // Departments mode: members follow their departments' channels
    // (read_all already has inbox:all).
    const departments = useInboxDepartments();
    if (!departments || departments.me.readAll) return null;
    return departments.me.departments.map((id) => (
        <DepartmentChannel key={id} id={id} />
    ));
}
