import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import {
    abandonText,
    addressBookName,
    contactsText,
    fromPhone,
    historyState,
    historyText,
    importEnd,
    isEdited,
    pollPlan,
} from './coexistence.ts';
import { canReact } from './reactions.ts';
import { createTranslator } from '../i18n/translate.ts';
import type { InboxMessage, PhoneNumber, Schemas } from './types.ts';

// The dictionaries import each other without file extensions.
registerHooks({
    resolve(specifier, context, next) {
        try {
            return next(specifier, context);
        } catch (err) {
            if (!specifier.startsWith('.')) throw err;
            try {
                return next(`${specifier}.ts`, context);
            } catch {
                return next(`${specifier}/index.ts`, context);
            }
        }
    },
});

const { en } = await import('../i18n/messages/en/index.ts');
const { tr } = await import('../i18n/messages/tr/index.ts');
const tEn = createTranslator(en, 'en');
const tTr = createTranslator(tr, 'tr');

type Sync = Schemas['CoexistenceSync'];
type Import = Schemas['HistoryImport'];

const number = (history?: Partial<Import>, sync?: Partial<Sync>) =>
    ({
        id: 'p1',
        coexistence: true,
        coexistence_sync: {
            contacts: 'requested',
            history: 'requested',
            until: null,
            ...sync,
        },
        history_import: history && {
            status: 'waiting',
            progress: 0,
            messages: 0,
            contacts: 0,
            finished_at: null,
            ...history,
        },
    }) as unknown as PhoneNumber;

test('the import state: running 40%, done, declined', () => {
    const running = number({ status: 'running', progress: 40 });
    assert.equal(historyState(running), 'running');
    assert.equal(historyText(tEn, running), 'coming in, 40%');
    assert.equal(historyText(tTr, running), 'aktarılıyor, %40');
    assert.equal(
        historyText(tTr, number({ status: 'done', progress: 100 })),
        'aktarıldı',
    );
    assert.equal(
        historyText(tTr, number({ status: 'declined' })),
        'telefonda paylaşılmadı',
    );
    assert.match(
        historyText(tTr, number({ status: 'waiting' }))!,
        /telefondan bekleniyor/,
    );
});

test('without an import the request to the phone says why', () => {
    for (const s of [
        'pending',
        'transferred_earlier',
        'requested_elsewhere',
        'failed',
    ] as const) {
        assert.equal(historyState(number(undefined, { history: s })), s);
        assert.ok(historyText(tTr, number(undefined, { history: s })));
        assert.ok(contactsText(tTr, number(undefined, { contacts: s })));
    }
    // Requested and nothing has come yet.
    assert.equal(historyState(number()), 'waiting');
    // What arrived wins over the state of the request.
    assert.equal(
        historyState(
            number({ status: 'done' }, { history: 'transferred_earlier' }),
        ),
        'done',
    );
    // A state of a later server, and a number without any: nothing is said.
    assert.equal(
        historyState(number({ status: 'paused' as Import['status'] })),
        null,
    );
    assert.equal(
        historyState({ id: 'p', coexistence: false } as PhoneNumber),
        null,
    );
});

test('the page polls while something is coming, and then stops', () => {
    const running = pollPlan([number({ status: 'running', progress: 40 })]);
    assert.equal(running?.every, 5_000);
    // Progress starts the count again; without it the polling gives up.
    assert.notEqual(
        running?.key,
        pollPlan([number({ status: 'running', progress: 41 })])?.key,
    );
    assert.ok(running!.times > 0 && Number.isFinite(running!.times));
    const waiting = pollPlan([number({ status: 'waiting' })]);
    assert.ok(waiting!.every > running!.every);
    assert.ok(Number.isFinite(waiting!.times));
    for (const s of ['done', 'declined'] as const)
        assert.equal(pollPlan([number({ status: s })]), null);
    assert.equal(
        pollPlan([
            number(undefined, { contacts: 'failed', history: 'failed' }),
        ]),
        null,
    );
    assert.equal(pollPlan([{ id: 'p' } as PhoneNumber]), null);
    // One number still running keeps the page going.
    assert.equal(
        pollPlan([
            number({ status: 'done' }),
            number({ status: 'running', progress: 1 }),
        ])?.every,
        5_000,
    );
});

const message = (extra: object) =>
    ({
        id: 'm',
        direction: 'outbound',
        type: 'text',
        body: 'Merhaba',
        status: 'sent',
        wamid: 'wamid.1',
        source: 'panel',
        ...extra,
    }) as unknown as InboxMessage;

test('only messages written on the phone carry the marker', () => {
    assert.equal(fromPhone(message({ source: 'phone' })), true);
    assert.equal(fromPhone(message({ source: 'panel' })), false);
    // The past has the divider instead of a marker on every bubble.
    assert.equal(fromPhone(message({ source: 'history' })), false);
});

test('the divider follows the last imported message', () => {
    const h = { source: 'history' };
    const p = { source: 'phone' };
    assert.equal(importEnd([h, h, p, undefined]), 1);
    assert.equal(importEnd([h, undefined, h]), 2);
    assert.equal(importEnd([p, undefined]), -1);
});

test('edited and deleted messages', () => {
    const at = '2026-12-15T10:00:00Z';
    assert.equal(isEdited(message({ edited_at: at })), true);
    assert.equal(isEdited(message({ edited_at: at, revoked_at: at })), false);
    assert.equal(isEdited(message({})), false);
    // WhatsApp has nothing left to react to or quote.
    assert.equal(canReact(message({}), true), true);
    assert.equal(canReact(message({ revoked_at: at }), true), false);
});

test('the address book name shows when it says something else', () => {
    const c = (name: string, book?: string) =>
        addressBookName({ name, address_book_name: book });
    assert.equal(c('Ayşe Demir', 'Ayşe kuaför'), 'Ayşe kuaför');
    assert.equal(c('', 'Ayşe'), 'Ayşe');
    assert.equal(c('Ayşe', ' Ayşe '), '');
    assert.equal(c('Ayşe'), '');
});

test('abandoning warns when contacts and chats on their way are lost', () => {
    const plain = abandonText(tTr, { cancel_loses_data: false });
    const loses = abandonText(tTr, { cancel_loses_data: true });
    assert.doesNotMatch(plain, /sohbet/);
    assert.ok(loses.startsWith(tTr('admin.onboardings.losesData')));
    assert.ok(loses.endsWith(plain));
    assert.match(
        tTr('admin.onboardings.losesData'),
        /kaybolur.*yeniden istenemez/,
    );
});
