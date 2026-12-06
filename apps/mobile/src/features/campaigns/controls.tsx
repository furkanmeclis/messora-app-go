import { Alert } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { planReadOnly } from '@/features/gates/gates';
import { useI18n } from '@/i18n/i18n';
import { useToast, type MenuIcon, type MenuItem } from '@/ui/kit';

import { useCampaignAction } from './api';
import {
    allowedActions,
    count,
    type Campaign,
    type CampaignAction,
} from './model';

const ACTION_SYMBOL: Record<CampaignAction, MenuIcon> = {
    start: 'play.fill',
    pause: 'pause.circle',
    resume: 'play.circle',
    cancel: 'xmark.circle',
    delete: 'trash',
};

/**
 * A campaign's controls (start, pause, resume, cancel, delete) as the
 * member's role and plan allow them, with the confirmations: shared by the
 * detail's section and header menu and the list's long-press menu.
 */
export function useCampaignControls(c: Campaign, onDeleted?: () => void) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const can = useCan();
    const me = useMe();
    const readOnly = planReadOnly(me.data);
    const action = useCampaignAction(c.id);
    const actions = allowedActions(c.status, can, readOnly);
    const run = (a: CampaignAction) =>
        action.mutate(a === 'start' ? { action: 'start' } : { action: a }, {
            onSuccess: () => {
                toast.show(t(`campaigns.done.${a}`), 'success');
                if (a === 'delete') onDeleted?.();
            },
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });
    const ask = (a: CampaignAction) => {
        if (a === 'pause' || a === 'resume') return run(a);
        const k =
            a === 'start' ? 'start' : a === 'cancel' ? 'cancel' : 'delete';
        Alert.alert(
            t(`campaigns.confirm.${k}Title`),
            // A draft's audience is only counted when it starts.
            a === 'start' && !c.total_recipients
                ? t('campaigns.confirm.startBodyAll')
                : t(`campaigns.confirm.${k}Body`, {
                      count: count(c.total_recipients, intl),
                  }),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t(`campaigns.actions.${a}`),
                    style: a === 'start' ? 'default' : 'destructive',
                    onPress: () => run(a),
                },
            ],
        );
    };
    const menu: MenuItem[] = actions.map((a) => ({
        id: a,
        title: t(`campaigns.actions.${a}`),
        icon: ACTION_SYMBOL[a],
        destructive: a === 'cancel' || a === 'delete',
        disabled: action.isPending,
    }));
    return {
        actions,
        menu,
        ask,
        /** Runs a menu item's id. */
        select: (id: string) => {
            if ((actions as string[]).includes(id)) ask(id as CampaignAction);
        },
        pending: action.isPending ? action.variables?.action : undefined,
        busy: action.isPending,
        readOnly,
    };
}
