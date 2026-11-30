import { useRouter } from 'expo-router';

import { PresetList } from '@/features/automations/presets';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { Screen } from '@/ui';

/** The automation library (install a preset, turned off). */
export default function AutomationPresetsRoute() {
    const router = useRouter();
    const t = useT();
    return (
        <ModuleGate module="automations">
            <Screen
                title={t('automations.presets.title')}
                onBack={() =>
                    router.canGoBack()
                        ? router.back()
                        : router.replace('/automations')
                }
                contentContainerStyle={{ padding: 16 }}
            >
                <PresetList
                    onInstalled={(a) =>
                        router.replace(`/automations/${a.id}` as never)
                    }
                />
            </Screen>
        </ModuleGate>
    );
}
