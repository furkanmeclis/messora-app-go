import type { Translate, MessageKey } from '@/i18n/translate';

import { ApiError, isContactLimit, isNetworkError } from './errors';

const KNOWN = new Set([
    'INVALID_CREDENTIALS',
    'ACCOUNT_LOCKED',
    'RATE_LIMITED',
    'ACCOUNT_DISABLED',
    'TENANT_SUSPENDED',
    'MFA_INVALID',
    'MFA_EXPIRED',
    'MFA_SETUP_REQUIRED',
    'EMAIL_NOT_VERIFIED',
    'PASSWORD_RESET_REQUIRED',
    'OAUTH_NO_ACCOUNT',
    'OAUTH_EMAIL_UNVERIFIED',
    'OAUTH_ACCOUNT_UNVERIFIED',
    'OAUTH_NONCE_INVALID',
    'REFRESH_INVALID',
    'SESSION_INVALID',
    'FORBIDDEN',
    'INSUFFICIENT_ROLE',
    'MOBILE_NOT_AVAILABLE',
    'NOT_FOUND',
    'CONTACT_EXISTS',
    'CONTACT_OPTED_OUT',
    'INVALID_TRANSITION',
    'NO_PHONE_NUMBER',
    'META_UNREACHABLE',
    'VALIDATION_FAILED',
]);

/**
 * A person-readable message for a failed call. Plan limits are explained
 * without any billing link or upsell: the app never shows billing.
 */
export function errorMessage(t: Translate, err: unknown): string {
    if (isContactLimit(err)) {
        const limit = err.detail('limit')?.message;
        const used = err.detail('current')?.message ?? limit;
        return limit
            ? t('errors.contactLimit', { limit, used: used ?? limit })
            : t('errors.contactLimitShort');
    }
    if (err instanceof ApiError) {
        if (err.code === 'PLAN_LIMIT_REACHED') return t('errors.planLimit');
        if (err.code === 'FEATURE_NOT_IN_PLAN' || err.code === 'PLAN_FEATURE')
            return t('errors.featureLocked');
        if (KNOWN.has(err.code)) return t(`errors.${err.code}` as MessageKey);
        if (err.status === 404) return t('errors.NOT_FOUND');
        if (err.status === 403) return t('errors.FORBIDDEN');
        if (err.status === 429) return t('errors.RATE_LIMITED');
        // The API's own message is written for people (and localised by
        // Accept-Language) for validation and conflicts.
        if (err.status === 422 || err.status === 409) return err.message;
        return t('errors.generic');
    }
    if (isNetworkError(err)) return t('errors.network');
    return t('errors.generic');
}
