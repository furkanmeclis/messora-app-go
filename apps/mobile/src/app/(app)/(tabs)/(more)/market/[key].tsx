import { Stack, useLocalSearchParams } from 'expo-router';

import { ExtensionDetailScreen } from '@/features/market/extension-detail';
import { useExtension } from '@/features/market/api';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

/** One extension of the market: guide, privacy, install or remove. */
export default function ExtensionRoute() {
    const { key } = useLocalSearchParams<{ key: string }>();
    const t = useT();
    const ext = useExtension(key);
    return (
        <ErrorBoundary>
            <ModuleGate module="market">
                <Stack.Screen
                    options={{ title: ext.data?.name ?? t('market.title') }}
                />
                <ExtensionDetailScreen extensionKey={key} />
            </ModuleGate>
        </ErrorBoundary>
    );
}
