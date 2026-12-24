'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { api } from '@/lib/server/api';
import type { ActionResult, Schemas } from '@/lib/types';

type Department = Schemas['Department'];

const refresh = () => revalidatePath('/departments', 'layout');

/** Creates a department. */
export async function createDepartmentAction(
    body: Schemas['DepartmentInput'],
): Promise<ActionResult<Department>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (await api<Department>('/departments', { method: 'POST', body }))
                .data,
        t('departments.created'),
    );
    refresh();
    return r;
}

/** Changes a department (only the fields given). */
export async function updateDepartmentAction(
    id: string,
    body: Schemas['DepartmentUpdate'],
): Promise<ActionResult<Department>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Department>(`/departments/${id}`, {
                    method: 'PATCH',
                    body,
                })
            ).data,
        t('departments.saved'),
    );
    refresh();
    return r;
}

/** Replaces a department's members and their roles. */
export async function setMembersAction(
    id: string,
    members: Schemas['DepartmentMembersInput']['members'],
    quiet = false,
): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            api(`/departments/${id}/members`, {
                method: 'PUT',
                body: { members },
            }).then(() => undefined),
        quiet ? undefined : t('departments.membersSaved'),
    );
    refresh();
    return r;
}

/** Makes a department the default. */
export async function setDefaultAction(id: string): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            api(`/departments/${id}/default`, { method: 'POST' }).then(
                () => undefined,
            ),
        t('departments.settingsSaved'),
    );
    refresh();
    return r;
}

/** Changes the company's department settings. */
export async function saveDepartmentSettingsAction(
    body: Schemas['DepartmentSettingsUpdate'],
): Promise<ActionResult<Schemas['DepartmentSettings']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['DepartmentSettings']>(
                    '/departments/settings',
                    { method: 'PATCH', body },
                )
            ).data,
        t('departments.settingsSaved'),
    );
    refresh();
    return r;
}

/** Replaces the routing chain and rules. */
export async function saveRoutingAction(
    body: Schemas['DepartmentRoutingInput'],
    quiet = false,
): Promise<ActionResult<Schemas['DepartmentRouting']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['DepartmentRouting']>(
                    '/departments/routing',
                    {
                        method: 'PUT',
                        body,
                    },
                )
            ).data,
        quiet ? undefined : t('departments.routing.saved'),
    );
    refresh();
    return r;
}

/** Finishes the setup: Departments mode starts and open conversations
 * are placed. */
export async function completeSetupAction(
    body: Schemas['DepartmentSetupInput'],
): Promise<ActionResult<Schemas['DepartmentSetupResult']>> {
    const r = await runAction(
        async () =>
            (
                await api<Schemas['DepartmentSetupResult']>(
                    '/departments/setup/complete',
                    { method: 'POST', body },
                )
            ).data,
    );
    revalidatePath('/', 'layout');
    return r;
}

/** How far the placing of open conversations is. */
export async function setupStateAction(): Promise<
    ActionResult<Schemas['DepartmentSetup']>
> {
    return runAction(
        async () =>
            (await api<Schemas['DepartmentSetup']>('/departments/setup')).data,
    );
}

/** Archives a department, moving its open work to target. */
export async function archiveDepartmentAction(
    id: string,
    target: string | null,
): Promise<ActionResult<Schemas['ArchiveDepartmentResult']>> {
    const r = await runAction(
        async () =>
            (
                await api<Schemas['ArchiveDepartmentResult']>(
                    `/departments/${id}/archive`,
                    { method: 'POST', body: { target_department_id: target } },
                )
            ).data,
    );
    refresh();
    return r;
}

/** Restores an archived department. */
export async function restoreDepartmentAction(
    id: string,
): Promise<ActionResult<Department>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Department>(`/departments/${id}/restore`, {
                    method: 'POST',
                })
            ).data,
        t('departments.archive.restored'),
    );
    refresh();
    return r;
}

