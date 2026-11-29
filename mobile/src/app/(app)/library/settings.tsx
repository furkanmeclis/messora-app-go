import { useRouter } from 'expo-router';

import { LibrarySettingsView } from '@/features/library/library-settings';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { Screen } from '@/ui';

export default function LibrarySettingsRoute() {
    const router = useRouter();
    const t = useT();
    return (
        <ModuleGate module="library">
            <Screen
                title={t('library.settingsTitle')}
                onBack={() =>
                    router.canGoBack()
                        ? router.back()
                        : router.replace('/library')
                }
            >
                <LibrarySettingsView />
            </Screen>
        </ModuleGate>
    );
}
