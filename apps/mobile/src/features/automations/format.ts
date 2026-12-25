import type { MessageKey, Translate } from '@/i18n/translate';

import type { Automation } from './api';
import { formatSeconds, stepDetail, stepSeconds, type Step } from './graph';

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
    'extension_action',
]);

/** The text of a key that may not exist (a newer API), else the raw value. */
function known(t: Translate, key: string, raw: string): string {
    const s = t(key as MessageKey);
    return s === key ? raw : s;
}

/** "Message text contains price": a condition as the panel words it. */
function conditionText(t: Translate, step: Step): string {
    const c = step.if as
        { field?: string; operator?: string; value?: unknown } | undefined;
    if (!c?.field) return '';
    const n = /^contact\.var([1-5])$/.exec(c.field)?.[1];
    const field = n
        ? t('automations.conditionFields.var', { n })
        : c.field.startsWith('var.')
          ? t('automations.conditionFields.runVar', { name: c.field.slice(4) })
          : known(
                t,
                `automations.conditionFields.${c.field.replace('.', '_')}`,
                c.field,
            );
    const tagged =
        c.field === 'contact.tag'
            ? c.operator?.startsWith('not_')
                ? 'not_has_tag'
                : 'has_tag'
            : c.operator;
    const operator = tagged
        ? known(t, `automations.operators.${tagged}`, tagged)
        : '';
    // Its value is the hours of the whole week: too much for one line.
    if (c.field === 'message.outside_hours')
        return `${field} ${t(
            c.operator === 'is_false'
                ? 'automations.operators.inside_hours'
                : 'automations.operators.outside_hours',
        )}`;
    const value = Array.isArray(c.value)
        ? c.value.join(', ')
        : String(c.value ?? '');
    return [field, operator, value].filter(Boolean).join(' ').slice(0, 140);
}

/** What a step does exactly, in one short line of the reader's language. */
export function stepText(t: Translate, step: Step, locale: string): string {
    const seconds = stepSeconds(step);
    if (seconds !== undefined) return formatSeconds(seconds, locale);
    return step.type === 'condition'
        ? conditionText(t, step)
        : stepDetail(step);
}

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
                ? t('automations.triggerDetail.status', {
                      status: known(t, `inbox.status.${tr.status}`, tr.status),
                  })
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
        case 'extension_event':
            // The extension and its event ("woocommerce · order_created").
            return [tr.extension, tr.event].filter(Boolean).join(' · ');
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
