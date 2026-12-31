import { render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/design/theme';
import { OraLive } from '@/features/assistant/ora-icon';
import {
    chatFacts,
    endedWell,
    NO_FACTS,
    ORA_STATES,
    oraState,
} from '@/features/assistant/ora-state';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';

declare const require: (id: string) => {
    [k: string]: Record<string, unknown>;
};

const LOCALES = ['tr', 'en', 'de', 'fr', 'es', 'it'];
const OLD =
    /\bai[- ]assistant|(\bai|yapay zek[aâ]) asistan|ki-assistent|assistant (d.)?ia\b|asistente (de )?ia\b|assistente (di )?ia\b/i;

function texts(o: unknown, path = ''): [string, string][] {
    if (typeof o === 'string') return [[path, o]];
    if (!o || typeof o !== 'object') return [];
    return Object.entries(o).flatMap(([k, v]) =>
        texts(v, path ? `${path}.${k}` : k),
    );
}

test.each(LOCALES)('%s: the app says Ora, not the old name', (locale) => {
    const m = require(`../i18n/messages/${locale}`)[locale];
    const all = texts(m);
    expect(all.length).toBeGreaterThan(500);
    expect(all.filter(([, v]) => OLD.test(v)).map(([k]) => k)).toEqual([]);
    const get = (k: string) => all.find(([x]) => x === k)?.[1];
    expect(get('nav.assistant')).toBe('Ora');
    expect(get('notifications.categories.assistant')).toBe('Ora');
    for (const s of ORA_STATES)
        expect(get(`assistant.state.${s}`)).toBeTruthy();
});

test.each(ORA_STATES)('the icon draws %s', async (state) => {
    await render(
        <PreferencesProvider initial={defaultPreferences}>
            <ThemeProvider>
                <OraLive state={state} size={24} />
            </ThemeProvider>
        </PreferencesProvider>,
    );
    expect(
        screen.getByTestId(`ora-${state}`, { includeHiddenElements: true }),
    ).toBeTruthy();
});

test('the most important state shows', () => {
    const f = { ...NO_FACTS, approvals: 1, working: true, done: true };
    expect(oraState(f)).toBe('approval');
    expect(oraState({ ...f, questions: 1 })).toBe('question');
    expect(oraState({ ...f, questions: 1, problem: true })).toBe('problem');
    expect(oraState({ ...f, problem: true, off: true })).toBe('off');
    expect(oraState({ ...NO_FACTS, done: true, news: true })).toBe('done');
    expect(oraState(NO_FACTS)).toBe('idle');
});

test('an open question of the chat is not on the icon yet', () => {
    const facts = chatFacts({
        available: true,
        running: false,
        error: null,
        messages: [{ parts: [{ type: 'question' }] }],
    });
    expect(oraState({ ...NO_FACTS, ...facts })).toBe('idle');
});

test('a run that ends with a question is not done', () => {
    const done = (parts: object[]) =>
        ({
            event: 'done',
            data: { message: { status: 'complete', parts } },
        }) as never;
    expect(endedWell(done([{ type: 'text', text: 'x' }]))).toBe(true);
    expect(
        endedWell(done([{ type: 'question', question: { state: 'open' } }])),
    ).toBe(false);
});
