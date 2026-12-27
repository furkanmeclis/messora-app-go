import type { Translate, MessageKey } from '@/i18n/translate';

import { PasskeyError } from '@/auth/passkey';
import { SecureStorageError } from '@/auth/token-store';

import { ApiError, isContactLimit, isNetworkError } from './errors';

/**
 * A person-readable message for a failed call. Plan limits are explained
 * without any billing link or upsell: the app never shows billing.
 */
export function errorMessage(t: Translate, err: unknown): string {
    if (isContactLimit(err)) {
        const limit = err.detail('limit')?.message;
        const used = err.detail('current')?.message ?? limit;
        if (!limit) return t('errors.contactLimitShort');
        const people = { limit, used: used ?? limit };
        // A campaign says how many of its people would be new.
        const count = err.detail('new_contacts')?.message;
        return count
            ? t('campaigns.wizard.overContactLimit', { ...people, count })
            : t('errors.contactLimit', people);
    }
    if (err instanceof ApiError) {
        if (err.code === 'PLAN_LIMIT_REACHED') return t('errors.planLimit');
        if (err.code === 'FEATURE_NOT_IN_PLAN' || err.code === 'PLAN_FEATURE')
            return t('errors.featureLocked');
        // A feature that became a Market extension: its state says why
        // (installed and managed in the web panel, never sold here).
        if (err.code === 'EXTENSION_NOT_ACTIVE') {
            const state = err.detail('state')?.code;
            const byState: Record<string, MessageKey> = {
                not_installed: 'errors.extensionNotInstalled',
                not_entitled: 'errors.extensionNotEntitled',
                paused: 'errors.extensionPaused',
                requires_inactive: 'errors.extensionRequiresInactive',
            };
            const key =
                state && Object.hasOwn(byState, state)
                    ? byState[state]
                    : undefined;
            return t(key ?? 'errors.EXTENSION_NOT_ACTIVE');
        }
        const key = `errors.${err.code}` as MessageKey;
        const known = t(key);
        if (known !== key) return known;
        if (err.status === 404) return t('errors.NOT_FOUND');
        if (err.status === 403) return t('errors.FORBIDDEN');
        if (err.status === 429) return t('errors.RATE_LIMITED');
        // The API's own message is English; other languages show it as the
        // detail of a sentence.
        if (err.status === 422)
            return t('errors.rejected', { message: err.message });
        if (err.status === 409)
            return t('errors.conflict', { message: err.message });
        return t('errors.generic');
    }
    if (isNetworkError(err)) return t('errors.network');
    if (err instanceof PasskeyError) return t(`errors.passkey.${err.problem}`);
    if (err instanceof SecureStorageError) return t('errors.secureStorage');
    return t('errors.generic');
}
