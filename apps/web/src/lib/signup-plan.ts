/** The sign-up link's plan parameter (?plan=KEY): the website's plan card. */
export const PLAN_PARAM = 'plan';

/**
 * A plan's key as the catalogue writes it, or undefined when it cannot be
 * one. Whether the plan is offered is the API's to decide: an unknown one
 * keeps the default trial.
 */
export function cleanPlan(v: unknown): string | undefined {
    return typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,59}$/.test(v)
        ? v
        : undefined;
}
