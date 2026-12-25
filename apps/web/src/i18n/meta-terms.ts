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

/** What the API says about the limit a number's campaigns keep to. */
interface CampaignLimit {
    tier: string;
    limit: number;
    assumed?: boolean;
}

/** The note for a limit Meta has not reported; null when it is known. */
export function assumedLimit(
    t: Translate,
    limit: Pick<CampaignLimit, 'limit' | 'assumed'> | undefined,
): string | null {
    return limit?.assumed
        ? t('channels.numbers.limitAssumed', { count: limit.limit })
        : null;
}

/** A number's messaging limit; '' when Meta has not reported it. */
export function numberLimit(
    t: Translate,
    n: { messaging_limit: string; campaign_limit?: CampaignLimit },
): string {
    if (n.campaign_limit?.assumed) return '';
    return messagingLimit(t, n.campaign_limit?.tier ?? n.messaging_limit);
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

/**
 * Meta's review of a number's display name, while there is something to
 * know: blocks when Meta refuses the number's messages because of it.
 */
export function nameReview(
    t: Translate,
    n: { name_status?: string; new_name_status?: string },
): { label: string; hint?: string; blocks: boolean } | undefined {
    const status = n.name_status ?? '';
    if (['PENDING_REVIEW', 'DECLINED', 'EXPIRED'].includes(status))
        return {
            label: t(`channels.numbers.nameStatus.${status}` as MessageKey),
            hint: t(
                `channels.numbers.nameProblem.${status.toLowerCase()}` as MessageKey,
            ),
            blocks: true,
        };
    const next = n.new_name_status ?? '';
    if (['PENDING_REVIEW', 'DECLINED'].includes(next))
        return {
            label: t(`channels.numbers.newNameStatus.${next}` as MessageKey),
            blocks: false,
        };
    return undefined;
}
