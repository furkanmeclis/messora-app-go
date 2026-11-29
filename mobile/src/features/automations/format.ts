import type { MessageKey, Translate } from '@/i18n/translate';

import type { Automation } from './api';
import { formatSeconds, type Step } from './graph';

const STEP_TYPES = new Set([
    'reply',
    'send_template',
    'add_tag',
    'remove_tag',
    'add_to_group',
    'set_field',
    'http_request',
    'send_email',
    'delay',
    'assign',
    'close_conversation',
    'mute',
    'condition',
    'handoff_to_human',
    'handoff_to_ai',
    'add_internal_note',
    'ai_generate_message',
    'ai_analyze_message',
    'ai_detect_intent',
    'ai_extract_fields',
    'ai_classify_segment',
    'ai_auto_reply',
    'ai_route_to_agent',
    'ai_build_profile',
]);

/** The step type's name; unknown types (newer API) show their key. */
export function stepLabel(t: Translate, type: string): string {
    return STEP_TYPES.has(type)
        ? t(`automations.steps.${type}` as MessageKey)
        : t('automations.steps.unknown', { type });
}

export function triggerLabel(t: Translate, type: string): string {
    const k = `automations.triggers.${type}` as MessageKey;
    const s = t(k);
    return s === k ? type : s;
}

/** The trigger's options in one short line ("Contains: kargo, sipariş"). */
export function triggerDetail(
    t: Translate,
    a: Pick<Automation, 'trigger_type' | 'trigger'>,
    locale: string,
): string {
    const tr = a.trigger;
    const kw = (tr.keywords ?? []).join(', ');
    switch (a.trigger_type) {
        case 'message_received':
            if (!kw || !tr.match || tr.match === 'any') return '';
            return t(
                tr.match === 'exact'
                    ? 'automations.triggerDetail.exact'
                    : tr.match === 'starts_with'
                      ? 'automations.triggerDetail.startsWith'
                      : 'automations.triggerDetail.keywords',
                { keywords: kw },
            );
        case 'tag_added':
            return tr.tag
                ? t('automations.triggerDetail.tag', { tag: tr.tag })
                : '';
        case 'message_status':
            return tr.status
                ? t('automations.triggerDetail.status', { status: tr.status })
                : '';
        case 'no_reply':
            return tr.minutes
                ? t('automations.triggerDetail.minutes', {
                      duration: formatSeconds(tr.minutes * 60, locale),
                  })
                : '';
        case 'window_closing':
            return t('automations.triggerDetail.before', {
                duration: formatSeconds((tr.minutes ?? 60) * 60, locale),
            });
        case 'reaction':
            return tr.reaction
                ? t(`automations.triggerDetail.${tr.reaction}`)
                : '';
        default:
            return '';
    }
}

const ERROR_CODES = new Set([
    'ai_disabled',
    'ai_not_configured',
    'ai_not_allowed',
    'ai_no_profile',
    'ai_error',
    'retries_exhausted',
    'step_failed',
]);

/** Why a run failed: the known code's text, else the API's message. */
export function runReason(
    t: Translate,
    run: { error_code?: string | null; error?: string | null },
): string {
    if (run.error_code && ERROR_CODES.has(run.error_code))
        return t(`automations.runs.errorCodes.${run.error_code}` as MessageKey);
    return run.error ?? '';
}

/** Counts steps like the API (condition branches included). */
export function countSteps(steps: Step[] | undefined): number {
    let n = 0;
    for (const s of steps ?? []) {
        n += 1;
        if (s.type === 'condition') {
            n += countSteps(Array.isArray(s.then) ? (s.then as Step[]) : []);
            n += countSteps(Array.isArray(s.else) ? (s.else as Step[]) : []);
        }
    }
    return n;
}
