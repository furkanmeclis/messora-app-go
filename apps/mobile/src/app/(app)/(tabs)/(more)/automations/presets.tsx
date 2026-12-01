import { Stack, useRouter } from 'expo-router';

import { PresetList } from '@/features/automations/presets';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';

/** The automation library (install a preset, turned off). */
export default function AutomationPresetsRoute() {
    const router = useRouter();
    const t = useT();
    return (
        <ModuleGate module="automations">
            <Stack.Screen options={{ title: t('automations.presets.title') }} />
            <PresetList
                onInstalled={(a) =>
                    router.replace(`/automations/${a.id}` as never)
                }
            />
        </ModuleGate>
    );
}
