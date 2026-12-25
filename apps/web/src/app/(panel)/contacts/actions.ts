'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { field, runAction } from '@/lib/server/actions';
import { getT } from '@/i18n/server';
import type {
    ActionResult,
    Contact,
    ContactGroup,
    ContactImport,
    Note,
    Segment,
    SegmentPreview,
    Schemas,
    Tag,
    CampaignParams,
} from '@/lib/types';

import { isConsentStatus, type ConsentStatus } from '@/lib/consent';
import {
    contactPatch,
    contactValues,
    type ContactValues,
} from './contact-changes';
import { contactLabel } from '@/lib/contact-label';
import { contactParams, parseContactFilters } from '@/lib/contact-filters';
import type { CursorPage } from '@/lib/paging';
import { loadTrash } from './trash/data';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function check(...ids: string[]) {
    for (const id of ids) if (!UUID.test(id)) throw new Error('invalid id');
}

/** Only the list filters the API knows are passed on. */
function contactQuery(raw: string, cursor?: string): string {
    const q = contactParams(parseContactFilters(new URLSearchParams(raw)));
    q.set('limit', '50');
    if (cursor && UUID.test(cursor)) q.set('cursor', cursor);
    return q.toString();
}

// ── Contacts ───────────────────────────────────────────────────────────────

export async function loadContactsAction(
    query: string,
    cursor?: string,
): Promise<ActionResult<{ contacts: Contact[]; next?: string }>> {
    return runAction(async () => {
        const r = await api<Contact[]>(
            `/contacts?${contactQuery(query, cursor)}`,
        );
        return { contacts: r.data, next: r.nextCursor };
    });
}

/** Who already has the number a contact was to get. */
export type NumberOwner = { id: string; name: string };
export type ContactResult = ActionResult<Contact> & { owner?: NumberOwner };

/** After CONTACT_EXISTS: the contact that has the typed number. */
async function numberOwner(phone: string): Promise<NumberOwner | undefined> {
    const digits = phone.replace(/\D/g, '').replace(/^0+/, '');
    if (digits.length < 5) return undefined;
    const found = await api<Contact[]>(
        `/contacts?${new URLSearchParams({ q: phone, limit: '10' })}`,
    )
        .then((r) => r.data)
        .catch(() => []);
    const c =
        found.find((x) => x.phone.endsWith(digits)) ??
        (found.length === 1 ? found[0] : undefined);
    return c && { id: c.id, name: contactLabel(await getT(), c) };
}

export async function createContactAction(
    _prev: ContactResult | null,
    form: FormData,
): Promise<ContactResult> {
    const optional = (k: string) => field(form, k) || undefined;
    const res = await runAction(
        async () =>
            (
                await api<Contact>('/contacts', {
                    method: 'POST',
                    idempotencyKey: field(form, 'idempotency_key') || undefined,
                    body: {
                        phone: field(form, 'phone'),
                        name: optional('name'),
                        email: optional('email'),
                    },
                })
            ).data,
        (await getT())('contacts.toast.contactAdded'),
    );
    if (res.ok) revalidatePath('/contacts');
    else if (res.code === 'CONTACT_EXISTS')
        return { ...res, owner: await numberOwner(field(form, 'phone')) };
    return res;
}

/** Saves what was changed in the form; everything else keeps what others saved. */
export async function updateContactAction(
    id: string,
    /** The values the form was opened with, and those it has now. */
    from: ContactValues,
    to: ContactValues,
): Promise<ContactResult> {
    check(id, ...to.group_ids);
    const res = await runAction(
        async () => {
            const now = (await api<Contact>(`/contacts/${id}`)).data;
            const body = contactPatch(from, to, contactValues(now));
            if (Object.keys(body).length === 0) return now;
            return (
                await api<Contact>(`/contacts/${id}`, {
                    method: 'PATCH',
                    body,
                })
            ).data;
        },
        (await getT())('contacts.toast.contactSaved'),
    );
    if (res.ok) {
        revalidatePath('/contacts');
        revalidatePath(`/contacts/${id}`);
    } else if (res.code === 'CONTACT_EXISTS')
        return { ...res, owner: await numberOwner(to.phone) };
    return res;
}

