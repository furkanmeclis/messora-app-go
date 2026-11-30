/**
 * Plan features that lock a module or a part of one, as in the panel
 * (apps/web/src/lib/feature-gates.ts). The app shows the same locked state
 * with an explanation, and never an upgrade, a price or a link to billing.
 */
export type GatedFeature =
    | 'public_api'
    | 'webhooks'
    | 'ai_agents'
    | 'byo_ai_keys'
    | 'custom_smtp'
    | 'custom_domain'
    | 'mcp_server'
    | 'ai_assistant';

export const gatedFeatures: readonly GatedFeature[] = [
    'public_api',
    'webhooks',
    'ai_agents',
    'byo_ai_keys',
    'custom_smtp',
    'custom_domain',
    'mcp_server',
    'ai_assistant',
];

type MeLike =
    | {
          tenant?: {
              plan?: {
                  features: readonly string[];
                  read_only?: boolean;
              } | null;
          } | null;
      }
    | undefined;

/**
 * Whether the plan includes a feature. Without plan information (still
 * loading, an older API) nothing is locked: the API decides anyway.
 */
export function planHas(me: MeLike, feature: GatedFeature): boolean {
    const plan = me?.tenant?.plan;
    if (!plan) return true;
    return plan.features.includes(feature);
}

/** The subscription is read-only: creating and sending answer 402. */
export function planReadOnly(me: MeLike): boolean {
    return me?.tenant?.plan?.read_only === true;
}
