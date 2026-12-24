'use server';

import { revalidatePath } from 'next/cache';
import { templateSubmitOutcome } from '@/lib/approvals';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas, Template } from '@/lib/types';
import { getT } from '@/i18n/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Deletes a template draft (after submitting it, or by hand). */
export async function deleteTemplateDraftAction(
    id: string,
): Promise<ActionResult> {
    if (!UUID.test(id)) {
        return {
            ok: false,
            code: 'NOT_FOUND',
            message: (await getT())('errors.NOT_FOUND'),
        };
    }
    const res = await runAction(() =>
        api(`/template-drafts/${id}`, { method: 'DELETE' }).then(
            () => undefined,
        ),
    );
    revalidatePath('/templates');
    return res;
}

/** Submits a template to Meta for review (it starts as PENDING), or, for
 * members who need the company's approval, sends it for approval (202).
 * departmentIds opens the new template to departments (Departments mode);
 * one that waits for approval has no template yet to open. */
export async function createTemplateAction(
    input: Schemas['CreateTemplateRequest'],
    idempotencyKey: string,
    departmentIds: string[] = [],
): Promise<ActionResult<Template | Schemas['ApprovalRequest']>> {
    const t = await getT();
    if (!UUID.test(input.account_id ?? '')) {
        const message = t('templates.validation.chooseAccount');
        return {
            ok: false,
            code: 'VALIDATION_ERROR',
            message,
            fieldErrors: { account_id: message },
        };
    }
    const sent: { outcome: 'submitted' | 'awaiting_approval' } = {
        outcome: 'submitted',
    };
    const res = await runAction(async () => {
        const r = await api<Template | Schemas['ApprovalRequest']>(
            '/templates',
            {
                method: 'POST',
                body: input,
                idempotencyKey,
                timeoutMs: 30_000,
            },
        );
        sent.outcome = templateSubmitOutcome(r.status, r.data);
        return r.data;
    });
    if (res.ok) {
        res.message = t(
            sent.outcome === 'awaiting_approval'
                ? 'approvals.awaiting'
                : 'templates.create.submitted',
        );
        if (departmentIds.length > 0) {
            const opened =
                sent.outcome === 'submitted' &&
                (await setTemplateDepartmentsAction(res.data.id, departmentIds))
                    .ok;
            if (!opened)
                res.message += ` ${t('templates.builder.departmentsLater')}`;
        }
    }
    revalidatePath('/templates');
    return res;
}

/** Opens a template to departments (Departments mode). */
export async function setTemplateDepartmentsAction(
    id: string,
    departmentIds: string[],
): Promise<ActionResult> {
    if (!UUID.test(id)) throw new Error('invalid id');
    const t = await getT();
    const res = await runAction(
        () =>
            api(`/templates/${id}/departments`, {
                method: 'PUT',
                body: { department_ids: departmentIds },
            }).then(() => undefined),
        t('approvals.templateDepartmentsSaved'),
    );
    revalidatePath('/templates');
    return res;
}

export async function deleteTemplateAction(id: string): Promise<ActionResult> {
    if (!UUID.test(id)) throw new Error('invalid id');
    const t = await getT();
    const res = await runAction(
        () =>
            api(`/templates/${id}`, {
                method: 'DELETE',
                timeoutMs: 30_000,
            }).then(() => undefined),
        t('templates.delete.done'),
    );
    revalidatePath('/templates');
    return res;
}

/** One template by id, for a search result the list does not hold. */
export async function loadTemplate(
    id: string,
): Promise<ActionResult<Template>> {
    if (!UUID.test(id)) throw new Error('invalid id');
    return runAction(
        async () => (await api<Template>(`/templates/${id}`)).data,
    );
}
