import { Stack } from 'expo-router';

import { LibrarySettingsView } from '@/features/library/library-settings';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';

export default function LibrarySettingsRoute() {
    const t = useT();
    return (
        <ModuleGate module="library">
            <Stack.Screen options={{ title: t('library.settingsTitle') }} />
            <LibrarySettingsView />
        </ModuleGate>
    );
}
