import { Stack, useLocalSearchParams } from 'expo-router';

import { useLayout } from '@/design/layout';
import { AgentDetail, AgentsScreen } from '@/features/agents/agents-screen';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';

/** An agent: its own screen on phones, the split view on tablets. */
export default function AgentRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { split } = useLayout();
    const t = useT();
    return (
        <ModuleGate module="agents">
            {split ? (
                <AgentsScreen initialId={id} />
            ) : (
                <>
                    <Stack.Screen options={{ title: t('agents.title') }} />
                    <OfflineBanner />
                    <AgentDetail id={id} native />
                </>
            )}
        </ModuleGate>
    );
}
