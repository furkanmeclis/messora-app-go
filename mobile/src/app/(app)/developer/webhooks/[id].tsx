import { useLocalSearchParams } from 'expo-router';

import { WebhookScreen } from '@/features/developer/screens';

export default function WebhookRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    return <WebhookScreen id={id} />;
}
