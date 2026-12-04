import { useEffect } from 'react';
import { Alert, BackHandler } from 'react-native';

import { useT } from '@/i18n/i18n';

/**
 * Going back in a guided flow: one step, and from the first step out of
 * the flow, after asking when something was entered. Android's back button
 * does the same. `blocked` says that the system's own back gesture has to
 * be off (the header then shows a button that calls `back`).
 */
export function useStepBack({
    onBack,
    dirty,
    onLeave,
}: {
    /** One step back; undefined on the first step. */
    onBack?: () => void;
    /** Whether leaving loses something. */
    dirty: boolean;
    onLeave: () => void;
}) {
    const t = useT();
    const blocked = Boolean(onBack) || dirty;
    const back = () => {
        if (onBack) return onBack();
        if (!dirty) return onLeave();
        Alert.alert(t('ui.leaveTitle'), t('ui.leaveBody'), [
            { text: t('ui.stay'), style: 'cancel' },
            { text: t('ui.leave'), style: 'destructive', onPress: onLeave },
        ]);
    };
    useEffect(() => {
        if (!blocked) return;
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            back();
            return true;
        });
        return () => sub.remove();
    });
    return { blocked, back, label: t(onBack ? 'common.back' : 'common.close') };
}
