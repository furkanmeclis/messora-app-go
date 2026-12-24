/**
 * The setup wizard's steps for a workspace: the e-mail step
 * only when the plan includes the company's own SMTP server. Pure:
 * unit-tested.
 */

export const ALL_STEPS = [
    'organization',
    'industry',
    'language',
    'region',
    'email',
    'whatsapp',
    'security',
    'team',
] as const;
export type WizardStep = (typeof ALL_STEPS)[number];

export type WizardFlags = {
    /** The plan includes custom_smtp (Kurumsal). */
    customSmtp: boolean;
};

/** The steps shown, in order. */
export function wizardSteps(flags: WizardFlags): WizardStep[] {
    return ALL_STEPS.filter((s) => s !== 'email' || flags.customSmtp);
}

/**
 * Where the wizard opens: -1 (the welcome screen) when nothing was done,
 * the first step not done yet, or steps.length when every step is done.
 */
export function startIndex(
    steps: readonly WizardStep[],
    done: readonly string[],
): number {
    if (done.length === 0) return -1;
    const next = steps.findIndex((s) => !done.includes(s));
    return next === -1 ? steps.length : next;
}

export type WhatsAppMethod = 'tech_provider' | 'own_app';

/**
 * How the WhatsApp step connects: Messora's app when offered, the
 * company's own app only while the platform allows it, maybe neither.
 */
export function whatsappMethods(
    techProvider: boolean,
    ownApp: boolean,
): WhatsAppMethod[] {
    const out: WhatsAppMethod[] = [];
    if (techProvider) out.push('tech_provider');
    if (ownApp) out.push('own_app');
    return out;
}
