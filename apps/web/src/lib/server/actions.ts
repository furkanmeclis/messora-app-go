import 'server-only';

import { redirect } from 'next/navigation';
import { SIGNED_OUT } from '@/lib/offline';
import { ApiError } from './api';
import { clearSession } from './session';
import type { ActionResult } from '@/lib/types';
import { getLocale } from '@/i18n/server';
import { dictionaries } from '@/i18n/messages';
import { apiErrorText } from '@/i18n/api-error';
import { inSentence } from '@/i18n/text';
import { validationMessage } from '@/i18n/validation';
import { createTranslator, type MessageKey } from '@/i18n/translate';
import { extensionTextKey, PLAN_PAGE, planError } from '@/lib/plan';
import { BILLING_PAGE, isBillingError } from '@/lib/billing';

/** The message for an API error in the user's language. */
export async function errorMessage(err: ApiError): Promise<string> {
    const locale = await getLocale();
    const plan = planError(err.code, err.details);
    if (plan) {
        const t = createTranslator(dictionaries[locale], locale);
        if (plan.kind === 'feature') {
            const name = t(`plans.features.${plan.feature}.name` as MessageKey);
            return t('plans.upgrade.hint', {
                feature: name.startsWith('plans.') ? plan.feature : name,
            });
        }
        if (plan.kind === 'extension') {
            const name = plan.feature
                ? t(`plans.features.${plan.feature}.name` as MessageKey)
                : plan.extension;
            return t(extensionTextKey(plan.state) as MessageKey, {
                feature: name.startsWith('plans.') ? plan.feature : name,
                extension: plan.extension,
            });
        }
        const r = t(`plans.resources.${plan.resource}` as MessageKey);
        const resource = r.startsWith('plans.') ? plan.resource : r;
        if (plan.limit !== null && plan.current !== null) {
            const text = t('plans.upgrade.limit', {
                limit: plan.limit,
                current: plan.current,
                resource: inSentence(resource),
            });
            return plan.added
                ? `${text} ${t('plans.upgrade.limitAdded', { added: plan.added })}`
                : text;
        }
        return t('plans.upgrade.limitShort', {
            resource: inSentence(resource),
        });
    }
    return apiErrorText(locale, err.code, err.message, err.details);
}

/**
 * Runs fn and converts API errors into an ActionResult with per-field
 * messages. An ended session redirects to the sign-in page.
 */
export async function runAction<T>(
    fn: () => Promise<T>,
    message?: string,
): Promise<ActionResult<T>> {
    try {
        return { ok: true, data: await fn(), message };
    } catch (err) {
        if (err instanceof ApiError) {
            if (
                err.code === 'SESSION_INVALID' ||
                (err.status === 401 && err.code === 'UNAUTHORIZED')
            ) {
                await clearSession();
                redirect(SIGNED_OUT);
            }
            const locale = await getLocale();
            const tr = createTranslator(dictionaries[locale], locale);
            const fieldErrors: Record<string, string> = {};
            // Plan errors name the limit or feature, not a form field.
            const plan = planError(err.code, err.details);
            for (const d of plan ? [] : err.details) {
                if (d.field && !fieldErrors[d.field]) {
                    fieldErrors[d.field] = d.message
                        ? validationMessage(locale, d.message)
                        : tr('common.invalidValue');
                }
            }
            let msg = await errorMessage(err);
            if (err.retryAfter && err.status === 429) {
                msg += ` ${tr('common.retryIn', { minutes: Math.ceil(err.retryAfter / 60) })}`;
            }
            const upgrade = plan
                ? { href: PLAN_PAGE, label: tr('plans.upgrade.link') }
                : isBillingError(err.code)
                  ? { href: BILLING_PAGE, label: tr('billing.banner.link') }
                  : undefined;
            return {
                ok: false,
                code: err.code,
                message: msg,
                fieldErrors,
                upgrade,
                explanation: err.explanation,
                advanced: err.advanced,
            };
        }
        throw err;
    }
}

/** Reads a trimmed string field from FormData. */
export function field(form: FormData, name: string): string {
    const v = form.get(name);
    return typeof v === 'string' ? v.trim() : '';
}

/** Same-origin relative path for post-login redirects (no open redirects). */
export { safeNext } from '@/lib/safe-next';
