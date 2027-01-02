import {
    CalendarClock,
    ChartColumn,
    Clock,
    FileText,
    Lightbulb,
    Megaphone,
    Moon,
    Ticket,
    UserPlus,
    type LucideIcon,
} from 'lucide-react-native';

import type { AssistantInfo } from '@/features/assistant/logic';
import { namedIcon, type OraHue } from '@/features/assistant/look';
import type { Translate } from '@/i18n/translate';

import { DAYS, type Day, type Kind, type Options, type Routine } from './logic';

/*
 * The jobs Ora offers ready made, and how a job looks. The first two are
 * the server's own kinds; the others are the member's own tasks, filled in
 * beforehand.
 */

const WORKDAYS = DAYS.slice(0, 5);

type Look = { icon: LucideIcon; hue: string };

const KIND_LOOK: Record<Kind, { icon: LucideIcon; hue: OraHue }> = {
    summary: { icon: Moon, hue: 'indigo' },
    suggestions: { icon: Lightbulb, hue: 'violet' },
    task: { icon: CalendarClock, hue: 'teal' },
};

type TaskJob = {
    key:
        | 'tickets'
        | 'endOfDay'
        | 'campaigns'
        | 'newContacts'
        | 'templates'
        | 'weekly';
    icon: LucideIcon;
    hue: OraHue;
    days: readonly Day[];
    time: string;
    /** The tools it reads with, by their pack. */
    needs: readonly string[];
    /** It writes the contacts to a file: the member must be allowed to export them. */
    file?: boolean;
};

const TASKS: readonly TaskJob[] = [
    {
        key: 'tickets',
        icon: Ticket,
        hue: 'orange',
        days: WORKDAYS,
        time: '10:00',
        needs: ['support'],
    },
    {
        key: 'endOfDay',
        icon: Clock,
        hue: 'pink',
        days: WORKDAYS,
        time: '17:30',
        needs: ['inbox'],
    },
    {
        key: 'campaigns',
        icon: Megaphone,
        hue: 'violet',
        days: ['mon'],
        time: '09:30',
        needs: ['campaigns'],
    },
    {
        key: 'newContacts',
        icon: UserPlus,
        hue: 'blue',
        days: ['fri'],
        time: '17:00',
        needs: ['contacts'],
        file: true,
    },
    {
        key: 'templates',
        icon: FileText,
        hue: 'cyan',
        days: ['mon'],
        time: '09:00',
        needs: ['templates'],
    },
    {
        key: 'weekly',
        icon: ChartColumn,
        hue: 'green',
        days: ['mon'],
        time: '09:00',
        needs: ['inbox', 'campaigns'],
    },
];

/** What the editor opens filled with. */
export type Draft = {
    title?: string;
    instructions?: string;
    days?: readonly Day[];
    time?: string;
};

export type Job = {
    /** Unique, and the end of its button's id. */
    key: string;
    kind: Kind;
    name: string;
    about: string;
    look: Look;
    draft: Draft;
};

const KIND_DRAFT = {
    summary: { days: WORKDAYS, time: '08:30' },
    suggestions: { days: ['mon'], time: '08:30' },
} as const satisfies Record<string, Draft>;

/**
 * What can be added: only what the member's role allows, and nothing they
 * have already. `tools` are Ora's tools for this member; while they are not
 * known the jobs that need them stay out.
 */
export function readyJobs(
    t: Translate,
    options: Options,
    routines: readonly Routine[],
    tools: AssistantInfo['tools'] | undefined,
    mayExport: boolean,
): Job[] {
    const may = (kind: Kind) => options.kinds.some((k) => k.kind === kind);
    const kinds = (['summary', 'suggestions'] as const)
        .filter((k) => may(k) && !routines.some((r) => r.kind === k))
        .map((kind): Job => ({
            key: kind,
            kind,
            name: t(`routines.kinds.${kind}`),
            about: t(`routines.short.${kind}`),
            look: KIND_LOOK[kind],
            draft: KIND_DRAFT[kind],
        }));
    if (!may('task') || !tools) return kinds;
    const packs = new Set(tools.map((x) => x.category));
    const tasks = TASKS.flatMap((j): Job[] => {
        const name = t(`routines.jobs.${j.key}.name`);
        if (
            !j.needs.every((n) => packs.has(n)) ||
            (j.file && !mayExport) ||
            routines.some((r) => r.kind === 'task' && r.title === name)
        )
            return [];
        return [
            {
                key: j.key,
                kind: 'task',
                name,
                about: t(`routines.jobs.${j.key}.about`),
                look: j,
                draft: {
                    title: name,
                    instructions: t(`routines.jobs.${j.key}.text`),
                    days: j.days,
                    time: j.time,
                },
            },
        ];
    });
    // The night summary first, the profiles' suggestions near the end.
    const at = kinds.findIndex((k) => k.kind === 'suggestions');
    return at < 0
        ? [...kinds, ...tasks]
        : [
              ...kinds.slice(0, at),
              ...tasks.slice(0, 5),
              ...kinds.slice(at),
              ...tasks.slice(5),
          ];
}

/**
 * A job's icon and colour: the server's when it sends them, a ready job's
 * by its name, its kind's otherwise.
 */
export function jobLook(t: Translate, r: { kind: Kind; title: string }): Look {
    const given = r as { icon?: unknown; color?: unknown };
    const ready =
        r.kind === 'task'
            ? TASKS.find((j) => t(`routines.jobs.${j.key}.name`) === r.title)
            : undefined;
    const own = ready ?? KIND_LOOK[r.kind] ?? KIND_LOOK.task;
    return {
        icon: namedIcon(given.icon) ?? own.icon,
        hue:
            typeof given.color === 'string' && given.color
                ? given.color
                : own.hue,
    };
}
