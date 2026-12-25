'use server';

import { getT } from '@/i18n/server';
import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import {
    isIndustry,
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
    /** Sent to Meta at once. */
    submitted: number;
    errors: string[];
};

/**
 * Creates the selected suggestions: template drafts (the template builder
 * opens them). The ready automations are Market packs the member installs
 * there. Clears the queued selection afterwards.
 */
export async function createSuggestionsAction(
    industry: string,
    selection: Selection,
    locale: string,
    /** Send them to Meta's review at once (one connected account). */
    submit = false,
): Promise<ActionResult<CreatedSuggestions>> {
    if (!isIndustry(industry)) {
        return {
            ok: false,
            code: 'VALIDATION_ERROR',
            message: (await getT())('common.invalidValue'),
        };
    }
    const guide = sectorGuide(industry, locale);
    const out: CreatedSuggestions = { templates: 0, submitted: 0, errors: [] };
    for (const t of guide.templates) {
        if (!selection.templates.includes(t.key)) continue;
        if (submit) {
            const d = templateDraft(t, industry, locale);
            const sent = await runAction(() =>
                api('/templates', {
                    method: 'POST',
                    body: {
                        name: d.name,
                        language: d.language,
                        category: d.category,
                        components: d.components,
                    },
                    timeoutMs: 30_000,
                }),
            );
            // Refused by Meta: kept as a draft, to be put right there.
            if (sent.ok) {
                out.submitted++;
                continue;
            }
        }
        const r = await runAction(() =>
            api('/template-drafts', {
                method: 'POST',
                body: templateDraft(t, industry, locale),
            }),
        );
        if (r.ok) out.templates++;
        else out.errors.push(`${t.name}: ${r.message}`);
    }
    // The queue is done with (what failed can be retried by hand).
    await runAction(() =>
        api('/settings', {
            method: 'PATCH',
            body: { setup_suggestions: { templates: [], automations: [] } },
        }),
    );
    revalidatePath('/templates');
    revalidatePath('/recommendations');
    return { ok: true, data: out };
}
