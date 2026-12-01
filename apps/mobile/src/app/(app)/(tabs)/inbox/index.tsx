import { useLocalSearchParams } from 'expo-router';

import { InboxScreen } from '@/features/inbox/inbox-screen';

/** The inbox; `?c=` selects a conversation beside the list on tablets. */
export default function Inbox() {
    const { c } = useLocalSearchParams<{ c?: string }>();
    return <InboxScreen initialId={typeof c === 'string' ? c : undefined} />;
}
