import 'server-only';

import { cache } from 'react';
import { api, ApiError } from './api';
import { can } from './auth';
import type { Me } from '@/lib/types';

/**
 * Whether the workspace is a provider (the plan's partner feature) and the
 * person may see its sub-customers. /me leaves the partner feature out of
 * the plan's features, so the Partner API itself tells: its settings
 * answer 403 PARTNER_NOT_ENABLED without the feature. Once per request.
 */
export const partnerEnabled = cache(async (me: Me): Promise<boolean> => {
    if (me.mfa_required || !can(me, 'partner.read')) return false;
    try {
        await api('/partner/settings');
        return true;
    } catch (err) {
        // 403 without the feature; anything else (the API is down): no
        // section rather than a broken page.
        if (!(err instanceof ApiError)) console.error('partner check', err);
        return false;
    }
});
