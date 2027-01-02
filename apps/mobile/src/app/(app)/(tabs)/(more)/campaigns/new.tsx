import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Lock } from 'lucide-react-native';

import { useCan } from '@/api/use-api';
import { CampaignWizard } from '@/features/campaigns/wizard';
import { useOffer, useOfferTemplates } from '@/features/offers/api';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { StateView } from '@/ui/kit';

export default function NewCampaign() {
    const router = useRouter();
    const t = useT();
    const can = useCan();
    // "Start a campaign" on an offer: its name, template and the offer.
    const { offer: offerId } = useLocalSearchParams<{ offer?: string }>();
    const offer = useOffer(offerId);
    const templates = useOfferTemplates(Boolean(offerId));
    const loading =
        Boolean(offerId) && (offer.isPending || templates.isPending);
    const template = templates.data?.find(
        (x) => x.id === offer.data?.template_id && x.status === 'APPROVED',
    );
    return (
        <ModuleGate module="campaigns">
            {loading ? (
                <>
                    <Stack.Screen
                        options={{ title: t('campaigns.wizard.title') }}
                    />
                    <StateView kind="loading" />
                </>
            ) : can('campaigns.create') ? (
                <CampaignWizard
                    initial={
                        offer.data && offer.data.status !== 'expired'
                            ? {
                                  name: offer.data.title,
                                  offer: offer.data,
                                  ...(template ? { template } : {}),
                              }
                            : undefined
                    }
                    onDone={(c) =>
                        router.replace(`/campaigns/${c.id}` as never)
                    }
                    onCancel={() =>
                        router.canGoBack()
                            ? router.back()
                            : router.replace('/campaigns')
                    }
                />
            ) : (
                <>
                    <Stack.Screen
                        options={{ title: t('campaigns.wizard.title') }}
                    />
                    <StateView
                        kind="empty"
                        icon={Lock}
                        title={t('errors.FORBIDDEN')}
                        body={t('states.noAccess')}
                    />
                </>
            )}
        </ModuleGate>
    );
}
