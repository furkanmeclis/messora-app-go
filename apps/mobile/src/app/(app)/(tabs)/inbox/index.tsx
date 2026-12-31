import { useLocalSearchParams } from 'expo-router';

import { InboxScreen } from '@/features/inbox/inbox-screen';
import type { InboxChip } from '@/features/inbox/list-logic';

const FILTERS: readonly InboxChip[] = [
    'unread',
    'mine',
    'waitingHuman',
    'unassigned',
    'closing',
];

/**
 * The inbox; `?c=` selects a conversation beside the list on tablets,
 * `?filter=` opens with a chip (links from widgets and the panel).
 */
export default function Inbox() {
    const { c, filter } = useLocalSearchParams<{
        c?: string;
        filter?: string;
    }>();
    const chip = FILTERS.find((f) => f === filter);
    return (
        <InboxScreen
            initialId={typeof c === 'string' ? c : undefined}
            initialChip={chip}
        />
    );
}
