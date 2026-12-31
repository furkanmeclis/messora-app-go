import type { MessageKey, Translate } from '../i18n/translate.ts';
import type { InboxMessage, Schemas } from './types.ts';

/** The conversation list and the activity give plain words for these. */
type Written = {
    source?: string;
    sent_by?: string | null;
    author?: InboxMessage['author'];
    connection_author?: InboxMessage['connection_author'];
};

/** Who wrote one of our messages: a person, or what sent it by itself. */
export type Sender =
    | { kind: 'me' }
    | { kind: 'person'; name: string }
    | { kind: 'connected'; author: Schemas['MessageAuthor'] }
    | {
          kind: 'ai' | 'phone' | 'campaign' | 'automation' | 'api' | 'team';
      };

export function senderOf(m: Written, me: string): Sender {
    if (m.connection_author)
        return { kind: 'connected', author: m.connection_author };
    if (m.source === 'ai' || m.sent_by === 'ai') return { kind: 'ai' };
    if (m.sent_by === 'phone' || m.source === 'phone' || m.source === 'history')
        return { kind: 'phone' };
    if (m.source === 'campaign') return { kind: 'campaign' };
    if (m.source === 'automation') return { kind: 'automation' };
    if (m.author)
        return m.author.id === me
            ? { kind: 'me' }
            : { kind: 'person', name: m.author.name };
    // A person whose account is gone.
    if (m.sent_by === 'user' || m.source === 'panel') return { kind: 'team' };
    if (m.sent_by === 'system') return { kind: 'automation' };
    return { kind: 'api' };
}

export function senderName(t: Translate, s: Sender): string {
    if (s.kind === 'me') return t('inbox.quote.you');
    if (s.kind === 'person') return s.name;
    if (s.kind === 'connected') return authorName(t, s.author);
    if (s.kind === 'ai') return t('inbox.ai.aiLabel');
    return t(`inbox.thread.senders.${s.kind}` as MessageKey);
}

/** The name of a system, as it is written everywhere. */
const SYSTEMS = { messora: 'Messora', clickfix: 'ClickFix' };

/** A writer with the system it was written in: "ClickFix · Ali". */
export function authorName(t: Translate, a: Schemas['MessageAuthor']): string {
    if (a.system === 'phone') return t('clickfix.authors.phone');
    // An API key writes under its own name.
    const who =
        a.kind === 'ai'
            ? t('clickfix.authors.ai')
            : a.name ||
              (a.kind === 'automation' ? t('clickfix.authors.automation') : '');
    if (a.system === 'messora') return who || SYSTEMS.messora;
    return [SYSTEMS[a.system], who].filter(Boolean).join(' · ');
}
