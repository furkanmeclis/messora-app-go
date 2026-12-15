import type { MessageKey, Translate } from './translate';

/**
 * Meta answers with codes and English titles ("TIER_10K", "PROMOTIONAL",
 * 131047 "Re-engagement message"). These put the common ones into the panel's
 * language; a value Messora does not know is shown as Meta sent it.
 */

/** How many people a number may write to in 24 hours. */
export function messagingLimit(t: Translate, value: string): string {
    if (value === 'TIER_UNLIMITED') return t('channels.numbers.unlimited');
    const m = /^TIER_(\d+)(K)?$/.exec(value);
    return m
        ? t('channels.numbers.perDay', {
              count: Number(m[1]) * (m[2] ? 1000 : 1),
          })
        : value;
}

const THROUGHPUT = ['STANDARD', 'HIGH'];

export function throughputLevel(t: Translate, value: string): string {
    return THROUGHPUT.includes(value)
        ? t(`channels.numbers.throughputs.${value}` as MessageKey)
        : value;
}

const REJECTIONS = [
    'ABUSIVE_CONTENT',
    'INCORRECT_CATEGORY',
    'INVALID_FORMAT',
    'PROMOTIONAL',
    'SCAM',
    'TAG_CONTENT_MISMATCH',
];

/** Why Meta rejected a template. */
export function rejectionReason(t: Translate, value: string): string {
    return REJECTIONS.includes(value)
        ? t(`templates.rejections.${value}` as MessageKey)
        : value;
}

const FAILURES = [
    '130472',
    '131026',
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

/** Why Meta did not deliver a message; its own title for other codes. */
export function deliveryError(
    t: Translate,
    code: string | null | undefined,
    title: string | null | undefined,
): string {
    return code && FAILURES.includes(code)
        ? t(`inbox.failures.${code}` as MessageKey)
        : (title ?? '');
}
