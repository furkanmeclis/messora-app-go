import type { Schemas } from '@/api/client';
import { qualityOf } from '@/features/channels/api';
import { statusLabel } from '@/features/templates/labels';
import type { Translate } from '@/i18n/translate';

import { count, percent } from './model';

/** What tripped a rule of campaign protection. */
type Detail = Record<string, unknown>;
type Health = Schemas['CampaignHealth'];

const RULES = [
    'error_131048',
    'account_restriction',
    'deferred_rate',
    'ecosystem_rate',
    'opt_out_rate',
    'number_quality',
    'template_quality',
    'template_paused',
] as const;

/**
 * Only messages Meta put off are a mild stop; an unknown reason counts as a
 * danger (as in the panel's campaign-protection.ts).
 */
export function stopSeverity(d: Detail | null | undefined) {
    return d?.rule === 'deferred_rate' || d?.rule === 'ecosystem_rate'
        ? 'warning'
        : 'danger';
}

/** A percentage of the API (12.5) as the app's language writes it. */
export const pct = (v: unknown, intl: string) =>
    percent(v == null ? null : Number(v) / 100, intl);

export function qualityText(t: Translate, v: unknown) {
    return t(`channels.quality.${qualityOf(String(v ?? ''))}`);
}

/** Which rule stopped a campaign, with its numbers. */
export function ruleText(
    t: Translate,
    intl: string,
    d: Detail | null | undefined,
): string | null {
    const rule = RULES.find((r) => r === d?.rule);
    if (!rule || !d) return null;
    const key =
        (rule === 'deferred_rate' || rule === 'opt_out_rate') &&
        d.scope === 'campaign'
            ? (`${rule}_all` as const)
            : (rule === 'number_quality' || rule === 'template_quality') &&
                d.from
              ? (`${rule}_fell` as const)
              : rule;
    const n = (v: unknown) => count(v == null ? null : Number(v), intl);
    return t(`campaigns.health.rules.${key}`, {
        event: String(d.event ?? '').replaceAll('_', ' '),
        count: n(d.count),
        attempts: n(d.attempts),
        rate: pct(d.rate_pct, intl),
        threshold: pct(d.threshold_pct, intl),
        quality: qualityText(t, d.quality),
        from: qualityText(t, d.from),
        status: statusLabel(t, String(d.status ?? '')),
    });
}

export function ruleAdvice(t: Translate, d: Detail | null | undefined) {
    const rule = RULES.find((r) => r === d?.rule);
    return rule
        ? t(
              `campaigns.health.advice.${rule === 'ecosystem_rate' ? 'deferred_rate' : rule}`,
          )
        : null;
}

/** This campaign's rate next to the earlier ones', or why there is none. */
export function historyText(
    t: Translate,
    intl: string,
    h: Pick<Health, 'history' | 'totals'>,
    key: 'deferred' | 'opted_out',
) {
    if (!h.history.enough || !h.history.totals)
        return t('campaigns.health.noHistory', {
            needed: h.history.needed,
            campaigns: h.history.campaigns,
        });
    return t('campaigns.health.history', {
        rate: pct(h.totals[key].rate_pct, intl),
        campaigns: h.history.campaigns,
        average: pct(h.history.totals[key].rate_pct, intl),
    });
}

/** The 131049 share of a running campaign as a rule's detail, if it warns. */
export function deferredWarning(h: Health | undefined): Detail | null {
    const s = h?.signals.find((x) => x.key === 'deferred');
    if (!h || s?.level !== 'warning' || !s.judged) return null;
    return {
        rule: 'deferred_rate',
        scope: s.judged.attempts === h.window ? 'window' : 'campaign',
        ...s.judged,
        threshold_pct: s.threshold_pct,
    };
}
