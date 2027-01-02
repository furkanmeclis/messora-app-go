import type { MessageKey, Translate } from '@/i18n/translate';

import { approvalFacts, toolTitle, type Fact, type Words } from './facts';
import type { AssistantPart } from './logic';

/*
 * What an approval card says: the question, whom or what it is about, the
 * message as the customer will read it, the figures, and every other
 * argument as a fact. Nothing of the call is left out; a part that is drawn
 * on its own is only not repeated in the list. Pure: unit-tested.
 */

/** What approving does; the button and the note under it follow. */
export type Act = 'send' | 'start' | 'add' | 'install' | 'change' | 'run';

const SENDS = new Set([
    'reply_to_conversation',
    'send_message',
    'send_ticket_message',
    'reply_to_support_ticket',
    'send_campaign_test',
]);

export function actOf(tool: string): Act {
    if (SENDS.has(tool)) return 'send';
    if (tool === 'schedule_campaign' || tool === 'resume_campaign')
        return 'start';
    if (tool === 'install_extension') return 'install';
    if (/^(create|add)_/.test(tool)) return 'add';
    if (/^(update|set|rename|tag|group|assign|transfer|link)_/.test(tool))
        return 'change';
    return 'run';
}

/** Whom a call is about, by the argument that says so. */
const PERSON = ['contactId', 'contact_id', 'conversationId', 'conversation_id'];

export type Approval = {
    act: Act;
    question: string;
    /** The person, and a second line (a phone number). */
    person: { name: string; line: string } | null;
    /** The message as written. */
    message: string | null;
    /** People, cost and credits, shown large. */
    figures: Fact[];
    facts: Fact[];
};

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function approvalOf(w: Words, part: AssistantPart): Approval {
    const tool = part.name ?? '';
    const act = actOf(tool);
    const args: Record<string, unknown> = { ...(part.args ?? {}) };
    const recordOf = (key: string) => {
        const id = str(args[key]);
        return id ? w.records?.find((r) => r.id === id)?.name.trim() : '';
    };

    let person: Approval['person'] = null;
    if (tool === 'create_contact') {
        const name = str(args.name);
        if (name) {
            person = { name, line: str(args.phone) };
            delete args.name;
            if (person.line) delete args.phone;
        }
    } else
        for (const key of PERSON) {
            const name = recordOf(key);
            if (!name) continue;
            person = { name, line: '' };
            delete args[key];
            break;
        }

    let message: string | null = null;
    if (act === 'send')
        for (const key of ['text', 'body']) {
            if (!str(args[key])) continue;
            message = str(args[key]);
            delete args[key];
            break;
        }

    const name =
        person?.name ||
        (act === 'install' ? part.extension?.name : undefined) ||
        recordOf('campaignId') ||
        recordOf('campaign_id') ||
        '';
    const asks = name ? ASKS[tool] : undefined;
    const figures = approvalFacts(w, tool, {});
    return {
        act,
        question: asks
            ? w.t(asks, { name })
            : act === 'send'
              ? w.t('assistant.approval.askSend')
              : w.t('assistant.approval.ask', { tool: toolTitle(w.t, part) }),
        person,
        message,
        figures,
        facts: approvalFacts(
            { ...w, people: undefined, cost: undefined, credits: undefined },
            tool,
            args,
        ),
    };
}

/** Calls whose question names the person or the record. */
const ASKS: Partial<Record<string, MessageKey>> = {
    create_contact: 'assistant.approval.askContact',
    reply_to_conversation: 'assistant.approval.askSendTo',
    send_message: 'assistant.approval.askSendTo',
    schedule_campaign: 'assistant.approval.askCampaign',
    install_extension: 'assistant.approval.askInstall',
};

/** "Approve and send", and what happens then in one sentence. */
export const approveLabel = (t: Translate, act: Act) =>
    t(`assistant.approval.approveTo.${act}`);
export const approvalNote = (t: Translate, act: Act) =>
    t(
        act === 'send'
            ? 'assistant.approval.noteSend'
            : act === 'start'
              ? 'assistant.approval.noteStart'
              : 'assistant.approval.note',
    );
/** What cannot be taken back is said in red. */
export const isFinal = (act: Act) => act === 'send' || act === 'start';

/** Whether a part is a change that was decided on, not a step of reading. */
export const isDecided = (p: AssistantPart) =>
    p.type === 'tool' &&
    Boolean(p.write) &&
    p.state !== 'pending' &&
    p.state !== 'running';

export type Block =
    | { kind: 'steps'; key: string; parts: AssistantPart[] }
    | { kind: 'part'; key: string; part: AssistantPart };

/** An answer's parts, with the steps that follow each other in one block. */
export function blocksOf(parts: readonly AssistantPart[]): Block[] {
    const out: Block[] = [];
    parts.forEach((part, i) => {
        const key = part.id ?? String(i);
        const step =
            part.type === 'tool' &&
            part.state !== 'pending' &&
            !isDecided(part);
        const last = out[out.length - 1];
        if (!step) out.push({ kind: 'part', key, part });
        else if (last?.kind === 'steps') last.parts.push(part);
        else out.push({ kind: 'steps', key, parts: [part] });
    });
    return out;
}
