'use server';

import { revalidatePath } from 'next/cache';
import { templateSubmitOutcome } from '@/lib/approvals';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas, Template } from '@/lib/types';
import { getLocale, getT } from '@/i18n/server';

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
    revalidatePath('/templates', 'layout');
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
    revalidatePath('/templates', 'layout');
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
    revalidatePath('/templates', 'layout');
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
    revalidatePath('/templates', 'layout');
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

const invalid = async (): Promise<ActionResult<never>> => ({
    ok: false,
    code: 'NOT_FOUND',
    message: (await getT())('errors.NOT_FOUND'),
});

/** Changes a submitted template: Meta may review it again (or, for members
 * who need the company's approval, 202 with an approval request). */
export async function updateTemplateAction(
    id: string,
    input: Schemas['UpdateTemplateRequest'],
): Promise<ActionResult<Template | Schemas['ApprovalRequest']>> {
    if (!UUID.test(id)) return invalid();
    const t = await getT();
    const sent: { outcome: 'submitted' | 'awaiting_approval' } = {
        outcome: 'submitted',
    };
    const res = await runAction(async () => {
        const r = await api<Template | Schemas['ApprovalRequest']>(
            `/templates/${id}`,
            {
                method: 'PATCH',
                body: input,
                timeoutMs: 60_000,
                locale: await getLocale(),
            },
        );
        sent.outcome = templateSubmitOutcome(r.status, r.data);
        return r.data;
    });
    if (res.ok)
        res.message = t(
            sent.outcome === 'awaiting_approval'
                ? 'approvals.awaiting'
                : 'templates.edit.done',
        );
    revalidatePath('/templates', 'layout');
    return res;
}

export type TemplateRecord = {
    usage: Schemas['TemplateUsage'];
    timeline: Schemas['TemplateTimelineEntry'][];
};

/** Where a template is used, and what happened to it. */
export async function loadTemplateRecord(
    id: string,
): Promise<ActionResult<TemplateRecord>> {
    if (!UUID.test(id)) return invalid();
    return runAction(async () => {
        const [usage, timeline] = await Promise.all([
            api<Schemas['TemplateUsage']>(`/templates/${id}/usage`),
            api<Schemas['TemplateTimelineEntry'][]>(
                `/templates/${id}/timeline`,
            ),
        ]);
        return { usage: usage.data, timeline: timeline.data };
    });
}

/** The workspace's own figures of a template for a period. */
export async function loadTemplateStats(
    id: string,
    from: string,
    to: string,
): Promise<ActionResult<Schemas['TemplateStats']>> {
    if (!UUID.test(id)) return invalid();
    const q = new URLSearchParams({ from, to });
    return runAction(
        async () =>
            (await api<Schemas['TemplateStats']>(`/templates/${id}/stats?${q}`))
                .data,
    );
}

// ── Tags ──────────────────────────────────────────────────────────────────

/** Creates a template tag, or changes the one with this id. */
export async function saveTemplateTagAction(
    id: string | null,
    input: { name: string; color: string },
): Promise<ActionResult<Schemas['TemplateTag']>> {
    if (id !== null && !UUID.test(id)) return invalid();
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['TemplateTag']>(
                    id ? `/template-tags/${id}` : '/template-tags',
                    { method: id ? 'PATCH' : 'POST', body: input },
                )
            ).data,
        t('templates.tags.saved'),
    );
    revalidatePath('/templates', 'layout');
    return res;
}

export async function deleteTemplateTagAction(
    id: string,
): Promise<ActionResult> {
    if (!UUID.test(id)) return invalid();
    const t = await getT();
    const res = await runAction(
        () =>
            api(`/template-tags/${id}`, { method: 'DELETE' }).then(
                () => undefined,
            ),
        t('templates.tags.deleted'),
    );
    revalidatePath('/templates', 'layout');
    return res;
}

/** Sets a template's tags (they count for all its languages). */
export async function setTemplateTagsAction(
    id: string,
    tagIds: string[],
): Promise<ActionResult> {
    if (!UUID.test(id)) return invalid();
    const t = await getT();
    const res = await runAction(
        () =>
            api(`/templates/${id}/tags`, {
                method: 'PUT',
                body: { tag_ids: tagIds },
            }).then(() => undefined),
        t('templates.tags.templateSaved'),
    );
    revalidatePath('/templates', 'layout');
    return res;
}

/** The template's quick reply buttons and the automations they start. */
export async function loadTemplateButtons(
    id: string,
): Promise<ActionResult<Schemas['TemplateButtons']>> {
    if (!UUID.test(id)) return invalid();
    return runAction(
        async () =>
            (
                await api<Schemas['TemplateButtons']>(
                    `/templates/${id}/button-automations`,
                )
            ).data,
    );
}

/** Assigns an automation to a button; null removes it. */
export async function setTemplateButtonAction(
    id: string,
    buttonText: string,
    automationId: string | null,
): Promise<ActionResult<Schemas['TemplateButtons']>> {
    if (!UUID.test(id)) return invalid();
    const t = await getT();
    return runAction(
        async () =>
            (
                await api<Schemas['TemplateButtons']>(
                    `/templates/${id}/button-automations`,
                    {
                        method: 'PATCH',
                        body: {
                            assignments: [
                                {
                                    button_text: buttonText,
                                    automation_id: automationId,
                                },
                            ],
                        },
                    },
                )
            ).data,
        t('templates.buttonAutomations.saved'),
    );
}
