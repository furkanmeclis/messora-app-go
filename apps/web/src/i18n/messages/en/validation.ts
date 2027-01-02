/**
 * The API's English messages that name the product's assistant in
 * another way than the panel does, by their text (see by-text.ts). Every
 * other message is shown as the API wrote it.
 */
export const validationMessages: Record<string, string> = {
    '%q looks like a special category of personal data or a secret (health, beliefs, identity numbers, card numbers, passwords …); the AI may not ask for it.':
        '"{1}" looks like a special category of personal data or a secret (health, beliefs, identity numbers, card numbers, passwords …); Ora may not ask for it.',
    'Between 1 and 1000 AI replies per conversation and hour.':
        'Between 1 and 1000 Ora replies per conversation and hour.',
    'Choose active members who can open the AI settings.':
        'Choose active members who can open the Ora settings.',
    'Messora AI answers; a provider cannot be chosen.':
        'Ora answers; a provider cannot be chosen.',
    'Messora AI answers; a model cannot be chosen.':
        'Ora answers; a model cannot be chosen.',
    'A DeepSeek key cannot serve Messora AI; choose another key.':
        'A DeepSeek key cannot serve Ora; choose another key.',
    'This number already has an AI profile.':
        'This number already has an Ora profile.',
    'AI is turned off for the company: turn it on in Settings → AI, or remove the AI steps.':
        'Ora is turned off for the company: turn it on in Settings → Ora, or remove the Ora steps.',
    'AI is not available on this server.':
        'Ora is not available on this server.',
    'Choose one of the AI credit packs.': 'Choose one of the Ora credit packs.',
    'How many AI credits?': 'How many Ora credits?',
    'The AI reply choice is on or off.': 'The Ora reply choice is on or off.',
    'The AI threshold is between 0 and 1.':
        'The Ora threshold is between 0 and 1.',
    'Unknown AI profile.': 'Unknown Ora profile.',
    'A department AI profile needs AI access.':
        'A department’s Ora profile needs access to Ora.',
    // Refusals with a code of their own and problems stored with a run.
    "The workspace's AI credits for this month are used up.":
        'The workspace’s Ora credits for this month are used up.',
    'AI is turned off for the company. Turn it on in Settings → AI.':
        'Ora is turned off for the company. Turn it on in Settings → Ora.',
    'AI is turned off for the workspace (Settings → AI)':
        'Ora is turned off for the workspace (Settings → Ora)',
    'The instructions of the AI profile were changed meanwhile. Read the suggestion again.':
        'The instructions of the Ora profile were changed meanwhile. Read the suggestion again.',
    "Messora's AI does not answer on this number; see the ClickFix connection's settings.":
        'Ora does not answer on this number; see the ClickFix connection’s settings.',
    'Only the owner and the people the owner chose may change the AI settings.':
        'Only the owner and the people the owner chose may change the Ora settings.',
    'Only the owner chooses who may change the AI settings.':
        'Only the owner chooses who may change the Ora settings.',
    'AI profile not found.': 'Ora profile not found.',
    "The workspace's AI credits are used up":
        'The workspace’s Ora credits are used up',
    'The assistant has no AI model yet': 'Ora has no AI model yet',
    'AI credits are not available': 'Ora credits are not available',
    'No AI provider or model is chosen: set one up in Settings → AI.':
        'No AI provider or model is chosen: set one up in Settings → Ora.',
    "The conversation's number has no active AI profile: create one in Settings → AI.":
        'The conversation’s number has no active Ora profile: create one under Ora profiles.',
    'The AI cannot run this step.': 'Ora cannot run this step.',
    "This month's AI credits are used up: the AI step stopped. AI steps run again after the monthly reset or a top-up (Settings → Plan).":
        'This month’s Ora credits are used up: the Ora step stopped. Ora steps run again after the monthly reset or a top-up (Settings → Plan).',
    "The workspace's plan does not include AI steps (Settings → Plan).":
        'The workspace’s plan does not include Ora steps (Settings → Plan).',
    'The AI returned an empty message.': 'Ora returned an empty message.',
    "Storing contact fields needs an active AI profile on the conversation's number that may update fields: create one in Settings → AI.":
        'Storing contact fields needs an active Ora profile on the conversation’s number that may update fields: create one under Ora profiles.',
    'The AI answered in an unexpected format.':
        'Ora answered in an unexpected format.',
    'Only HTTP, e-mail, message and AI steps can be retried.':
        'Only HTTP, e-mail, message and Ora steps can be retried.',
    'The AI never collects special categories of personal data or secrets (health, beliefs, identity numbers, card numbers, passwords).':
        'Ora never collects special categories of personal data or secrets (health, beliefs, identity numbers, card numbers, passwords).',
    'The AI returned an empty reply.': 'Ora returned an empty reply.',
    'Messora AI is busy, try again in a moment':
        'Ora is busy, try again in a moment',
    'Messora AI could not be reached, try again in a moment':
        'Ora could not be reached, try again in a moment',
    'Messora AI is not available right now': 'Ora is not available right now',
    'Messora AI declined to answer': 'Ora declined to answer',
    'Messora AI answered in an unexpected format':
        'Ora answered in an unexpected format',
    'Messora AI could not process the request':
        'Ora could not process the request',
    'AI is not configured: ': 'Ora is not configured: ',
    'The AI profile %q may not update contact fields: turn on "may update fields" in the profile or remove the step.':
        'The Ora profile "{1}" may not update contact fields: turn on "may update fields" in the profile or remove the step.',
    'The AI profile %q does not allow %q: allow it in the profile or remove the step.':
        'The Ora profile "{1}" does not allow "{2}": allow it in the profile or remove the step.',
};
