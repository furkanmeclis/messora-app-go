import type { MessageKey, Translate } from '@/i18n/translate';

/** Meta's error codes the app can explain, as the panel does. */
const KNOWN = [
    '130472',
    '131026',
    '131037',
    '131047',
    '131048',
    '131049',
    '131050',
    '131051',
    '131053',
    '131056',
    '131062',
    '132000',
    '132001',
    '132015',
    '132016',
    'CONTACT_NOT_REACHABLE',
    'TEMPLATE_NEEDS_PHONE',
];

const CLASSES = [
    'temporary',
    'rejected_by_meta',
    'ecosystem_limit',
    'undeliverable',
    'permanent',
    'never_sent',
    'user_stopped_marketing',
    'blocked_by_consent',
];

/** The name of a group of recipients the campaign did not reach. */
export function unreachedLabel(t: Translate, cls: string): string {
    return CLASSES.includes(cls)
        ? t(`campaigns.unreached.${cls}` as MessageKey)
        : t('campaigns.unreachedOther');
}

/** What that group means and whether another try helps. */
export function unreachedHint(t: Translate, cls: string): string | undefined {
    return CLASSES.includes(cls)
        ? t(`campaigns.unreachedHint.${cls}` as MessageKey)
        : undefined;
}

/** Why a message failed: the code explained, else the server's own words. */
export function deliveryError(
    t: Translate,
    code: string | null | undefined,
    title: string | null | undefined,
): string {
    return code && KNOWN.includes(code)
        ? t(`campaigns.failures.${code}` as MessageKey)
        : (title ?? code ?? '');
}

/**
 * Why one recipient did not get the message, in the app's language: the
 * explanation of Meta's code, else the group's name with Meta's own words.
 */
export function failureReason(
    t: Translate,
    r: {
        error_code?: string | null;
        error_title?: string | null;
        unreached_class?: string | null;
        failure_class?: string | null;
    },
): string {
    if (r.error_code && KNOWN.includes(r.error_code))
        return t(`campaigns.failures.${r.error_code}` as MessageKey);
    const cls = r.unreached_class || r.failure_class || '';
    const own = [r.error_title, r.error_code && `(${r.error_code})`]
        .filter(Boolean)
        .join(' ');
    return [unreachedLabel(t, cls), own].filter(Boolean).join(': ');
}