/** A person confirms values the AI collected. */
export async function verifyContactFieldsAction(
    id: string,
    fields: string[],
): Promise<ActionResult<Contact>> {
    check(id);
    const res = await runAction(
        async () =>
            (
                await api<Contact>(`/contacts/${id}/verify-fields`, {
                    method: 'POST',
                    body: { fields },
                })
            ).data,
        (await getT())('contacts.aiProfile.verified'),
    );
    if (res.ok) {
        revalidatePath('/contacts');
        revalidatePath(`/contacts/${id}`);
    }
    return res;
}

export async function loadContactAction(
    id: string,
): Promise<ActionResult<Contact>> {
    check(id);
    return runAction(async () => (await api<Contact>(`/contacts/${id}`)).data);
}

/** Moves everything of the other contact to id and deletes the other. */
export async function mergeContactsAction(
    id: string,
    other: string,
): Promise<ActionResult<Contact>> {
    check(id, other);
    const res = await runAction(
        async () =>
            (
                await api<Contact>(`/contacts/${id}/merge`, {
                    method: 'POST',
                    body: { contact_id: other },
                })
            ).data,
        (await getT())('contacts.conflicts.merged'),
    );
    if (res.ok) revalidatePath('/contacts');
    return res;
}

/** Moves the contact to the trash; erase deletes it for good at once. */
export async function deleteContactAction(
    id: string,
    erase = false,
): Promise<ActionResult> {
    check(id);
    const res = await runAction(
        () =>
            api(`/contacts/${id}${erase ? '?erase=true' : ''}`, {
                method: 'DELETE',
            }).then(() => undefined),
        (await getT())(
            erase
                ? 'contacts.toast.contactErased'
                : 'contacts.toast.contactDeleted',
        ),
    );
    if (res.ok) revalidatePath('/contacts');
    return res;
}

/** Sets a contact's consent for one category or both ('all'). */
export async function consentAction(
    id: string,
    status: ConsentStatus,
    category: 'marketing' | 'service' | 'all',
    note: string,
): Promise<ActionResult<Contact>> {
    check(id);
    if (!isConsentStatus(status)) throw new Error('invalid status');
    if (!['marketing', 'service', 'all'].includes(category))
        throw new Error('invalid category');
    const res = await runAction(
        async () =>
            (
                await api<Contact>(`/contacts/${id}/consent`, {
                    method: 'POST',
                    body: {
                        status,
                        category,
                        note: note.trim() || undefined,
                    },
                })
            ).data,
        (await getT())('consent.dialog.saved'),
    );
    if (res.ok) revalidatePath(`/contacts/${id}`);
    return res;
}

export async function addContactNoteAction(
    id: string,
    body: string,
): Promise<ActionResult<Note>> {
    check(id);
    const res = await runAction(
        async () =>
            (
                await api<Note>(`/contacts/${id}/notes`, {
                    method: 'POST',
                    body: { body },
                })
            ).data,
        (await getT())('contacts.toast.noteAdded'),
    );
    if (res.ok) revalidatePath(`/contacts/${id}`);
    return res;
}

export async function deleteContactNoteAction(
    id: string,
    noteId: string,
): Promise<ActionResult> {
    check(id, noteId);
    const res = await runAction(
        () =>
            api(`/contacts/${id}/notes/${noteId}`, {
                method: 'DELETE',
            }).then(() => undefined),
        (await getT())('contacts.toast.noteDeleted'),
    );
    if (res.ok) revalidatePath(`/contacts/${id}`);
    return res;
}

// ── Trash ──────────────────────────────────────────────────────────────────

/** More of the trash; the cursor is the page's number. */
export async function trashPageAction(
    cursor: string,
): Promise<ActionResult<CursorPage<Schemas['TrashedContact']>>> {
    const page = Number.parseInt(cursor, 10);
    if (!(page > 0)) throw new Error('invalid page');
    return runAction(() => loadTrash(page));
}

/** Brings contacts back, or deletes them for good; returns how many. */
export async function trashAction(
    action: 'restore' | 'erase',
    ids: string[],
): Promise<ActionResult<number>> {
    check(...ids);
    if (action !== 'restore' && action !== 'erase')
        throw new Error('invalid action');
    const res = await runAction(
        async () =>
            (
                await api<Schemas['ContactTrashResult']>(
                    `/contacts/trash/${action}`,
                    { method: 'POST', body: { ids } },
                )
            ).data.affected,
    );
    if (res.ok) revalidatePath('/contacts', 'layout');
    return res;
}

// ── May be the same person ─────────────────────────────────────────────────

