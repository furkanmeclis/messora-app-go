import type { Schemas } from '@/api/client';
import type { Translate } from '@/i18n/translate';

type InboxMessage = Schemas['InboxMessage'];

/**
 * "Automatic reply" on a customer's message: a greeting or away message
 * their WhatsApp Business app sent on its own. Mostly a guess, so why it is
 * labelled is said and a member can correct it.
 */
export function autoReplyReasons(t: Translate, m: InboxMessage): string[] {
    const a = m.auto_reply;
    if (!a?.automatic) return [];
    // A person's word needs no signals beside it.
    if (a.decided_by === 'agent' || a.decided_by === 'same_text')
        return [t(`inbox.autoReply.reasons.${a.decided_by}`)];
    const out = a.decided_by === 'ai' ? [t('inbox.autoReply.reasons.ai')] : [];
    for (const s of a.signals) {
        if (s === 'timing')
            out.push(
                a.delay_seconds == null
                    ? t('inbox.autoReply.reasons.timingPlain')
                    : t('inbox.autoReply.reasons.timing', {
                          count: a.delay_seconds,
                      }),
            );
        else if (s === 'phrase')
            out.push(
                a.phrase
                    ? t('inbox.autoReply.reasons.phrase', { phrase: a.phrase })
                    : t('inbox.autoReply.reasons.phrasePlain'),
            );
        else if (s === 'repeated' || s === 'not_read')
            out.push(t(`inbox.autoReply.reasons.${s}`));
    }
    return out;
}

/** Whether a message can be (or stop being) an automatic reply at all. */
export const canCorrect = (m: InboxMessage): boolean =>
    m.direction === 'inbound' &&
    m.type === 'text' &&
    Boolean(m.body) &&
    !m.revoked_at &&
    !m.reply_to_wamid;
