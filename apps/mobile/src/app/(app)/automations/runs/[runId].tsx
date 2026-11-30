import { useLocalSearchParams, useRouter } from 'expo-router';

import { RunDetail } from '@/features/automations/run-detail';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner, Screen } from '@/ui';

/** One run of an automation, with its path on the canvas. */
export default function AutomationRunRoute() {
    const { runId } = useLocalSearchParams<{ runId: string }>();
    const router = useRouter();
    const t = useT();
    return (
        <ModuleGate module="automations">
            <Screen
                title={t('automations.runs.title')}
                onBack={() =>
                    router.canGoBack()
                        ? router.back()
                        : router.replace('/automations')
                }
                scroll={false}
            >
                <OfflineBanner />
                <RunDetail id={runId} />
            </Screen>
        </ModuleGate>
    );
}
