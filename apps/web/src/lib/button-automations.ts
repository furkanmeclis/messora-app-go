import type { Schemas } from '@/lib/types';

/** A quick reply button with its automation (template or campaign). */
export type ButtonAutomation = Pick<
    Schemas['TemplateButton'],
    'button_text' | 'state' | 'automation_id' | 'automation_name'
>;

/** Buttons an automation was assigned to, those that cannot run included. */
export const assignedButtons = <T extends ButtonAutomation>(buttons: T[]) =>
    buttons.filter((b) => b.state !== 'unassigned');

/**
 * Whether a start asks if the automations run: one that is only switched
 * off may be on again when a customer taps; a deleted one never runs.
 */
export const asksToRun = (buttons: ButtonAutomation[]) =>
    buttons.some((b) => b.state === 'ready' || b.state === 'inactive');
