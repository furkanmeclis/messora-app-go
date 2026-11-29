import { useLocalSearchParams, useRouter } from 'expo-router';

import { useLayout } from '@/design/layout';
import { AgentDetail, AgentsScreen } from '@/features/agents/agents-screen';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner, Screen } from '@/ui';

/** An agent: its own screen on phones, the split view on tablets. */
export default function AgentRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/agents');
    return (
        <ModuleGate module="agents">
            {split ? (
                <AgentsScreen initialId={id} />
            ) : (
                <Screen title={t('agents.title')} onBack={back} scroll={false}>
                    <OfflineBanner />
                    <AgentDetail id={id} />
                </Screen>
            )}
        </ModuleGate>
    );
}
