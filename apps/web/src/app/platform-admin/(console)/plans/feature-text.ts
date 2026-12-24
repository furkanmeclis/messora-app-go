'use client';

import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';

/** A plan feature's name and hint, and a limit's name, in the panel's language. */
export function usePlanTexts() {
    const t = useT();
    // The translator answers an unknown key with the key itself.
    const first = (fallback: string, ...keys: string[]) => {
        for (const k of keys) {
            const v = t(k as MessageKey);
            if (v !== k) return v;
        }
        return fallback;
    };
    return {
        feature: (key: string) =>
            first(
                key,
                `plans.features.${key}.name`,
                `admin.plans.featureNames.${key}`,
            ),
        featureHint: (key: string) =>
            first(
                '',
                `plans.features.${key}.hint`,
                `admin.plans.featureHints.${key}`,
            ),
        limit: (key: string) => first(key, `plans.limits.${key}`),
    };
}
