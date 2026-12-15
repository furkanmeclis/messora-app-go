import type { Translate } from '@/i18n/translate';
import type { Schemas } from '@/api/client';

import { contactLabel } from './label';
import type { ContactFilter } from './api';
import { sameTag, type Contact } from './helpers';

/**
 * The contact list's selection mode, as a reducer (unit-tested). Rows are
 * picked one by one, or "select all" takes every contact matching the
 * filter (also the pages not loaded yet); then `ids` holds the rows the
 * person unticked again.
 */
export type Selection = {
    active: boolean;
    /** Every contact matching the filter, minus `ids`. */
    all: boolean;
    ids: readonly string[];
};

export type SelectionAction =
    | { type: 'start'; id?: string }
    | { type: 'toggle'; id: string }
    | { type: 'selectAll' }
    | { type: 'clear' }
    | { type: 'exit' };

export const NO_SELECTION: Selection = { active: false, all: false, ids: [] };

/** The API's limit for ids and exclude_ids in one bulk request. */
export const BULK_MAX_IDS = 1000;

export function selectionReducer(s: Selection, a: SelectionAction): Selection {
    switch (a.type) {
        case 'start':
            return { active: true, all: false, ids: a.id ? [a.id] : [] };
        case 'toggle': {
            if (!s.active) return s;
            const has = s.ids.includes(a.id);
            return {
                ...s,
                ids: has ? s.ids.filter((x) => x !== a.id) : [...s.ids, a.id],
            };
        }
        case 'selectAll':
            return { active: true, all: true, ids: [] };
        case 'clear':
            return { active: s.active, all: false, ids: [] };
        case 'exit':
            return NO_SELECTION;
    }
}

export function isSelected(s: Selection, id: string): boolean {
    if (!s.active) return false;
    return s.all ? !s.ids.includes(id) : s.ids.includes(id);
}

/**
 * How many contacts are selected (`total`: the filter's match count).
 * Undefined when everything is selected and the total is not known yet:
 * that is not the same as nothing.
 */
export function selectedCount(
    s: Selection,
    total: number | undefined,
): number | undefined {
    if (!s.active) return 0;
    if (!s.all) return s.ids.length;
    if (total === undefined) return undefined;
    return Math.max(0, total - s.ids.length);
}

/** Whether every matching contact is selected. */
export function allSelected(s: Selection, total: number | undefined): boolean {
    if (!s.active) return false;
    if (s.all) return s.ids.length === 0;
    return typeof total === 'number' && total > 0 && s.ids.length >= total;
}

/**
 * The single selected contact among the loaded rows (for actions that
 * take one contact: start a conversation), or undefined.
 */
export function singleSelected(
    s: Selection,
    loaded: readonly Contact[],
    total: number | undefined,
): Contact | undefined {
    if (selectedCount(s, total) !== 1) return undefined;
    return loaded.find((c) => isSelected(s, c.id));
}

/** The selected rows among those loaded (vCard export). */
export function selectedLoaded(
    s: Selection,
    loaded: readonly Contact[],
): Contact[] {
    return loaded.filter((c) => isSelected(s, c.id));
}

type BulkTarget = Pick<
    Schemas['ContactBulkRequest'],
    'ids' | 'filter' | 'exclude_ids'
>;

/**
 * Who a bulk request targets: the picked ids, or the list's filter minus
 * the unticked rows. Null when the selection is empty or too large for
 * one request (more than `BULK_MAX_IDS` ids).
 */
export function bulkTarget(
    s: Selection,
    filter: ContactFilter,
): BulkTarget | null {
    if (!s.active) return null;
    if (s.ids.length > BULK_MAX_IDS) return null;
    if (!s.all) return s.ids.length ? { ids: [...s.ids] } : null;
    const q = filter.q?.trim();
    return {
        filter: {
            ...(q ? { q: q.slice(0, 100) } : {}),
            ...(filter.tagId ? { tag_id: filter.tagId } : {}),
        },
        ...(s.ids.length ? { exclude_ids: [...s.ids] } : {}),
    };
}

/** What the tag sheet was asked to do, by the tags' names. */
export type BulkTagChoice = { mode: 'add' | 'remove'; names: string[] };

/**
 * The bulk actions of a tag choice, one per tag (the API takes one tag per
 * request). A name the workspace has no tag for is created when adding and
 * skipped when removing. Removing the tag the list is filtered by comes
 * last: with everything selected the request carries that filter, and once
 * the tag is gone it would match nobody.
 */
export function bulkTagSteps(
    choice: BulkTagChoice,
    tags: readonly Pick<Schemas['Tag'], 'id' | 'name'>[],
    filterTagId: string | undefined,
): Pick<Schemas['ContactBulkRequest'], 'action' | 'tag_id' | 'tag_name'>[] {
    const found = choice.names.map((name) => ({
        name,
        id: tags.find((tag) => sameTag(tag.name, name))?.id,
    }));
    if (choice.mode === 'add')
        return found.map(({ id, name }) => ({
            action: 'add_tag' as const,
            ...(id ? { tag_id: id } : { tag_name: name }),
        }));
    const ids = found.flatMap(({ id }) => (id ? [id] : []));
    return [
        ...ids.filter((id) => id !== filterTagId),
        ...ids.filter((id) => id === filterTagId),
    ].map((tag_id) => ({ action: 'remove_tag' as const, tag_id }));
}

/** Escapes a vCard 3.0 value (backslash, comma, semicolon, newline). */
function vcardEscape(v: string): string {
    return v
        .replace(/\\/g, '\\\\')
        .replace(/\n/g, '\\n')
        .replace(/,/g, '\\,')
        .replace(/;/g, '\\;');
}

/**
 * Contacts as a vCard 3.0 file (name, WhatsApp number when there is one,
 * email).
 */
export function toVCard(t: Translate, contacts: readonly Contact[]): string {
    return contacts
        .map((c) => {
            const name = contactLabel(t, c);
            const lines = [
                'BEGIN:VCARD',
                'VERSION:3.0',
                `FN:${vcardEscape(name)}`,
                `N:${vcardEscape(name)};;;;`,
                ...(c.phone ? [`TEL;TYPE=CELL:${c.phone}`] : []),
                ...(c.email ? [`EMAIL:${vcardEscape(c.email)}`] : []),
                'END:VCARD',
            ];
            return lines.join('\r\n');
        })
        .join('\r\n');
}
