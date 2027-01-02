import { CirclePlay, Play, Send, Trash2, XCircle } from 'lucide-react-native';
import { useState } from 'react';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { planReadOnly } from '@/features/gates/gates';
import { useI18n } from '@/i18n/i18n';
import { useConfirm, useToast, type MenuIcon, type MenuItem } from '@/ui/kit';

import { useCampaignAction, useCampaignHealth } from './api';
import {
    allowedActions,
    count,
    type Campaign,
    type CampaignAction,
} from './model';
import {
    categoryLabel,
    categoryRefusal,
    changeText,
    refusalText,
} from './category';
import { ruleText, stopSeverity } from './protection';
import { StartSheet } from './start-sheet';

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
    const confirm = useConfirm();
    const can = useCan();
    const me = useMe();
    const readOnly = planReadOnly(me.data);
    const action = useCampaignAction(c.id);
    // Why campaign protection stopped it: read before the question is asked.
    const spam = c.paused_reason === 'spam_protection';
    const health = useCampaignHealth(c, spam);
    const stop = health.data?.stops[0]?.detail;
    const actions = allowedActions(c.status, can, readOnly);
    const [starting, setStarting] = useState(false);
    const run = (a: CampaignAction, confirmedCategory?: string) =>
        action.mutate(
            a === 'start'
                ? { action: 'start', seen: c.updated_at, confirmedCategory }
                : { action: a, confirmedCategory },
            {
                onSuccess: () => {
                    toast.show(t(`campaigns.done.${a}`), 'success');
                    if (a === 'delete') onDeleted?.();
                },
                onError: (err) => {
                    const moved = a === 'start' ? categoryRefusal(err) : null;
                    if (moved)
                        void askCategory(
                            a,
                            moved.current,
                            refusalText(t, moved, intl),
                        );
                    else toast.show(errorMessage(t, err), 'error');
                },
            },
        );
    /** Going on for another category than the approved one is a decision. */
    const askCategory = async (
        a: CampaignAction,
        category: string,
        text: string,
    ) => {
        const ok = await confirm({
            title: t('campaigns.category.title'),
            name: c.name,
            body: text,
            confirmLabel: t('campaigns.category.confirm', {
                category: categoryLabel(t, category),
            }),
            icon: Send,
        });
        if (ok) run(a, category);
    };
    const ask = async (a: CampaignAction) => {
        // A draft starts now or at a time: the sheet asks.
        if (a === 'start' && c.status === 'draft') return setStarting(true);
        // After a danger sign (or while the reason is not known) going on is
        // a decision of its own.
        if (a === 'resume' && spam && stopSeverity(stop) === 'danger') {
            const ok = await confirm({
                title: t('campaigns.health.resumeTitle'),
                name: c.name,
                body: [
                    ruleText(t, intl, stop),
                    t('campaigns.health.resumeBody'),
                ]
                    .filter(Boolean)
                    .join('\n\n'),
                confirmLabel: t('campaigns.actions.resume'),
                icon: CirclePlay,
                destructive: true,
            });
            if (ok) run(a);
            return;
        }
        const moved = c.category_change;
        if (a === 'resume' && moved)
            return askCategory(
                a,
                moved.current_category,
                changeText(t, moved, intl),
            );
        if (a === 'pause' || a === 'resume') return run(a);
        const k: 'start' | 'cancel' | 'delete' =
            a === 'start' ? 'start' : a === 'cancel' ? 'cancel' : 'delete';
        const ok = await confirm({
            title: t(`campaigns.confirm.${k}Title`),
            name: c.name,
            // A draft's audience is only counted when it starts.
            body:
                a === 'start' && !c.total_recipients
                    ? t('campaigns.confirm.startBodyAll')
                    : t(`campaigns.confirm.${k}Body`, {
                          count: count(c.total_recipients, intl),
                      }),
            confirmLabel: t(`campaigns.actions.${a}`),
            icon: { start: Play, cancel: XCircle, delete: Trash2 }[k],
            destructive: a === 'cancel',
            deletes: a === 'delete',
        });
        if (ok) run(a);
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
        ask: (a: CampaignAction) => void ask(a),
        /** Runs a menu item's id. */
        select: (id: string) => {
            if ((actions as string[]).includes(id))
                void ask(id as CampaignAction);
        },
        pending: action.isPending ? action.variables?.action : undefined,
        busy: action.isPending,
        readOnly,
        /** The open start sheet of a draft, to render next to the controls. */
        sheet: starting ? (
            <StartSheet campaign={c} onClose={() => setStarting(false)} />
        ) : null,
    };
}
