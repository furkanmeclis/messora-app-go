import {
    BarChart3,
    Bell,
    BookUser,
    Bot,
    Clock,
    Coins,
    FolderOpen,
    Inbox,
    LayoutTemplate,
    LifeBuoy,
    Megaphone,
    MessageCircleQuestion,
    Puzzle,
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
    [/question/, MessageCircleQuestion],
    [/extension/, Puzzle],
    [/ai_profile|ai_mode/, Bot],
    [/support/, LifeBuoy],
    [/overview|insights|stats/, BarChart3],
    [/notification/, Bell],
    [/quiet_hours/, Clock],
    [/auto_reply/, Bot],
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

/**
 * An extension's privacy declaration on the approval card, a line each:
 * approving installs it and accepts the declaration for the workspace.
 */
export function privacyLines(
    t: Translate,
    ext: NonNullable<AssistantPart['extension']>,
): string[] {
    const p = ext.privacy;
    const lines = [
        t('assistant.approval.privacy', {
            name: ext.name,
            version: p.version,
        }),
        `${t('market.privacy.role')}: ${p.role}`,
        `${t('market.privacy.flows')}: ${
            p.flows.length === 0
                ? t('market.privacy.noFlows')
                : p.flows
                      .map(
                          (f) =>
                              `${f.purpose} (${f.data.join(', ')}${f.destination ? ` → ${f.destination}` : ''})`,
                      )
                      .join('; ')
        }`,
    ];
    if (p.stored.length > 0)
        lines.push(
            `${t('market.privacy.stored')}: ${p.stored
                .map(
                    (s) =>
                        `${s.purpose ?? s.data.join(', ')} (${t(`market.privacy.forms.${s.form}` as MessageKey)}, ${t(`market.privacy.retention.${s.retention}` as MessageKey)})`,
                )
                .join('; ')}`,
        );
    if (p.not_done.length > 0)
        lines.push(`${t('market.privacy.notDone')}: ${p.not_done.join('; ')}`);
    lines.push(`${t('market.privacy.responsibility')}: ${p.responsibility}`);
    lines.push(
        `${t(p.subprocessor ? 'market.privacy.subprocessor' : 'market.privacy.noSubprocessor')} ${t('assistant.approval.privacyAccept')}`,
    );
    return lines;
}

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
    assignee_id: 'assignee',
    tag_id: 'tag',
    template_id: 'template',
    media_asset_id: 'file',
    image_asset_id: 'file',
    image_media_id: 'file',
    image_url: 'file',
    accepted_warnings: 'warnings',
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

type Obj = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** What is left of a part besides the fields already said. */
const restOf = (t: Translate, o: Obj, said: string[], intl: string): string =>
    Object.entries(o)
        .filter(([k, v]) => !said.includes(k) && v !== null && v !== undefined)
        .map(([k, v]) => `${labelOf(t, k)}: ${describe(t, k, v, intl)}`)
        .join(', ');

/** Where a button leads: what approving it puts in the customer's hand. */
const TARGETS = ['url', 'phone_number', 'example'];

function buttonLine(t: Translate, b: Obj, intl: string): string {
    const type = str(b.type).toLowerCase();
    // An example is a sample of a variable link, but the code of a coupon.
    const target =
        str(b.url) ||
        str(b.phone_number) ||
        (type === 'copy_code' ? [b.example].flat().map(String).join(', ') : '');
    return [
        `${t('assistant.parts.button', { type: scalar(t, type, intl) })}: ${[str(b.text), target].filter(Boolean).join(' → ')}`,
        restOf(t, b, ['type', 'text', ...TARGETS], intl),
    ]
        .filter(Boolean)
        .join(', ');
}

/**
 * A template's parts, a line each: what the customer will read, see and
 * tap. Samples of the variables are left out, they are only for Meta.
 */
function templateLines(t: Translate, parts: unknown[], intl: string): string[] {
    return parts.flatMap((p) => {
        const c = (p ?? {}) as Obj;
        const type = str(c.type).toLowerCase();
        const said = ['type', 'text', 'format', 'example', 'buttons', 'cards'];
        const rest = restOf(t, c, said, intl);
        const line = (label: string, ...words: string[]) => {
            const value = [...words, rest].filter(Boolean).join(', ');
            return label && value ? `${label}: ${value}` : value || label;
        };
        const out: string[] = [];
        if (type === 'header') {
            const format = str(c.format).toLowerCase();
            const ex = (c.example ?? {}) as Obj;
            out.push(
                line(
                    t('assistant.parts.header'),
                    format && format !== 'text' ? scalar(t, format, intl) : '',
                    str(c.text),
                    ...[ex.header_handle, ex.header_url]
                        .flat()
                        .filter((x): x is string => typeof x === 'string'),
                ),
            );
        } else if (type === 'footer')
            out.push(line(t('assistant.parts.footer'), str(c.text)));
        else if (type === 'body') out.push(line('', str(c.text)));
        else if (
            rest ||
            c.text ||
            (!Array.isArray(c.buttons) && !Array.isArray(c.cards))
        )
            out.push(line(humanise(type), str(c.text)));
        if (Array.isArray(c.buttons))
            for (const b of c.buttons)
                out.push(buttonLine(t, (b ?? {}) as Obj, intl));
        if (Array.isArray(c.cards))
            c.cards.forEach((card, i) => {
                const inner = (card as Obj | null)?.components;
                out.push(
                    t('assistant.parts.card', { n: i + 1 }),
                    ...templateLines(
                        t,
                        Array.isArray(inner) ? inner : [],
                        intl,
                    ),
                );
            });
        return out.filter(Boolean);
    });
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
        if (key === 'components') return templateLines(t, v, intl).join('\n');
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
 * member decides on exactly this, and an empty value is one that will be
 * cleared. Otherwise ids and empty values say nothing and are dropped.
 */
export function toolFacts(
    t: Translate,
    args: Record<string, unknown> | undefined,
    intl: string,
    all = false,
): ToolFact[] {
    const out: ToolFact[] = [];
    for (const [key, v] of Object.entries(args ?? {})) {
        if (v === undefined || SILENT.has(key)) continue;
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
        const value =
            (v === null ? '' : describe(t, key, v, intl).trim()) ||
            (all ? t('assistant.tool.cleared') : '');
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
