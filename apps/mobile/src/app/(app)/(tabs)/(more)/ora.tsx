import { ModuleGate } from '@/navigation/use-modules';

/**
 * Ora for a member who has no Ora tab: what it is and that the plan does
 * not include it. `/assistant` leads here for them.
 */
export default function OraLockedRoute() {
    return <ModuleGate module="assistant">{null}</ModuleGate>;
}
