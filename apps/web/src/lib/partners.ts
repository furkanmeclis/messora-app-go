/**
 * Notification providers (the Partner API): the pure rules of the platform
 * admin's application queue. Unit-tested.
 */
import type { Schemas } from '@/lib/types';

export const PARTNER_APPLICATION_STATUSES = [
    'pending',
    'approved',
    'rejected',
] as const;

export type PartnerApplicationStatus =
    (typeof PARTNER_APPLICATION_STATUSES)[number];

/** The plans an application can be approved with: active ones that
 * include the partner feature and the public API (providers work through
 * API keys). */
export function partnerPlans(
    plans: Schemas['PlatformPlan'][],
): Schemas['PlatformPlan'][] {
    return plans.filter(
        (p) =>
            p.active &&
            p.features.partner === true &&
            p.features.public_api === true,
    );
}

export type ApprovalDraft = {
    planKey: string;
    mode: 'new' | 'existing';
    name: string;
    tenantId: string;
    note: string;
};

/** The approve request for a draft, or null while it is incomplete. */
export function approvalBody(
    d: ApprovalDraft,
): Schemas['PartnerApplicationApproval'] | null {
    if (!d.planKey) return null;
    if (d.mode === 'existing' && !d.tenantId) return null;
    const workspace: Schemas['PartnerApplicationApproval']['workspace'] =
        d.mode === 'existing'
            ? { mode: 'existing', tenant_id: d.tenantId }
            : { mode: 'new' };
    const name = d.name.trim();
    if (d.mode === 'new' && name) workspace.name = name;
    const note = d.note.trim();
    return {
        plan_key: d.planKey,
        workspace,
        ...(note ? { note } : {}),
    };
}
