import { useLocalSearchParams } from 'expo-router';

import { NewConversation } from '@/features/inbox/new-conversation';

export default function New() {
    const { contact } = useLocalSearchParams<{ contact?: string }>();
    return <NewConversation contactId={contact} />;
}
