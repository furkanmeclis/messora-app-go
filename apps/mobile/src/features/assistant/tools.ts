import {
    BarChart3,
    Bell,
    BookUser,
    Clock,
    Coins,
    FolderOpen,
    Inbox,
    LayoutTemplate,
    Megaphone,
    Search,
    Send,
    Webhook,
    Workflow,
    Wrench,
    type LucideIcon,
} from 'lucide-react-native';

import { stepLabel, triggerLabel } from '@/features/automations/format';
import type { MessageKey, Translate } from '@/i18n/translate';

import type { AssistantPart } from './logic';

/**
 * Tool calls in the reader's words. The assistant's tools are the AI
 * connection's (docs/MCP.md): the API names them in English and passes the
 * arguments of its own operations. Here each has a title in every language,
 * and its arguments become facts ("Category: Utility"). A tool or an
 * argument of a newer API keeps its own words.
 */

const text = (t: Translate, key: string): string | null => {
    const s = t(key as MessageKey);
    return s === key ? null : s;
};

const ICONS: [RegExp, LucideIcon][] = [
    [/^search$/, Search],
    [/overview|insights|stats/, BarChart3],
    [/notification/, Bell],
    [/quiet_hours/, Clock],
    [/meta_rates/, Coins],
    [/quick_repl/, Inbox],
    [/webhook/, Webhook],
    [/automation/, Workflow],
    [/campaign/, Megaphone],
    [/template|offer/, LayoutTemplate],
    [/media/, FolderOpen],
    [/message|phone_number/, Send],
    [/conversation/, Inbox],
    [/contact|tag|group|segment/, BookUser],
];

export const toolIcon = (name?: string): LucideIcon =>
    ICONS.find(([re]) => re.test(name ?? ''))?.[1] ?? Wrench;

export function toolTitle(t: Translate, part: AssistantPart): string {
    return (
        (part.name && text(t, `assistant.tools.${part.name}`)) ||
        part.title ||
        part.name ||
        t('assistant.tool.unknown')
    );
}

/** Which words an argument gets (`assistant.args.*`). */
const ARGS: Record<string, string> = {
    tag_name: 'tag',
    tags: 'tag',
    body: 'text',
    template_name: 'template',
    template_language: 'language',
    lang: 'language',
    discount_text: 'discount',
    starts_at: 'from',
    ends_at: 'until',
    scheduled_at: 'when',
    resume_at: 'when',
    cta_url: 'link',
    url: 'link',
    coupon_code: 'coupon',
    trigger_type: 'trigger',
    ids: 'contacts',
    event_types: 'events',
    components: 'text',
    definition: 'rules',
    opted_out: 'optedOut',
    kind: 'type',
};

/** How a list is cut and drawn, or only for machines: nothing to read. */
const SILENT = new Set([
    'cursor',
    'limit',
    'page',
    'sort',
    'tz',
    'layout',
    'sections',
    'types',
    'source',
    'idempotency_key',
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}$/i;
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d/;

export type ToolFact = { label: string; value: string };

const humanise = (key: string) => {
    const s = key
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/_/g, ' ')
        .toLowerCase()
        .trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
};

function scalar(t: Translate, v: unknown, intl: string): string {
    if (typeof v === 'boolean') return t(v ? 'common.yes' : 'common.no');
    if (typeof v !== 'string') return String(v);
    if (ISO.test(v) && !Number.isNaN(Date.parse(v)))
        return new Intl.DateTimeFormat(intl, {
            dateStyle: 'medium',
            timeStyle: 'short',
        }).format(new Date(v));
    return (
        (/^[A-Za-z_]+$/.test(v) &&
            text(t, `assistant.values.${v.toLowerCase()}`)) ||
        v
    );
}

/**
 * A segment's rules in the API's own words ("tag has vip AND …"): who
 * approves a segment decides on exactly these.
 */
function segmentRules(node: unknown): string {
    const n = (node ?? {}) as Record<string, unknown>;
    const s = Array.isArray(n.rules)
        ? n.rules
              .map((r) => {
                  const inner = segmentRules(r);
                  return Array.isArray((r as { rules?: unknown } | null)?.rules)
                      ? `(${inner})`
                      : inner;
              })
              .join(` ${String(n.op ?? 'and').toUpperCase()} `)
        : [n.field, n.operator, n.value]
              .filter((x) => x !== null && x !== undefined)
              .map((x) => (Array.isArray(x) ? x.join(', ') : String(x)))
              .join(' ');
    return n.not === true ? `NOT (${s})` : s;
}

function describe(t: Translate, key: string, v: unknown, intl: string): string {
    if (key === 'trigger_type' && typeof v === 'string')
        return triggerLabel(t, v);
    if (key === 'definition' && v && typeof v === 'object')
        return segmentRules(v);
    if (Array.isArray(v)) {
        if (key === 'steps')
            return v
                .map((s) =>
                    stepLabel(t, String((s as { type?: string })?.type ?? '')),
                )
                .join(' → ');
        // A template's parts: the words the customer will read.
        const texts = v
            .map((x) => (x as { text?: unknown } | null)?.text)
            .filter((x): x is string => typeof x === 'string');
        if (key === 'components' && texts.length) return texts.join('\n');
        if (
            v.every((x) => typeof x === 'string' && !UUID.test(x)) &&
            v.length <= 12
        )
            return v.map((x) => scalar(t, x, intl)).join(', ');
        return t('assistant.tool.entries', { count: v.length });
    }
    if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        for (const k of ['body', 'text', 'name'])
            if (typeof o[k] === 'string') return o[k];
        return Object.entries(o)
            .filter(([, x]) => x !== null && x !== undefined)
            .map(([k, x]) => {
                const label = labelOf(t, k);
                return `${label}: ${describe(t, k, x, intl)}`;
            })
            .join(', ');
    }
    return scalar(t, v, intl);
}

function labelOf(t: Translate, key: string): string {
    const n = /^var([1-5])$/.exec(key)?.[1];
    if (n) return t('assistant.args.var', { n });
    return text(t, `assistant.args.${ARGS[key] ?? key}`) ?? humanise(key);
}

/**
 * What a call was asked to do, as label and value. `all` is for a call that
 * waits for approval: then nothing is left out, ids included, because the
 * member decides on exactly this. Otherwise ids say nothing and are dropped.
 */
export function toolFacts(
    t: Translate,
    args: Record<string, unknown> | undefined,
    intl: string,
    all = false,
): ToolFact[] {
    const out: ToolFact[] = [];
    for (const [key, v] of Object.entries(args ?? {})) {
        if (v === null || v === undefined || v === '' || SILENT.has(key))
            continue;
        if (typeof v === 'string' && UUID.test(v)) {
            if (all)
                out.push({
                    label: t(
                        key === 'tag_id' || key === 'tagId'
                            ? 'assistant.args.tag'
                            : key === 'template_id'
                              ? 'assistant.args.template'
                              : key === 'assignee_id'
                                ? 'assistant.args.assignee'
                                : 'assistant.args.record',
                    ),
                    value: `…${v.slice(-8)}`,
                });
            continue;
        }
        const value = describe(t, key, v, intl).trim();
        if (value) out.push({ label: labelOf(t, key), value });
    }
    return out;
}

/** The facts in one line, for the closed card. */
export const factLine = (facts: ToolFact[]): string =>
    facts
        .map((f) => f.value.replace(/\s+/g, ' '))
        .join(' · ')
        .slice(0, 160);
