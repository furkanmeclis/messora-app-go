import type { MessageKey, Translate } from '../i18n/translate.ts';
import type { InboxMessage, PhoneNumber, Schemas } from './types.ts';

/**
 * Coexistence: a number that stays in the WhatsApp Business app on the
 * phone while Messora uses it too. Its address book and chat history are
 * transferred once; messages written on the phone show up in the inbox.
 */

/** Where the transfer of the chat history stands, for the channel page. */
export type HistoryState =
    | Schemas['HistoryImport']['status']
    | Exclude<Schemas['CoexistenceSyncState'], 'requested'>;

type SyncState = Schemas['CoexistenceSyncState'];

const HISTORY = new Set<string>([
    'waiting',
    'running',
    'done',
    'declined',
    'pending',
    'transferred_earlier',
    'requested_elsewhere',
    'failed',
]);

const CONTACTS = new Set<string>([
    'pending',
    'requested',
    'transferred_earlier',
    'requested_elsewhere',
    'failed',
]);

/**
 * The state of the history: what arrived, or why nothing does. null for an
 * ordinary number and for a state this version does not know.
 */
export function historyState(n: PhoneNumber): HistoryState | null {
    const asked = n.coexistence_sync?.history;
    const s: string | undefined =
        n.history_import?.status ?? (asked === 'requested' ? 'waiting' : asked);
    return s && HISTORY.has(s) ? (s as HistoryState) : null;
}

export function historyText(t: Translate, n: PhoneNumber): string | null {
    const s = historyState(n);
    return (
        s &&
        t(`channels.phoneApp.historyStates.${s}` as MessageKey, {
            progress: n.history_import?.progress ?? 0,
        })
    );
}

export function contactsText(t: Translate, n: PhoneNumber): string | null {
    const s: SyncState | undefined = n.coexistence_sync?.contacts;
    return s && CONTACTS.has(s)
        ? t(`channels.phoneApp.contactStates.${s}` as MessageKey)
        : null;
}

/** How the page refreshes itself: every so often, at most so many times. */
export type PollPlan = {
    every: number;
    times: number;
    /** Changes with the progress, which starts the count again. */
    key: string;
};

/**
 * The refreshing of the channel page: quick while a history is coming in,
 * slow while WhatsApp has sent nothing yet, none once everything settled.
 * Ten minutes without a change end it as well.
 */
export function pollPlan(numbers: readonly PhoneNumber[]): PollPlan | null {
    const states = numbers.map(historyState);
    const key = numbers
        .map((n, i) => `${states[i]}:${n.history_import?.progress ?? ''}`)
        .join();
    if (states.includes('running')) return { every: 5_000, times: 120, key };
    if (
        states.includes('waiting') ||
        states.includes('pending') ||
        numbers.some((n) => n.coexistence_sync?.contacts === 'pending')
    )
        return { every: 30_000, times: 20, key };
    return null;
}

/** Whether somebody wrote m in the WhatsApp Business app. */
export function fromPhone(m: Pick<InboxMessage, 'source'>): boolean {
    return m.source === 'phone';
}

/** Whether m was edited and is still there. */
export function isEdited(
    m: Pick<InboxMessage, 'edited_at' | 'revoked_at'>,
): boolean {
    return !!m.edited_at && !m.revoked_at;
}

/**
 * The entry the imported chat ends with, oldest first; -1 without one.
 * One line there says it, instead of a marker on every old message.
 */
export function importEnd(
    entries: readonly ({ source: string } | undefined)[],
): number {
    return entries.findLastIndex((e) => e?.source === 'history');
}

/** The name in the phone's address book, when it differs from the name. */
export function addressBookName(
    c: Pick<Schemas['Contact'], 'name' | 'address_book_name'>,
): string {
    const book = c.address_book_name?.trim() ?? '';
    return book === c.name.trim() ? '' : book;
}

/** What marking an onboarding abandoned does, its losses first. */
export function abandonText(
    t: Translate,
    o: Pick<Schemas['PlatformOnboarding'], 'cancel_loses_data'>,
): string {
    const body = t('admin.onboardings.abandonBody');
    return o.cancel_loses_data
        ? `${t('admin.onboardings.losesData')} ${body}`
        : body;
}
