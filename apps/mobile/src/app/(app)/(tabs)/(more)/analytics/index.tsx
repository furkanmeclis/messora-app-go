import { useLocalSearchParams } from 'expo-router';

import { AnalyticsScreen } from '@/features/analytics/analytics-screen';

export default function Analytics() {
    const { campaign } = useLocalSearchParams<{ campaign?: string }>();
    return <AnalyticsScreen key={campaign ?? '-'} initialId={campaign} />;
}
