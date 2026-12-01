import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { useLayout } from '@/design/layout';
import { CampaignDetail } from '@/features/campaigns/campaign-detail';
import { CampaignsScreen } from '@/features/campaigns/campaigns-screen';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';

/** A campaign: its own screen on phones, the split view on tablets. */
export default function CampaignRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    if (split) return <CampaignsScreen initialId={id} />;
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/campaigns');
    return (
        <ModuleGate module="campaigns">
            <View style={{ flex: 1 }}>
                <OfflineBanner />
                <CampaignDetail id={id} onDeleted={back} header />
            </View>
        </ModuleGate>
    );
}
