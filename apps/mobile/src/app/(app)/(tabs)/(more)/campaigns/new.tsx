import { useRouter } from 'expo-router';

import { useCan } from '@/api/use-api';
import { CampaignWizard } from '@/features/campaigns/wizard';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { EmptyState, Screen } from '@/ui';

export default function NewCampaign() {
    const router = useRouter();
    const t = useT();
    const can = useCan();
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/campaigns');
    return (
        <ModuleGate module="campaigns">
            <Screen
                title={t('campaigns.wizard.title')}
                onBack={back}
                scroll={false}
            >
                {can('campaigns.create') ? (
                    <CampaignWizard
                        onDone={(c) =>
                            router.replace(`/campaigns/${c.id}` as never)
                        }
                    />
                ) : (
                    <EmptyState
                        title={t('errors.FORBIDDEN')}
                        body={t('states.noAccess')}
                    />
                )}
            </Screen>
        </ModuleGate>
    );
}
