/**
 * The setup wizard: the number first, because nothing works without it,
 * then what makes the start easier. Name, language and formats come from
 * the sign-up and are changed in the settings. Pure: unit-tested.
 */

export const ALL_STEPS = ['whatsapp', 'industry', 'email', 'team'] as const;
export type WizardStep = (typeof ALL_STEPS)[number];

export type WizardFlags = {
    /** The plan includes custom_smtp (Kurumsal). */
    customSmtp: boolean;
};

/** The steps shown, in order. */
export function wizardSteps(flags: WizardFlags): WizardStep[] {
    return ALL_STEPS.filter((s) => s !== 'email' || flags.customSmtp);
}

/** Where the wizard opens: the first step not done yet, else the last. */
export function startIndex(
    steps: readonly WizardStep[],
    done: readonly string[],
): number {
    const next = steps.findIndex((s) => !done.includes(s));
    return next === -1 ? steps.length - 1 : next;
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
