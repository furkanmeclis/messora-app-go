/** A start refused because Meta moved the template to another category. */
export type CategoryRefusal = {
    approved: string;
    current: string;
    /** Decimals; null when they cannot be priced. */
    approvedCost: string | null;
    currentCost: string | null;
    currency?: string;
    /** People the rules of the current category let through. */
    eligible?: number;
};

/**
 * Reads the answer TEMPLATE_CATEGORY_CHANGED: its details name both
 * categories and what sending costs in each. Null for any other answer.
 */
export function categoryRefusal(r: {
    ok: boolean;
    code?: string;
    fieldErrors?: Record<string, string>;
}): CategoryRefusal | null {
    const d = r.fieldErrors;
    if (r.ok || r.code !== 'TEMPLATE_CATEGORY_CHANGED') return null;
    if (!d?.current_category) return null;
    const eligible = Number(d.eligible);
    return {
        approved: d.approved_category ?? '',
        current: d.current_category,
        approvedCost: d.approved_cost ?? null,
        currentCost: d.current_cost ?? null,
        currency: d.currency,
        ...(d.eligible && Number.isFinite(eligible) ? { eligible } : {}),
    };
}
