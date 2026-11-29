import { useLocalSearchParams, useRouter } from 'expo-router';

import { useLayout } from '@/design/layout';
import { AutomationDetail } from '@/features/automations/automation-detail';
import { AutomationsScreen } from '@/features/automations/automations-screen';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner, Screen } from '@/ui';

/** An automation: its own screen on phones, the split view on tablets. */
export default function AutomationRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/automations');
    return (
        <ModuleGate module="automations">
            {split ? (
                <AutomationsScreen initialId={id} />
            ) : (
                <Screen
                    title={t('automations.title')}
                    onBack={back}
                    scroll={false}
                >
                    <OfflineBanner />
                    <AutomationDetail id={id} onDeleted={back} />
                </Screen>
            )}
        </ModuleGate>
    );
}
