import {
    BookUser,
    Bot,
    CalendarDays,
    ChartColumn,
    Clock,
    FileText,
    Hash,
    Inbox,
    LifeBuoy,
    Megaphone,
    MessageSquareText,
    Puzzle,
    Settings2,
    ShoppingBag,
    Tag,
    Truck,
    UserPlus,
    type LucideIcon,
} from 'lucide-react-native';

import { HUES, parseHex } from '@/design/color';

import type { AssistantThread, SuggestionKey } from './logic';

/*
 * The colours and icons of Ora's screens. Pure: unit-tested. `IconBox` makes
 * the soft fill and the readable icon out of a colour.
 */

/** The colours a chat can have, as in the panel, and grey for none. */
const COLORS = {
    ...HUES,
    cyan: '#0E7490',
    green: '#4D7C0F',
    grey: '#5A5C65',
} as const;
export type OraHue = keyof typeof COLORS;

/** Names a colour can also arrive under. */
const ALSO: Record<string, OraHue> = {
    purple: 'violet',
    red: 'pink',
    lime: 'green',
    amber: 'orange',
};

const has = (o: object, key: string) =>
    Object.prototype.hasOwnProperty.call(o, key);

/** The hex of a named colour or of one a person chose (`#rrggbb`). */
export function colorOf(hue: string): string {
    if (parseHex(hue)?.a === 1) return hue;
    if (has(COLORS, hue)) return COLORS[hue as OraHue];
    return COLORS[has(ALSO, hue) ? ALSO[hue]! : 'grey'];
}

/** The icons a chat can have; one this version does not know is plain. */
const THREAD_ICONS: Record<string, LucideIcon> = {
    inbox: Inbox,
    message: MessageSquareText,
    megaphone: Megaphone,
    campaign: Megaphone,
    contact: BookUser,
    contacts: BookUser,
    'user-plus': UserPlus,
    users: BookUser,
    template: FileText,
    'file-text': FileText,
    file: FileText,
    support: LifeBuoy,
    'life-buoy': LifeBuoy,
    chart: ChartColumn,
    order: ShoppingBag,
    'shopping-bag': ShoppingBag,
    truck: Truck,
    shipping: Truck,
    calendar: CalendarDays,
    clock: Clock,
    tag: Tag,
    hash: Hash,
    number: Hash,
    bot: Bot,
    puzzle: Puzzle,
    extension: Puzzle,
    settings: Settings2,
};

/** The icon for a name from the server, if this version has it. */
export const namedIcon = (name: unknown): LucideIcon | undefined =>
    typeof name === 'string' && has(THREAD_ICONS, name)
        ? THREAD_ICONS[name]
        : undefined;

/**
 * What a newer server adds to a chat; all of it can be missing. Today's
 * sends `waiting`; an icon and a colour show as soon as one sends them.
 */
type Dressed = AssistantThread & {
    icon?: unknown;
    color?: unknown;
    /** Ora waits for the member in it: an approval or a question. */
    waiting?: unknown;
};

/** A chat's icon, colour and waiting dot; plain from an older server. */
export function threadLook(th: AssistantThread | undefined): {
    icon: LucideIcon;
    hue: string;
    waiting: boolean;
} {
    const d = (th ?? {}) as Partial<Dressed>;
    return {
        icon: namedIcon(d.icon) ?? MessageSquareText,
        hue: typeof d.color === 'string' && d.color ? d.color : 'grey',
        waiting: d.waiting === true,
    };
}

export const SUGGESTION_LOOK: Record<
    SuggestionKey,
    { icon: LucideIcon; hue: OraHue }
> = {
    unread: { icon: Inbox, hue: 'indigo' },
    campaigns: { icon: Megaphone, hue: 'orange' },
    contacts: { icon: UserPlus, hue: 'blue' },
    templates: { icon: FileText, hue: 'pink' },
    supportTickets: { icon: LifeBuoy, hue: 'cyan' },
    aiProfiles: { icon: Hash, hue: 'green' },
    aiProfileHandoff: { icon: Bot, hue: 'violet' },
    supportWaiting: { icon: LifeBuoy, hue: 'teal' },
    extensions: { icon: Puzzle, hue: 'violet' },
    installedExtensions: { icon: Puzzle, hue: 'teal' },
};

const FILL: readonly OraHue[] = [
    'cyan',
    'violet',
    'blue',
    'orange',
    'teal',
    'pink',
];
/** The colour of a question's nth choice. */
export const optionHue = (i: number): OraHue => FILL[i % FILL.length]!;
