import type { Translate } from '../i18n/translate.ts';

/**
 * What WhatsApp says about a message it does not pass on
 * (InboxMessage.unsupported_kind), as far as there is a text of its own.
 */
const KINDS = [
    'revoke',
    'edit',
    'pin',
    'keep_in_chat',
    'poll_update',
    'poll_creation',
    'gif',
    'group_invite',
] as const;

/** Only events: nobody has to answer them (docs/WHATSAPP.md). */
const NOTICES: readonly string[] = [
    'revoke',
    'edit',
    'pin',
    'keep_in_chat',
    'poll_update',
];

/** The short text of an unsupported message, also of a kind not known yet. */
export function unsupportedText(t: Translate, kind?: string | null): string {
    const known = KINDS.find((k) => k === kind);
    return t(`inbox.unsupported.${known ?? 'other'}`);
}

/** Whether m only says that something happened to another message. */
export function isNotice(m: {
    type: string;
    unsupported_kind?: string | null;
}): boolean {
    return (
        m.type === 'unsupported' && NOTICES.includes(m.unsupported_kind ?? '')
    );
}
