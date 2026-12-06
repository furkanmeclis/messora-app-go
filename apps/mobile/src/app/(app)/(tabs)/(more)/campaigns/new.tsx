import { Stack, useRouter } from 'expo-router';

import { useCan } from '@/api/use-api';
import { CampaignWizard } from '@/features/campaigns/wizard';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { StateView } from '@/ui/kit';

export default function NewCampaign() {
    const router = useRouter();
    const t = useT();
    const can = useCan();
    return (
        <ModuleGate module="campaigns">
            {can('campaigns.create') ? (
                <CampaignWizard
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
                        title={t('errors.FORBIDDEN')}
                        body={t('states.noAccess')}
                    />
                </>
            )}
        </ModuleGate>
    );
}
