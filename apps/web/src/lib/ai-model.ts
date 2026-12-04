import type { Schemas } from './types';

type Provider = Pick<Schemas['AIProvider'], 'id' | 'name' | 'enabled'>;
type Choice = { provider_id: string | null; model: string | null };
type Defaults = Pick<
    Schemas['AISettings'],
    'default_provider_id' | 'default_model'
>;

/** Key of the group with the calls paid with AI credits (usage summary). */
export const SYSTEM_AI_KEY = 'messora_ai';

/**
 * The company's connections that serve calls: the plan includes own keys
 * and the connection is on. Every other call uses Messora AI.
 */
export function usableProviders<P extends Provider>(
    providers: P[],
    byo: boolean,
): P[] {
    return byo ? providers.filter((p) => p.enabled) : [];
}

/** "connection · model" of an own choice, null when Messora AI answers. */
export function ownModelLabel(
    usable: Provider[],
    choice: Choice,
): string | null {
    const p = usable.find((x) => x.id === choice.provider_id);
    return p ? `${p.name} · ${choice.model || '—'}` : null;
}

/**
 * What an AI profile answers with: its own choice, else the company
 * default; null = Messora AI.
 */
export function profileModel(
    providers: Provider[],
    profile: Choice & { system_ai: boolean },
    settings: Defaults,
): { source: 'profile' | 'default'; label: string } | null {
    if (profile.system_ai) return null;
    const own = !!profile.provider_id;
    const label = ownModelLabel(providers, {
        provider_id: own ? profile.provider_id : settings.default_provider_id,
        model: own ? profile.model : settings.default_model,
    });
    return label ? { source: own ? 'profile' : 'default', label } : null;
}
