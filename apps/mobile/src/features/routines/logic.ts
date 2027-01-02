import type { Schemas } from '@/api/client';
import { valueWord } from '@/features/assistant/facts';
import type { OpenItem } from '@/features/assistant/newer';
import type { MessageKey, Translate } from '@/i18n/translate';
import { routeForPath } from '@/navigation/deep-links';

/*
 * What Ora does by itself (docs/ASSISTANT.md "Ora's own work"). Pure: the
 * words and rules of the screens.
 */
export type Routine = Schemas['AssistantRoutine'];
export type Run = Schemas['AssistantRoutineRun'];
export type Kind = Schemas['AssistantRoutineKind'];
export type Day = Schemas['AssistantWeekday'];
export type Options = Schemas['AssistantRoutineOptions'];
export type Suggestion = Schemas['AIProfileSuggestion'];

export const DAYS: readonly Day[] = [
    'mon',
    'tue',
    'wed',
    'thu',
    'fri',
    'sat',
    'sun',
];
const WORKDAYS = DAYS.slice(0, 5);

const word = (t: Translate, key: string): string | null => {
    const s = t(key as MessageKey);
    return s === key ? null : s;
};

/** "Mon, Wed", "Weekdays" or "Every day". */
export function daysLabel(t: Translate, days: readonly Day[], intl: string) {
    if (days.length === DAYS.length) return t('routines.everyDay');
    if (
        days.length === WORKDAYS.length &&
        WORKDAYS.every((d) => days.includes(d))
    )
        return t('routines.weekdays');
    const short = new Intl.DateTimeFormat(intl, {
        weekday: 'short',
        timeZone: 'UTC',
    });
    // 1 January 2024 was a Monday.
    return DAYS.flatMap((d, i) =>
        days.includes(d)
            ? [short.format(new Date(Date.UTC(2024, 0, 1 + i)))]
            : [],
    ).join(', ');
}

/** "HH:MM" of what a person typed ("9:30", "09.30"), or null. */
export function parseTime(text: string): string | null {
    const m = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(text.trim());
    return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : null;
}

/** The name of a kind; a task has its own. */
export const nameOf = (t: Translate, r: { kind: Kind; title: string }) =>
    r.title || (word(t, `routines.kinds.${r.kind}`) ?? r.kind);

/** How often it runs in a month, on average. */
export const perMonth = (days: number) => (days * 365) / 7 / 12;

const amount = (n: number, intl: string) =>
    new Intl.NumberFormat(intl, {
        maximumFractionDigits: n < 10 ? 1 : 0,
    }).format(n);

/** About what it uses, before it is added. */
export function creditsText(
    t: Translate,
    perRun: number | null | undefined,
    days: number,
    intl: string,
): string {
    if (perRun === null || perRun === undefined)
        return t('routines.creditsUnknown');
    return t('routines.credits', {
        run: amount(perRun, intl),
        month: amount(perRun * perMonth(days), intl),
    });
}

export const creditsUsed = (t: Translate, credits: number, intl: string) =>
    credits > 0 ? t('routines.used', { credits: amount(credits, intl) }) : '';

/** Why a run did not go through, in the reader's words. */
export const runProblem = (t: Translate, code: string) =>
    word(t, `routines.problems.${code}`) ??
    word(t, `errors.${code}`) ??
    t('routines.problems.generic');

/** "Done", or why not. */
export function runText(t: Translate, run: Run): string {
    const status = word(t, `routines.runStatus.${run.status}`) ?? run.status;
    if (run.waits_for_approval) return `${status}. ${t('routines.waits')}`;
    const told = run.status === 'failed' || run.status === 'skipped';
    return told && run.error_code
        ? `${status}. ${runProblem(t, run.error_code)}`
        : status;
}

export const inWork = (run: Run | undefined) =>
    run?.status === 'queued' || run?.status === 'running';

/** The screen behind a panel path; null when the app has none of its own. */
export function screenOf(link: string): string | null {
    const route = routeForPath(link);
    return route.native ? route.href : null;
}

/** Why the AI handed a conversation over. */
export const reasonLabel = (t: Translate, reason: string) => {
    const own = word(t, `routines.reasons.${reason}`);
    if (own) return own;
    const known = valueWord(t, reason);
    return known === reason ? t('routines.reasons.other') : known;
};

/** A figure's name; null for one this version does not know. */
export const figureLabel = (t: Translate, key: string) =>
    [
        'ai_replies',
        'handovers',
        'waiting',
        'unanswered',
        'team_silent',
    ].includes(key)
        ? word(t, `routines.summary.${key}`)
        : null;

/**
 * The new text of a suggestion cut into what stays and what is added, for
 * the highlight. A text a person edited in the middle is shown as all new.
 */
export function addedPart(
    current: string,
    next: string,
): { kept: string; added: string } {
    const kept = current.trimEnd();
    return next.startsWith(kept)
        ? { kept, added: next.slice(kept.length).trim() }
        : { kept: '', added: next };
}

// ── The greeting ──────────────────────────────────────────────────────────

/** A break after which the member is told what is open. */
export const AWAY_MS = 30 * 60_000;

/** `last` is when the app was last in front; unknown greets nobody. */
export const wasAway = (last: number | null, now: number) =>
    last !== null && now - last >= AWAY_MS;

export type GreetingItem = Schemas['AssistantGreetingItem'];

const GREETED = ['question', 'approval', 'file'] as const;

export type GreetingLine = {
    kind: (typeof GREETED)[number];
    /** Who asked, or what waits. */
    title: string;
    /** The question, the campaign, the file; how many more there are. */
    note: string;
    /** Who asked, for their picture. */
    person?: string;
    campaign: boolean;
    href: string;
    count: number;
};

/**
 * What is open as lines: the newest of a kind by what it is, the others as
 * a number. An older server tells only how many there are. Kinds of a newer
 * server are left out.
 */
export const greetingLines = (
    t: Translate,
    items: readonly OpenItem[],
): GreetingLine[] =>
    items.flatMap((x) => {
        const kind = GREETED.find((k) => k === x.kind);
        if (!kind || x.count <= 0) return [];
        const { count } = x;
        const campaign = /(^|_)campaign(_|$)/.test(x.tool ?? '');
        const named =
            kind === 'question'
                ? x.person && t('routines.greeting.asked', { name: x.person })
                : kind === 'approval'
                  ? x.tool &&
                    t(
                        campaign
                            ? 'routines.greeting.campaign'
                            : 'routines.greeting.change',
                    )
                  : x.text && t('routines.greeting.fileReady');
        return [
            {
                kind,
                title: named || t(`routines.greeting.${kind}`, { count }),
                note: named
                    ? [
                          x.text,
                          x.people
                              ? t('routines.greeting.people', {
                                    count: x.people,
                                })
                              : '',
                          count > 1
                              ? t(`routines.greeting.more.${kind}`, {
                                    count: count - 1,
                                })
                              : '',
                      ]
                          .filter(Boolean)
                          .join(' · ')
                    : '',
                person: named && kind === 'question' ? x.person : undefined,
                campaign,
                href: screenOf(x.link) ?? '/assistant',
                count,
            },
        ];
    });

/** What a greeting calls somebody. */
export const firstName = (name: string | undefined) =>
    name?.trim().split(/\s+/)[0] ?? '';
