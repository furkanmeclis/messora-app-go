import { Stack } from 'expo-router';

import { PresetList } from '@/features/automations/presets';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

/** The ready automations: the Market's shelf of automation packs. */
export default function AutomationPresetsRoute() {
    const t = useT();
    return (
        <ErrorBoundary>
            <ModuleGate module="market">
                <Stack.Screen
                    options={{ title: t('automations.presets.title') }}
                />
                <PresetList />
            </ModuleGate>
        </ErrorBoundary>
    );
}
