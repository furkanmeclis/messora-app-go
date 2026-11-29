import { useLocalSearchParams, useRouter } from 'expo-router';

import { useLayout } from '@/design/layout';
import { SupportScreen } from '@/features/support/support-screen';
import { TicketView } from '@/features/support/ticket-view';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner, Screen } from '@/ui';

/** A support ticket: its own screen on phones, the split view on tablets. */
export default function TicketRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    if (split) return <SupportScreen initialId={id} />;
    return (
        <ModuleGate module="support">
            <Screen
                title={t('support.title')}
                onBack={() =>
                    router.canGoBack()
                        ? router.back()
                        : router.replace('/support')
                }
                scroll={false}
            >
                <OfflineBanner />
                <TicketView id={id} />
            </Screen>
        </ModuleGate>
    );
}