/** Deletes a department that never held anything. */
export async function deleteDepartmentAction(
    id: string,
): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            api(`/departments/${id}`, { method: 'DELETE' }).then(
                () => undefined,
            ),
        t('departments.archive.deleted'),
    );
    refresh();
    return r;
}

/** Saves the settings of the company's own routing service. */
export async function saveClassifierAction(
    body: Schemas['DepartmentClassifierInput'],
): Promise<ActionResult<Schemas['DepartmentClassifier']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['DepartmentClassifier']>(
                    '/departments/classifier',
                    { method: 'PUT', body },
                )
            ).data,
        t('departments.classifier.saved'),
    );
    refresh();
    return r;
}

/** Creates or renews the service's signing secret (shown once). */
export async function rotateClassifierSecretAction(): Promise<
    ActionResult<Schemas['DepartmentClassifierSecretResponse']['data']>
> {
    return runAction(
        async () =>
            (
                await api<
                    Schemas['DepartmentClassifierSecretResponse']['data']
                >('/departments/classifier/rotate-secret', { method: 'POST' })
            ).data,
    );
}

/** Sends a sample message to the service. */
export async function testClassifierAction(
    body: Schemas['DepartmentClassifierTestInput'],
): Promise<ActionResult<Schemas['DepartmentClassifierTestResult']>> {
    return runAction(
        async () =>
            (
                await api<Schemas['DepartmentClassifierTestResult']>(
                    '/departments/classifier/test',
                    { method: 'POST', body },
                )
            ).data,
    );
}

/** Transfers a conversation; the answer is the API's real result. */
export async function transferConversationAction(
    conversationId: string,
    body: Schemas['TransferConversationInput'],
    idempotencyKey: string,
): Promise<ActionResult<Schemas['TransferConversationResponse']['data']>> {
    const r = await runAction(
        async () =>
            (
                await api<Schemas['TransferConversationResponse']['data']>(
                    `/conversations/${conversationId}/transfer`,
                    {
                        method: 'POST',
                        body,
                        idempotencyKey,
                    },
                )
            ).data,
    );
    revalidatePath('/inbox');
    return r;
}

/** Takes a waiting conversation of my department. */
export async function takeConversationAction(
    conversationId: string,
): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            api(`/conversations/${conversationId}/take`, {
                method: 'POST',
            }).then(() => undefined),
        t('departments.inbox.taken'),
    );
    revalidatePath('/inbox');
    return r;
}

/** A department's members with their status and open conversations. */
export async function departmentPresenceAction(
    departmentId: string,
): Promise<ActionResult<Schemas['DepartmentPresence'][]>> {
    return runAction(
        async () =>
            (
                await api<Schemas['DepartmentPresence'][]>(
                    `/departments/${departmentId}/presence`,
                )
            ).data,
    );
}

/** Sets the caller's own status. */
export async function setMyStatusAction(
    body: Schemas['MemberStatusInput'],
): Promise<ActionResult<Schemas['MemberStatus']>> {
    const t = await getT();
    return runAction(
        async () =>
            (
                await api<Schemas['MemberStatus']>('/me/status', {
                    method: 'PUT',
                    body,
                })
            ).data,
        t('departments.status.saved'),
    );
}

/** The caller's own status (403 outside Departments mode). */
export async function getMyStatusAction(): Promise<
    ActionResult<Schemas['MemberStatus']>
> {
    return runAction(
        async () => (await api<Schemas['MemberStatus']>('/me/status')).data,
    );
}

/** Replaces a department's SLA targets. */
export async function saveSLAPoliciesAction(
    departmentId: string,
    policies: Schemas['SLAPolicy'][],
): Promise<ActionResult<Schemas['SLAPolicy'][]>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['SLAPolicy'][]>(
                    `/departments/${departmentId}/sla-policies`,
                    { method: 'PUT', body: { policies } },
                )
            ).data,
        t('sla.saved'),
    );
    refresh();
    return r;
}
