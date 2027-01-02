/**
 * What the card of a waiting change asks, and what stands there once it is
 * decided; free of React so it can be unit tested. Only words: who may run
 * what, and that it waits for a person, is the server's (assistant/run.go).
 */
import type { MessageKey, Translate } from '../i18n/translate.ts';
import type { AssistantPart } from './assistant.ts';
import type { LookIcon } from './assistant-look.ts';
import { toolTitle } from './assistant-facts.ts';

/** Words of a kind of change (`assistant.decide.<kind>.*`). */
export type DecideKind =
    | 'contact'
    | 'message'
    | 'campaign'
    | 'resume'
    | 'cancel'
    | 'create'
    | 'change'
    | 'install'
    | 'plain';

type Look = { kind: DecideKind; icon: LookIcon; color: string };

const INDIGO = '#4b4ad6';
const BLUE = '#1d4ed8';
const TEAL = '#0f766e';
const ORANGE = '#c2410c';
const VIOLET = '#7c3aed';

const KINDS: Record<string, Look> = {
    create_contact: { kind: 'contact', icon: 'person', color: TEAL },
    send_message: { kind: 'message', icon: 'phone', color: TEAL },
    reply_to_conversation: { kind: 'message', icon: 'inbox', color: TEAL },
    send_ticket_message: { kind: 'message', icon: 'inbox', color: TEAL },
    accept_ai_draft: { kind: 'message', icon: 'inbox', color: TEAL },
    schedule_campaign: { kind: 'campaign', icon: 'megaphone', color: ORANGE },
    resume_campaign: { kind: 'resume', icon: 'megaphone', color: ORANGE },
    cancel_campaign: { kind: 'cancel', icon: 'megaphone', color: ORANGE },
    send_campaign_test: { kind: 'plain', icon: 'megaphone', color: ORANGE },
    install_extension: { kind: 'install', icon: 'box', color: VIOLET },
};

/** Icon and colour by what a tool's name speaks of, the first that fits. */
const ABOUT: [RegExp, LookIcon, string][] = [
    [/campaign|offer/, 'megaphone', ORANGE],
    [/tag|label/, 'tag', VIOLET],
    [/contact|member|colleague|group|segment|department/, 'person', TEAL],
    [/conversation|ticket|reply|message/, 'inbox', BLUE],
    [/template|knowledge|note|media|library/, 'file', BLUE],
    [/routine|hours/, 'calendar', INDIGO],
];

/**
 * Changes nobody can take back: a message that is out, a campaign that
 * stopped. Their shortcut asks twice (docs/ASSISTANT.md "What cannot be
 * undone").
 */
export const FINAL_TOOLS: ReadonlySet<string> = new Set([
    'reply_to_conversation',
    'send_ticket_message',
    'send_message',
    'accept_ai_draft',
    'schedule_campaign',
    'resume_campaign',
    'cancel_campaign',
    'send_campaign_test',
    'hand_over_conversations',
    'run_contact_card_action',
    'cancel_approval_request',
    'reject_ai_draft',
]);

/** Of those, the ones that send messages. */
const SENDS = /^(reply_|send_|accept_ai_draft|schedule_campaign|resume_)/;

export function decideLook(tool: string): Look {
    if (KINDS[tool]) return KINDS[tool];
    const [, icon, color] = ABOUT.find(([re]) => re.test(tool)) ?? [
        null,
        'idea' as const,
        INDIGO,
    ];
    const kind = /^create_/.test(tool)
        ? 'create'
        : /^(update|rename)_/.test(tool)
          ? 'change'
          : 'plain';
    return { kind, icon, color };
}

export type Decision = Look & {
    /** "Add Ayşe Örnek to the contacts?" */
    title: string;
    /** "Approve and add" */
    approve: string;
    /** What will happen, in a sentence. */
    effect: string;
    final: boolean;
};

const words = (
    t: Translate,
    kind: DecideKind,
    what: 'title' | 'done' | 'denied',
    part: AssistantPart,
): string => {
    const name = part.subject;
    return name && kind !== 'plain'
        ? t(`assistant.decide.${kind}.${what}` as MessageKey, { name })
        : t(`assistant.decide.plain.${what}`, { tool: toolTitle(t, part) });
};

/** What the card of a waiting change says. */
export function decisionOf(t: Translate, part: AssistantPart): Decision {
    const tool = part.name ?? '';
    const look = decideLook(tool);
    const final = FINAL_TOOLS.has(tool);
    // A campaign without a time starts at once.
    const now = tool === 'schedule_campaign' && !part.args?.scheduled_at;
    const effect = !part.write
        ? t('assistant.decide.effect.nothing')
        : final
          ? t(
                SENDS.test(tool)
                    ? 'assistant.decide.effect.sent'
                    : 'assistant.decide.effect.final',
            )
          : look.kind === 'contact'
            ? t('assistant.decide.effect.contact')
            : t('assistant.decide.effect.change');
    return {
        ...look,
        final,
        title: words(t, look.kind, 'title', part),
        approve: t(
            now
                ? 'assistant.decide.message.approve'
                : (`assistant.decide.${look.kind}.approve` as MessageKey),
        ),
        effect: part.write
            ? `${effect} ${t('assistant.decide.effect.audit')}`
            : effect,
    };
}

/** The one line a decided change becomes. */
export function decidedLine(t: Translate, part: AssistantPart): string {
    const { kind } = decideLook(part.name ?? '');
    return words(t, kind, part.state === 'done' ? 'done' : 'denied', part);
}

type KeyLike = {
    key: string;
    metaKey: boolean;
    ctrlKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    repeat?: boolean;
    isComposing?: boolean;
};

/** What a key asks of the card: ⌘⏎ yes, ⌘⌫ no (Ctrl elsewhere). */
export function decideKey(e: KeyLike): 'yes' | 'no' | null {
    if (e.metaKey === e.ctrlKey || e.altKey || e.shiftKey) return null;
    if (e.repeat || e.isComposing) return null;
    return e.key === 'Enter' ? 'yes' : e.key === 'Backspace' ? 'no' : null;
}
