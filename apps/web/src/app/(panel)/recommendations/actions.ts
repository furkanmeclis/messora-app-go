'use server';

import { getT } from '@/i18n/server';
import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import {
    isIndustry,
    presetInstall,
    sectorGuide,
    templateDraft,
    type Industry,
} from '@/lib/sector-guide';
import type { ActionResult, Schemas } from '@/lib/types';

export type Selection = { templates: string[]; automations: string[] };

/** Saves the sector (and optionally the guide's queued selection). */
export async function saveIndustryAction(
    industry: Industry,
    selection?: Selection,
): Promise<ActionResult<Schemas['Settings']>> {
    const res = await runAction(
        async () =>
            (
                await api<Schemas['Settings']>('/settings', {
                    method: 'PATCH',
                    body: {
                        industry,
                        ...(selection ? { setup_suggestions: selection } : {}),
                    },
                })
            ).data,
    );
    revalidatePath('/recommendations');
    return res;
}

export type CreatedSuggestions = {
    templates: number;
    automations: number;
    errors: string[];
};

/**
 * Creates the selected suggestions: template drafts (the template builder
 * opens them) and automations from presets with the sector's values,
 * switched off. Clears the queued selection afterwards.
 */
export async function createSuggestionsAction(
    industry: string,
    selection: Selection,
    locale: string,
): Promise<ActionResult<CreatedSuggestions>> {
    if (!isIndustry(industry)) {
        return {
            ok: false,
            code: 'VALIDATION_ERROR',
            message: (await getT())('common.invalidValue'),
        };
    }
    const guide = sectorGuide(industry, locale);
    const out: CreatedSuggestions = {
        templates: 0,
        automations: 0,
        errors: [],
    };
    for (const t of guide.templates) {
        if (!selection.templates.includes(t.key)) continue;
        const r = await runAction(() =>
            api('/template-drafts', {
                method: 'POST',
                body: templateDraft(t, industry, locale),
            }),
        );
        if (r.ok) out.templates++;
        else out.errors.push(`${t.name}: ${r.message}`);
    }
    const lang = locale.startsWith('tr') ? 'tr' : 'en';
    for (const p of guide.presets) {
        if (!selection.automations.includes(p.key)) continue;
        const r = await runAction(() =>
            api(
                `/automations/presets/${encodeURIComponent(p.key)}/install?lang=${lang}`,
                { method: 'POST', body: presetInstall(p, locale) },
            ),
        );
        if (r.ok) out.automations++;
        else out.errors.push(`${p.key}: ${r.message}`);
    }
    // The queue is done with (what failed can be retried by hand).
    await runAction(() =>
        api('/settings', {
            method: 'PATCH',
            body: { setup_suggestions: { templates: [], automations: [] } },
        }),
    );
    revalidatePath('/templates');
    revalidatePath('/automations');
    revalidatePath('/recommendations');
    return { ok: true, data: out };
}
