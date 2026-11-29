import { useLocalSearchParams, useRouter } from 'expo-router';

import { useLayout } from '@/design/layout';
import { CampaignDetail } from '@/features/campaigns/campaign-detail';
import { CampaignsScreen } from '@/features/campaigns/campaigns-screen';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner, Screen } from '@/ui';

/** A campaign: its own screen on phones, the split view on tablets. */
export default function CampaignRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    if (split) return <CampaignsScreen initialId={id} />;
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/campaigns');
    return (
        <ModuleGate module="campaigns">
            <Screen title={t('campaigns.title')} onBack={back} scroll={false}>
                <OfflineBanner />
                <CampaignDetail id={id} onDeleted={back} />
            </Screen>
        </ModuleGate>
    );
}
