import { jobLook, readyJobs } from '@/features/routines/jobs';
import type { Options, Routine } from '@/features/routines/logic';
import {
    changeTone,
    comparedWith,
    sinceYesterday,
    splitComment,
    unevenPeriods,
    type Summary,
} from '@/features/routines/night';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

const t = createTranslator(dictionaries.en, 'en');
const day = (n: number, count?: number) => ({
    from: `2027-01-0${n}T05:30:00Z`,
    to: `2027-01-0${n + 1}T05:30:00Z`,
    items: count === undefined ? [] : [{ key: 'waiting', count, link: '' }],
});
const summary = (before?: Summary['before'], at = 4): Summary => ({
    ...day(at, 5),
    reasons: [],
    questions: [],
    comment: '',
    before,
});

describe('a night summary against the ones before it', () => {
    test('nothing is compared without an earlier one', () => {
        expect(comparedWith(summary(), 'waiting')).toBeNull();
        expect(comparedWith(summary([]), 'waiting')).toBeNull();
        expect(sinceYesterday(summary())).toBe(false);
        expect(unevenPeriods(summary())).toBe(false);
    });

    test('a figure left out was 0', () => {
        expect(
            comparedWith(summary([day(1, 2), day(2), day(3, 3)]), 'waiting'),
        ).toEqual({ counts: [2, 0, 3, 5], change: 2 });
    });

    test('more is worse, but for the answers of Ora', () => {
        expect(changeTone('waiting', 1)).toBe('worse');
        expect(changeTone('waiting', -1)).toBe('better');
        expect(changeTone('waiting', 0)).toBe('neither');
        expect(changeTone('ai_replies', -4)).toBe('neither');
    });

    test('yesterday only when both cover a day, a day apart', () => {
        expect(sinceYesterday(summary([day(3)]))).toBe(true);
        expect(sinceYesterday(summary([day(1)]))).toBe(false);
        const weekend = { ...day(3), from: '2027-01-01T05:30:00Z' };
        expect(sinceYesterday(summary([weekend]))).toBe(false);
        expect(unevenPeriods(summary([weekend]))).toBe(true);
        expect(unevenPeriods(summary([day(3)]))).toBe(false);
    });

    test('the comment: its first sentence, and the rest', () => {
        expect(splitComment(' Three wait. Start with the oldest. ')).toEqual([
            'Three wait.',
            'Start with the oldest.',
        ]);
        expect(splitComment('1.5 hours on average')).toEqual([
            '1.5 hours on average',
            '',
        ]);
        expect(splitComment('')).toEqual(['', '']);
    });
});

describe('ready jobs', () => {
    const options = {
        timezone: 'Europe/Istanbul',
        kinds: ['summary', 'suggestions', 'task'].map((kind) => ({
            kind,
            credits_per_run: null,
            measured: false,
        })),
    } as unknown as Options;
    const tools = [
        'inbox',
        'contacts',
        'campaigns',
        'templates',
        'support',
    ].map((category) => ({
        name: category,
        title: category,
        category,
        write: false,
    }));
    const keys = (
        routines: Partial<Routine>[] = [],
        x: typeof tools | undefined = tools,
        mayExport = true,
    ) =>
        readyJobs(t, options, routines as Routine[], x, mayExport).map(
            (j) => j.key,
        );

    test('all eight, and only what the member may do', () => {
        expect(keys()).toEqual([
            'summary',
            'tickets',
            'endOfDay',
            'campaigns',
            'newContacts',
            'templates',
            'suggestions',
            'weekly',
        ]);
        expect(keys([], tools, false)).not.toContain('newContacts');
        expect(
            keys(
                [],
                tools.filter((x) => x.category === 'inbox'),
            ),
        ).toEqual(['summary', 'endOfDay', 'suggestions']);
        expect(
            readyJobs(t, options, [], undefined, true).map((j) => j.key),
        ).toEqual(['summary', 'suggestions']);
    });

    test('one that is there already is not offered again', () => {
        expect(
            keys([
                { kind: 'summary', title: '' },
                { kind: 'task', title: t('routines.jobs.weekly.name') },
            ]),
        ).not.toEqual(expect.arrayContaining(['summary']));
        expect(
            keys([{ kind: 'task', title: t('routines.jobs.weekly.name') }]),
        ).not.toContain('weekly');
    });

    test('a job looks as the server says, as its ready job, or as its kind', () => {
        const ready = { kind: 'task', title: 'Weekly report' } as const;
        expect(jobLook(t, ready).hue).toBe('green');
        expect(jobLook(t, { kind: 'task', title: 'Mine' }).hue).toBe('teal');
        expect(jobLook(t, { kind: 'summary', title: '' }).hue).toBe('indigo');
        const given = { ...ready, color: '#DB2777' };
        expect(jobLook(t, given).hue).toBe('#DB2777');
    });
});
