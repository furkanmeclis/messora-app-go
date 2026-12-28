import { fold } from '../i18n/text.ts';
import type { Translate } from '../i18n/translate';
import type { Schemas } from './types';

/**
 * Automatic replies: the settings form and the reasons shown in the chat.
 * Pure functions: unit-tested.
 */

export type AutoReplies = Schemas['AutoReplies'];
export type AutoReplySettings = Schemas['AutoReplySettings'];
export type AutoReplyDetection = Schemas['AutoReplyDetection'];
export type MessageAutoReply = Schemas['MessageAutoReply'];

export const inputOf = (a: AutoReplies): AutoReplySettings => ({
    mode: a.mode,
    detection: a.detection,
    effects: a.effects,
    ai: a.ai,
});

/** How many signals are on. */
export const signalsOn = (d: AutoReplyDetection): number =>
    [d.timing.enabled, d.phrases.enabled, d.repeated, d.not_read].filter(
        Boolean,
    ).length;

/** d with no more agreeing signals asked for than are on. */
export function clampSignals(d: AutoReplyDetection): AutoReplyDetection {
    const max = Math.max(1, signalsOn(d));
    return d.min_signals > max ? { ...d, min_signals: max } : d;
}

/** A phrase as it is compared: no case, accents or punctuation. */
export const phraseKey = (s: string): string =>
    fold(s)
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();

export type PhraseGroup = {
    language: string;
    phrases: string[];
    /** Ready phrases the company took out. */
    missing: string[];
};

/** The list split into the company's own and the ready ones by language. */
export function groupPhrases(
    list: readonly string[],
    ready: AutoReplies['default_phrases'],
): { own: string[]; groups: PhraseGroup[] } {
    const have = new Set(list.map(phraseKey));
    const known = new Set(ready.flatMap((r) => r.phrases.map(phraseKey)));
    return {
        own: list.filter((p) => !known.has(phraseKey(p))),
        groups: ready.map((r) => ({
            language: r.language,
            phrases: r.phrases.filter((p) => have.has(phraseKey(p))),
            missing: r.phrases.filter((p) => !have.has(phraseKey(p))),
        })),
    };
}

/** Why a message is labelled, in one line each. */
export function autoReplyReasons(a: MessageAutoReply, t: Translate): string[] {
    const out: string[] = [];
    if (a.decided_by !== 'signals')
        out.push(t(`autoReplies.chat.reasons.${a.decided_by}`));
    // A person's word needs no signals beside it.
    if (a.decided_by === 'agent' || a.decided_by === 'same_text') return out;
    for (const s of a.signals) {
        if (s === 'timing')
            out.push(
                a.delay_seconds == null
                    ? t('autoReplies.chat.reasons.timingPlain')
                    : t('autoReplies.chat.reasons.timing', {
                          count: a.delay_seconds,
                      }),
            );
        else if (s === 'phrase')
            out.push(
                a.phrase
                    ? t('autoReplies.chat.reasons.phrase', { phrase: a.phrase })
                    : t('autoReplies.chat.reasons.phrasePlain'),
            );
        else if (s === 'repeated' || s === 'not_read')
            out.push(t(`autoReplies.chat.reasons.${s}`));
    }
    return out;
}

/** Whether a member can say that a message is (or is no) automatic reply. */
export const canCorrect = (m: Schemas['InboxMessage']): boolean =>
    m.direction === 'inbound' &&
    m.type === 'text' &&
    !!m.body &&
    !m.revoked_at &&
    !m.reply_to_wamid;
