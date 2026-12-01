import { Stack, useLocalSearchParams } from 'expo-router';

import { RunDetail } from '@/features/automations/run-detail';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';

/** One run of an automation, with its path on the canvas. */
export default function AutomationRunRoute() {
    const { runId } = useLocalSearchParams<{ runId: string }>();
    const t = useT();
    return (
        <ModuleGate module="automations">
            <Stack.Screen options={{ title: t('automations.runs.title') }} />
            <OfflineBanner />
            <RunDetail id={runId} />
        </ModuleGate>
    );
}
