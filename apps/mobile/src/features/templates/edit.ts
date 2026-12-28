import { errorMessage } from '@/api/error-message';
import { ApiError, type Schemas } from '@/api/client';
import { parseComponents, variablesOf } from '@/features/inbox/templates';
import type { Translate } from '@/i18n/translate';

import type { Template, TemplateUsage } from './api';
import {
    buildComponents,
    draftFromSaved,
    HEADER_KINDS,
    isStandard,
    type Draft,
} from './draft';

/**
 * The rules of editing a submitted template, free of React. The server
 * checks them again; here they say beforehand what is possible.
 */

type EditState = TemplateUsage['edit'];

const BUTTON_FIELDS: Record<string, readonly string[]> = {
    QUICK_REPLY: ['type', 'text'],
    URL: ['type', 'text', 'url', 'example'],
    PHONE_NUMBER: ['type', 'text', 'phone_number'],
    COPY_CODE: ['type', 'text', 'example'],
};

/**
 * Whether the app's builder can edit a template without losing any of it:
 * an edit replaces every component, so one it does not know stays with the
 * web panel.
 */
export function editableHere(t: Template): boolean {
    if (!['MARKETING', 'UTILITY'].includes(t.category.toUpperCase()))
        return false;
    if (!isStandard(t.components)) return false;
    return t.components.every((c) => {
        switch (String(c.type ?? '').toUpperCase()) {
            case 'HEADER':
                return (HEADER_KINDS as readonly string[]).includes(
                    String(c.format ?? 'TEXT').toUpperCase(),
                );
            case 'BODY':
                return !c.add_security_recommendation;
            case 'FOOTER':
                return c.code_expiration_minutes === undefined;
            case 'BUTTONS':
                return (
                    Array.isArray(c.buttons) &&
                    c.buttons.every((b: Record<string, unknown>) => {
                        const known =
                            BUTTON_FIELDS[String(b.type ?? '').toUpperCase()];
                        return Object.keys(b).every((k) => known?.includes(k));
                    })
                );
            default:
                return false;
        }
    });
}

/** The builder's start for a submitted template; its media example stays. */
export function editDraft(t: Template): Draft {
    return {
        ...draftFromSaved(t.account_id, t),
        format:
            t.parameter_format?.toUpperCase() === 'NAMED'
                ? 'NAMED'
                : 'POSITIONAL',
    };
}

/** The request of PATCH /templates/{id}; a locked category is left out. */
export function updateRequest(
    d: Draft,
    state: Pick<EditState, 'category_locked'>,
): Schemas['UpdateTemplateRequest'] {
    return {
        components: buildComponents(d),
        parameter_format: d.format,
        ...(state.category_locked ? {} : { category: d.category }),
    };
}

/** Whether saving would change anything at Meta. */
export function isChanged(before: Draft, after: Draft): boolean {
    const of = (d: Draft) =>
        JSON.stringify([d.category, d.format, buildComponents(d)]);
    return of(before) !== of(after);
}

/** What a sender has to fill in, by the part it stands in. */
function slotsOf(components: unknown): string {
    const p = parseComponents(components);
    const sorted = (text?: string) => variablesOf(text).sort();
    return JSON.stringify([
        p.headerFormat === 'TEXT' ? '' : (p.headerFormat ?? ''),
        sorted(p.header),
        sorted(p.body),
        p.buttons.map((b) =>
            b.type === 'COPY_CODE' ? ['code'] : sorted(b.url),
        ),
    ]);
}

/** Whether whoever sends it has to give other values than before. */
export function variablesChanged(before: unknown, after: unknown): boolean {
    return slotsOf(before) !== slotsOf(after);
}

/** The automations and offers with the template, by name where known. */
export function usersOf(t: Translate, u: TemplateUsage): string {
    const names = [...u.automations, ...u.offers].map((x) => x.name);
    const unnamed = u.automation_count - u.automations.length;
    if (unnamed > 0)
        names.push(t('templates.usage.automations', { count: unnamed }));
    return names.join(', ');
}

type When = (iso: string) => string;

/** Why a template cannot be edited now; null when it can. */
export function blockedText(
    t: Translate,
    s: EditState,
    when: When,
): string | null {
    if (s.allowed) return null;
    if (s.reason === 'campaign')
        return s.campaigns?.length
            ? t('templates.edit.blockedCampaign', {
                  names: s.campaigns.map((c) => c.name).join(', '),
              })
            : t('errors.TEMPLATE_IN_CAMPAIGN');
    if (s.reason === 'limit')
        return s.next_at
            ? t('templates.edit.blockedLimit', { time: when(s.next_at) })
            : t('errors.TEMPLATE_EDIT_LIMIT');
    if (s.reason === 'status') return t('templates.edit.blockedStatus');
    return t('templates.edit.unavailable');
}

/** How many edits Meta still allows, when it limits them. */
export function editsLeft(t: Translate, s: EditState): string | null {
    if (!s.limited || s.left_24h === undefined || s.left_30d === undefined)
        return null;
    return t('templates.edit.left', { day: s.left_24h, month: s.left_30d });
}

/** A failed edit in words: which campaigns, when again, what Meta said. */
export function editProblem(t: Translate, e: unknown, when: When): string {
    if (e instanceof ApiError) {
        if (e.code === 'TEMPLATE_IN_CAMPAIGN' && e.details.length)
            return t('templates.edit.blockedCampaign', {
                names: e.details.map((d) => d.message).join(', '),
            });
        const next = e.detail('next_at')?.message;
        if (e.code === 'TEMPLATE_EDIT_LIMIT' && next)
            return t('templates.edit.blockedLimit', { time: when(next) });
        if (e.code === 'META_API_ERROR')
            return t('templates.edit.metaRefused', { message: e.message });
    }
    return errorMessage(t, e);
}
