import { useLocalSearchParams } from 'expo-router';

import { parseSelection } from '@/features/campaigns/compare';
import { CompareScreen } from '@/features/campaigns/compare-screen';
import { ModuleGate } from '@/navigation/use-modules';

/** Campaigns or labels side by side; the address is the panel's. */
export default function CompareCampaigns() {
    const params = useLocalSearchParams<Record<string, string>>();
    return (
        <ModuleGate module="campaigns">
            <CompareScreen
                key={JSON.stringify(params)}
                initial={parseSelection(params)}
            />
        </ModuleGate>
    );
}
