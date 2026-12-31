import { Stack } from 'expo-router';
import { ShieldOff } from 'lucide-react-native';
import { useMemo, type ReactNode } from 'react';

import { useMe } from '@/api/use-api';
import { LockedFeature } from '@/features/gates/locked';
import { useT } from '@/i18n/i18n';
import { StateView } from '@/ui/kit';

import {
    findModule,
    hasOraTab,
    moduleAccess,
    modules,
    type AppModule,
    type ModuleKey,
} from './modules';

export type VisibleModule = AppModule & {
    locked: AppModule['feature'] | null;
};

/**
 * The modules this member sees (permissions) with their plan locks, in
 * the order of `modules`. The sidebar and the More hub render this list.
 */
export function useModules(): VisibleModule[] {
    const me = useMe();
    return useMemo(
        () =>
            modules.flatMap((m) => {
                const a = moduleAccess(m, me.data);
                return a.visible ? [{ ...m, locked: a.locked }] : [];
            }),
        [me.data],
    );
}

/** Whether Ora is in this member's tab bar (else the notifications are). */
export function useOraTab(): boolean {
    return hasOraTab(useMe().data);
}

/**
 * Wraps a module's screen: the plan's locked state when the module needs a
 * feature the plan lacks, and a plain "no access" state when the member's
 * role does not include it (a deep link or a stale tab). No upsell.
 */
export function ModuleGate({
    module: key,
    children,
}: {
    module: ModuleKey;
    children: ReactNode;
}) {
    const t = useT();
    const me = useMe();
    const m = findModule(key)!;
    const a = moduleAccess(m, me.data);
    if (!a.visible)
        return (
            <>
                <Stack.Screen options={{ title: t(m.title) }} />
                <StateView
                    kind="empty"
                    icon={ShieldOff}
                    title={t('errors.FORBIDDEN')}
                    body={t('states.noAccess')}
                />
            </>
        );
    if (a.locked)
        return (
            <>
                <Stack.Screen options={{ title: t(m.title) }} />
                <LockedFeature feature={a.locked} />
            </>
        );
    return <>{children}</>;
}
