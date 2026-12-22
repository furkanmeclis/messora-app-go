import type { Schemas } from '@/api/client';
import { ApiError } from '@/api/errors';
import type { Translate } from '@/i18n/translate';

import { count } from './model';

/*
 * The İYS rule in the campaign wizard (docs/IYS.md), the same as the web
 * panel's: when the platform requires İYS and the extension is not active,
 * a marketing campaign to Turkish numbers without recorded consent stops
 * at a choice — send only to people who consented, or install the free
 * extension in the Market. Never a way to send anyway.
 */

type PreflightIys = Schemas['CampaignPreflightIys'];

export type GateChoice = 'consented_only' | 'install';

/** The gate's two choices, or none when nothing is required. */
export function gateChoices(p: PreflightIys | undefined | null): GateChoice[] {
    if (!p || !p.required || p.extension_active) return [];
    return ['consented_only', 'install'];
}

/** Whether a failed start is the İYS gate (not an outage or anything else). */
export function gateFor(err: unknown): boolean {
    return err instanceof ApiError && err.code === 'IYS_EXTENSION_REQUIRED';
}

/** "10 Turkish numbers; 4 without recorded consent." */
export function iysCounts(t: Translate, p: PreflightIys, intl: string): string {
    return t('campaigns.wizard.iys.counts', {
        inScope: count(p.in_scope, intl),
        unconsented: count(p.unconsented, intl),
    });
}