export async function mergeIdentityConflictAction(
    id: string,
): Promise<ActionResult> {
    check(id);
    const res = await runAction(
        () =>
            api(`/contact-identity-conflicts/${id}/merge`, {
                method: 'POST',
            }).then(() => undefined),
        (await getT())('contacts.conflicts.merged'),
    );
    if (res.ok) revalidatePath('/contacts');
    return res;
}

export async function dismissIdentityConflictAction(
    id: string,
): Promise<ActionResult> {
    check(id);
    const res = await runAction(
        () =>
            api(`/contact-identity-conflicts/${id}/dismiss`, {
                method: 'POST',
            }).then(() => undefined),
        (await getT())('contacts.conflicts.dismissed'),
    );
    if (res.ok) revalidatePath('/contacts');
    return res;
}

// ── Groups ─────────────────────────────────────────────────────────────────

export async function groupMembersAction(
    groupId: string,
    action: 'add' | 'remove',
    contactIds: string[],
): Promise<ActionResult<number>> {
    check(groupId, ...contactIds);
    const res = await runAction(
        async () =>
            (
                await api<{ count: number }>(`/groups/${groupId}/members`, {
                    method: 'POST',
                    body: { action, contact_ids: contactIds },
                })
            ).data.count,
    );
    if (res.ok) {
        revalidatePath('/contacts');
        revalidatePath('/contacts/groups');
    }
    return res;
}

/** A name longer than the API keeps is said, never cut. */
async function tooLong(
    name: string,
    max: number,
): Promise<ActionResult<never> | null> {
    if (name.length <= max) return null;
    const message = (await getT())('contacts.segments.problems.tooLong', {
        max,
    });
    return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message,
        fieldErrors: { name: message },
    };
}

export async function saveGroupAction(
    id: string | null,
    _prev: ActionResult<ContactGroup> | null,
    form: FormData,
): Promise<ActionResult<ContactGroup>> {
    if (id) check(id);
    const long = await tooLong(field(form, 'name'), 120);
    if (long) return long;
    const res = await runAction(
        async () =>
            (
                await api<ContactGroup>(id ? `/groups/${id}` : '/groups', {
                    method: id ? 'PATCH' : 'POST',
                    body: {
                        name: field(form, 'name'),
                        description: field(form, 'description'),
                    },
                })
            ).data,
        (await getT())(
            id ? 'contacts.toast.groupSaved' : 'contacts.toast.groupCreated',
        ),
    );
    if (res.ok) revalidatePath('/contacts/groups');
    return res;
}

export async function deleteGroupAction(id: string): Promise<ActionResult> {
    check(id);
    const res = await runAction(
        () => api(`/groups/${id}`, { method: 'DELETE' }).then(() => undefined),
        (await getT())('contacts.toast.groupDeleted'),
    );
    if (res.ok) revalidatePath('/contacts/groups');
    return res;
}

// ── Tags ───────────────────────────────────────────────────────────────────

export async function saveTagAction(
    id: string | null,
    _prev: ActionResult<Tag> | null,
    form: FormData,
): Promise<ActionResult<Tag>> {
    if (id) check(id);
    const long = await tooLong(field(form, 'name'), 60);
    if (long) return long;
    const res = await runAction(
        async () =>
            (
                await api<Tag>(id ? `/tags/${id}` : '/tags', {
                    method: id ? 'PATCH' : 'POST',
                    body: {
                        name: field(form, 'name'),
                        color: field(form, 'color') || undefined,
                    },
                })
            ).data,
        (await getT())(
            id ? 'contacts.toast.tagSaved' : 'contacts.toast.tagCreated',
        ),
    );
    if (res.ok) revalidatePath('/contacts/tags');
    return res;
}

export async function deleteTagAction(id: string): Promise<ActionResult> {
    check(id);
    const res = await runAction(
        () => api(`/tags/${id}`, { method: 'DELETE' }).then(() => undefined),
        (await getT())('contacts.toast.tagDeleted'),
    );
    if (res.ok) revalidatePath('/contacts/tags');
    return res;
}

/** Moves everything of tag id to tag into and deletes tag id. */
export async function mergeTagAction(
    id: string,
    into: string,
): Promise<ActionResult> {
    check(id, into);
    const res = await runAction(
        () =>
            api(`/tags/${id}/merge`, {
                method: 'POST',
                body: { into_tag_id: into },
            }).then(() => undefined),
        (await getT())('contacts.toast.tagsMerged'),
    );
    if (res.ok) revalidatePath('/contacts/tags');
    return res;
}

