import { useLocalSearchParams } from 'expo-router';

import { SupportScreen } from '@/features/support/support-screen';

/** Support; `?c=` selects a ticket beside the list on tablets. */
export default function SupportRoute() {
    const { c } = useLocalSearchParams<{ c?: string }>();
    return <SupportScreen initialId={typeof c === 'string' ? c : undefined} />;
}
