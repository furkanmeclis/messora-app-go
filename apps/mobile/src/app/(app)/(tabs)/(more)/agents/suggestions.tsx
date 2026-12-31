import { useCan } from '@/api/use-api';
import { SuggestionsScreen } from '@/features/routines/suggestions-screen';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { StateView } from '@/ui/kit';

/** Ora's suggestions for the AI profiles, for who may change them. */
export default function SuggestionsRoute() {
    const t = useT();
    const can = useCan();
    return (
        <ModuleGate module="agents">
            {can('ai.manage') ? (
                <SuggestionsScreen />
            ) : (
                <StateView kind="empty" title={t('errors.FORBIDDEN')} />
            )}
        </ModuleGate>
    );
}