// ── Segments ───────────────────────────────────────────────────────────────

export async function previewSegmentAction(
    definition: unknown,
): Promise<ActionResult<SegmentPreview>> {
    return runAction(
        async () =>
            (
                await api<SegmentPreview>('/segments/preview', {
                    method: 'POST',
                    body: { definition },
                })
            ).data,
    );
}

export async function saveSegmentAction(
    id: string | null,
    input: { name: string; description: string; definition: unknown },
): Promise<ActionResult<Segment>> {
    if (id) check(id);
    const res = await runAction(
        async () =>
            (
                await api<Segment>(id ? `/segments/${id}` : '/segments', {
                    method: id ? 'PATCH' : 'POST',
                    body: {
                        name: input.name.trim(),
                        description: input.description.trim(),
                        definition: input.definition,
                    },
                })
            ).data,
        (await getT())('contacts.toast.segmentSaved'),
    );
    if (res.ok) {
        revalidatePath('/contacts/segments');
        if (id) revalidatePath(`/contacts/segments/${id}`);
    }
    return res;
}

export async function deleteSegmentAction(id: string): Promise<ActionResult> {
    check(id);
    const res = await runAction(
        () =>
            api(`/segments/${id}`, { method: 'DELETE' }).then(() => undefined),
        (await getT())('contacts.toast.segmentDeleted'),
    );
    if (res.ok) revalidatePath('/contacts/segments');
    return res;
}

// ── Imports ────────────────────────────────────────────────────────────────

export async function getImportAction(
    id: string,
): Promise<ActionResult<ContactImport>> {
    check(id);
    return runAction(
        async () => (await api<ContactImport>(`/contact-imports/${id}`)).data,
    );
}

export type ImportCheck = Schemas['ContactImportCheck'];

/** What an import with this mapping would do; nothing is changed. */
export async function checkImportAction(
    id: string,
    mapping: Record<string, string>,
): Promise<ActionResult<ImportCheck>> {
    check(id);
    return runAction(
        async () =>
            (
                await api<ImportCheck>(`/contact-imports/${id}/check`, {
                    method: 'POST',
                    body: { mapping },
                })
            ).data,
    );
}

export async function startImportAction(
    id: string,
    options: {
        mapping: Record<string, string>;
        duplicate_policy: 'skip' | 'update';
        add_tags: string[];
        group_id?: string;
    },
): Promise<ActionResult> {
    check(id);
    if (options.group_id) check(options.group_id);
    // The API answers 202 Accepted; progress is polled separately.
    const res = await runAction(
        () =>
            api(`/contact-imports/${id}/start`, {
                method: 'POST',
                body: options,
            }).then(() => undefined),
        (await getT())('contacts.toast.importStarted'),
    );
    if (res.ok) revalidatePath('/contacts/import');
    return res;
}

export async function cancelImportAction(
    id: string,
): Promise<ActionResult<ContactImport>> {
    check(id);
    const res = await runAction(
        async () =>
            (
                await api<ContactImport>(`/contact-imports/${id}/cancel`, {
                    method: 'POST',
                })
            ).data,
        (await getT())('contacts.toast.importCancelled'),
    );
    if (res.ok) revalidatePath('/contacts/import');
    return res;
}

export type BulkBody = Schemas['ContactBulkRequest'];

/** Applies one action to the selected contacts (or all matching ones). */
export async function bulkContactsAction(
    body: BulkBody,
): Promise<ActionResult<Schemas['ContactBulkResult']>> {
    const res = await runAction(
        async () =>
            (
                await api<Schemas['ContactBulkResult']>('/contacts/bulk', {
                    method: 'POST',
                    body,
                })
            ).data,
    );
    revalidatePath('/contacts');
    return res;
}

/** Sends an approved template to a contact who has no conversation yet. */
export async function writeToContactAction(
    contactId: string,
    phoneNumberId: string,
    template: { name: string; language: string; params: CampaignParams },
    idempotencyKey: string,
): Promise<ActionResult> {
    check(contactId, phoneNumberId);
    const res = await runAction(() =>
        api('/messages', {
            method: 'POST',
            body: {
                contact_id: contactId,
                phone_number_id: phoneNumberId,
                type: 'template',
                template: {
                    name: template.name,
                    language: template.language,
                    params: template.params,
                },
            },
            idempotencyKey,
        }).then(() => undefined),
    );
    revalidatePath(`/contacts/${contactId}`);
    return res;
}
