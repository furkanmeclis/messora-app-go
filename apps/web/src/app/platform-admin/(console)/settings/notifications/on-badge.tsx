'use client';

import { useT } from '@/i18n/client';
import { ToneBadge } from '../../ops-ui';

/** Whether a way of notifying people is on (as saved). */
export function OnBadge({ on }: { on: boolean }) {
    const t = useT();
    return (
        <ToneBadge level={on ? 'ok' : 'none'} data-on={on}>
            {on ? t('common.on') : t('common.off')}
        </ToneBadge>
    );
}
