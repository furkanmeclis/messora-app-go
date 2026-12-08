import type { Schemas } from '@/api/client';

/**
 * The read-only flow of an automation, as the panel's canvas draws it
 * (apps/web/src/app/(panel)/automations/graph.ts): a tree hanging from the
 * trigger. Plain steps have one output ("out"); conditions have "yes"
 * (then), "no" (else) and "next" (what runs after either branch).
 * Positions come from the stored layout; nodes it does not place follow the
 * same top-to-bottom automatic layout as the panel. Pure, so it is tested.
 */

export type Step = Schemas['AutomationStep'] & Record<string, unknown>;
export type Output = 'out' | 'yes' | 'no' | 'next';

export const TRIGGER_ID = 'trigger';
export const NODE_WIDTH = 272;
export const NODE_HEIGHT = 96;
export const CONDITION_HEIGHT = 132;
const GAP_X = 48;
const GAP_Y = 64;

export type FlowNode = {
    id: string;
    kind: 'trigger' | 'step';
    step?: Step;
    x: number;
    y: number;
    width: number;
    height: number;
};

export type FlowEdge = { source: string; target: string; output: Output };

export type Flow = {
    nodes: FlowNode[];
    edges: FlowEdge[];
    /** Size of the drawing once shifted to start at 0,0. */
    width: number;
    height: number;
};

/** One line of the accessible outline (the canvas as a list). */
export type OutlineItem = {
    id: string;
    step: Step;
    /** 0 for the main list, +1 inside each condition branch. */
    depth: number;
    /** The branch a step opens ("yes"/"no"), else undefined. */
    branch?: 'yes' | 'no';
};

type Layout = Record<string, { x: number; y: number }> | undefined;

const isCondition = (s: Step | undefined) => s?.type === 'condition';
const childList = (s: Step, k: 'then' | 'else') =>
    Array.isArray(s[k]) ? (s[k] as Step[]) : [];

/** Builds nodes, edges and positions from the stored steps and layout. */
export function buildFlow(steps: Step[] | undefined, layout: Layout): Flow {
    const nodes: FlowNode[] = [
        {
            id: TRIGGER_ID,
            kind: 'trigger',
            x: 0,
            y: 0,
            width: NODE_WIDTH,
            height: NODE_HEIGHT,
        },
    ];
    const edges: FlowEdge[] = [];
    const seen = new Set([TRIGGER_ID]);
    const chain = (
        list: Step[],
        from: string,
        output: Output,
        prefix: string,
    ) => {
        let source = from;
        let out = output;
        list.forEach((step, i) => {
            let id =
                typeof step.id === 'string' && step.id && !seen.has(step.id)
                    ? step.id
                    : `${prefix}${i}`;
            while (seen.has(id)) id = `${id}_`;
            seen.add(id);
            nodes.push({
                id,
                kind: 'step',
                step,
                x: 0,
                y: 0,
                width: NODE_WIDTH,
                height: isCondition(step) ? CONDITION_HEIGHT : NODE_HEIGHT,
            });
            edges.push({ source, target: id, output: out });
            source = id;
            if (isCondition(step)) {
                chain(childList(step, 'then'), id, 'yes', `${id}t`);
                chain(childList(step, 'else'), id, 'no', `${id}e`);
                out = 'next';
            } else out = 'out';
        });
    };
    chain(steps ?? [], TRIGGER_ID, 'out', 's');

    const auto = autoLayout(nodes, edges);
    for (const n of nodes) {
        const p = layout?.[n.id] ?? auto[n.id]!;
        n.x = p.x;
        n.y = p.y;
    }
    // Shift so the drawing starts at a margin from 0,0.
    const margin = 24;
    const minX = Math.min(...nodes.map((n) => n.x));
    const minY = Math.min(...nodes.map((n) => n.y));
    for (const n of nodes) {
        n.x = n.x - minX + margin;
        n.y = n.y - minY + margin;
    }
    const width = Math.max(...nodes.map((n) => n.x + n.width)) + margin;
    const height = Math.max(...nodes.map((n) => n.y + n.height)) + margin;
    return { nodes, edges, width, height };
}

/** The panel's automatic tree layout (positions are top-left corners). */
export function autoLayout(
    nodes: FlowNode[],
    edges: FlowEdge[],
): Record<string, { x: number; y: number }> {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const out = new Map<string, Map<Output, string>>();
    for (const e of edges) {
        const m = out.get(e.source) ?? new Map<Output, string>();
        m.set(e.output, e.target);
        out.set(e.source, m);
    }
    const cond = (id: string) => isCondition(byId.get(id)?.step);
    const heightOf = (id: string) => byId.get(id)?.height ?? NODE_HEIGHT;
    const nextOf = (id: string) => out.get(id)?.get(cond(id) ? 'next' : 'out');
    const pos: Record<string, { x: number; y: number }> = {};

    const measure = (start: string | undefined) => {
        let width = 0;
        let height = 0;
        const guard = new Set<string>();
        for (let id = start; id && !guard.has(id); id = nextOf(id)) {
            guard.add(id);
            let w = NODE_WIDTH;
            let h = heightOf(id);
            if (cond(id)) {
                const yes = measure(out.get(id)?.get('yes'));
                const no = measure(out.get(id)?.get('no'));
                w = Math.max(
                    NODE_WIDTH,
                    Math.max(yes.width, NODE_WIDTH) +
                        GAP_X +
                        Math.max(no.width, NODE_WIDTH),
                );
                const branch = Math.max(yes.height, no.height);
                h += branch ? GAP_Y + branch : 0;
            }
            width = Math.max(width, w);
            height += (height ? GAP_Y : 0) + h;
        }
        return { width, height };
    };
    const blockHeight = (id: string) => {
        if (!cond(id)) return heightOf(id);
        const branch = Math.max(
            measure(out.get(id)?.get('yes')).height,
            measure(out.get(id)?.get('no')).height,
        );
        return heightOf(id) + (branch ? GAP_Y + branch : 0);
    };
    const place = (start: string | undefined, cx: number, y: number) => {
        let top = y;
        for (let id = start; id && !pos[id]; id = nextOf(id)) {
            pos[id] = { x: cx - NODE_WIDTH / 2, y: top };
            if (cond(id)) {
                const yes = out.get(id)?.get('yes');
                const no = out.get(id)?.get('no');
                const yw = Math.max(measure(yes).width, NODE_WIDTH);
                const nw = Math.max(measure(no).width, NODE_WIDTH);
                const left = cx - (yw + GAP_X + nw) / 2;
                const by = top + heightOf(id) + GAP_Y;
                place(yes, left + yw / 2, by);
                place(no, left + yw + GAP_X + nw / 2, by);
            }
            top += blockHeight(id) + GAP_Y;
        }
    };
    pos[TRIGGER_ID] = { x: -NODE_WIDTH / 2, y: 0 };
    place(out.get(TRIGGER_ID)?.get('out'), 0, NODE_HEIGHT + GAP_Y);
    let x = NODE_WIDTH;
    for (const n of nodes)
        if (!pos[n.id]) {
            pos[n.id] = { x, y: NODE_HEIGHT + GAP_Y };
            x += NODE_WIDTH + GAP_X;
        }
    return pos;
}

/**
 * The connector between two nodes: from the bottom of the source (the
 * yes/no outputs at the left and right thirds of a condition) to the top
 * of the target, as a smooth vertical curve.
 */
export function edgePath(
    s: FlowNode,
    t: FlowNode,
    output: Output,
): { d: string; labelX: number; labelY: number } {
    const fx =
        output === 'yes'
            ? s.x + s.width / 4
            : output === 'no'
              ? s.x + (s.width * 3) / 4
              : s.x + s.width / 2;
    const fy = s.y + s.height;
    const tx = t.x + t.width / 2;
    const ty = t.y;
    const my = (fy + ty) / 2;
    return {
        d: `M${fx},${fy} C${fx},${my} ${tx},${my} ${tx},${ty}`,
        labelX: (fx + tx) / 2,
        labelY: my,
    };
}

/** The steps in reading order with their nesting, for screen readers. */
export function outline(steps: Step[] | undefined): OutlineItem[] {
    const items: OutlineItem[] = [];
    const seen = new Set<string>();
    const walk = (
        list: Step[],
        depth: number,
        prefix: string,
        branch?: 'yes' | 'no',
    ) =>
        list.forEach((step, i) => {
            let id =
                typeof step.id === 'string' && step.id && !seen.has(step.id)
                    ? step.id
                    : `${prefix}${i}`;
            while (seen.has(id)) id = `${id}_`;
            seen.add(id);
            items.push({
                id,
                step,
                depth,
                branch: i === 0 ? branch : undefined,
            });
            if (isCondition(step)) {
                walk(childList(step, 'then'), depth + 1, `${id}t`, 'yes');
                walk(childList(step, 'else'), depth + 1, `${id}e`, 'no');
            }
        });
    walk(steps ?? [], 0, 's');
    return items;
}

/** The step's main value in one short line (text, tag, template …). */
export function stepDetail(step: Step): string {
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    const tpl = step.template as
        { name?: string; language?: string } | undefined;
    const iff = step.if as
        { field?: string; operator?: string; value?: unknown } | undefined;
    let s = '';
    switch (step.type) {
        case 'reply':
        case 'add_internal_note':
        case 'handoff_to_human':
        case 'ai_route_to_agent':
            s = str(step.text);
            break;
        case 'send_template':
            s = tpl?.name
                ? `${tpl.name}${tpl.language ? ` (${tpl.language})` : ''}`
                : '';
            break;
        case 'add_tag':
        case 'remove_tag':
            s = str(step.tag);
            break;
        case 'set_field':
            s = `${str(step.field)} = ${str(step.value)}`;
            break;
        case 'http_request':
            s = `${str(step.method) || 'POST'} ${str(step.url)}`;
            break;
        case 'send_email':
            s = str(step.subject) || str(step.to);
            break;
        case 'condition':
            s = iff
                ? `${iff.field ?? ''} ${iff.operator ?? ''} ${
                      Array.isArray(iff.value)
                          ? iff.value.join(', ')
                          : String(iff.value ?? '')
                  }`
                : '';
            break;
        case 'ai_generate_message':
            s = str(step.prompt);
            break;
        case 'ai_detect_intent':
            s = Array.isArray(step.intents) ? step.intents.join(', ') : '';
            break;
        case 'extension_action':
            // The extension and its action ("woocommerce · add_order_note").
            s = [str(step.extension), str(step.action)]
                .filter(Boolean)
                .join(' · ');
            break;
        default:
            s = '';
    }
    return s.replace(/\s+/g, ' ').trim().slice(0, 140);
}

/** Seconds of a delay or mute step, else undefined. */
export function stepSeconds(step: Step): number | undefined {
    return (step.type === 'delay' || step.type === 'mute') &&
        typeof step.seconds === 'number'
        ? step.seconds
        : undefined;
}

const UNITS: Record<string, { d: string; h: string; m: string; s: string }> = {
    en: { d: 'd', h: 'h', m: 'min', s: 's' },
    tr: { d: 'g', h: 'sa', m: 'dk', s: 'sn' },
    de: { d: 'Tg.', h: 'Std.', m: 'Min.', s: 'Sek.' },
    fr: { d: 'j', h: 'h', m: 'min', s: 's' },
    it: { d: 'g', h: 'h', m: 'min', s: 's' },
    es: { d: 'd', h: 'h', m: 'min', s: 's' },
};

/** "2 d 3 h", "45 min", "30 s" in the reader's short units. */
export function formatSeconds(sec: number, locale: string): string {
    const u = UNITS[locale.slice(0, 2)] ?? UNITS.en!;
    if (sec < 60) return `${sec} ${u.s}`;
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const parts = [
        d ? `${d} ${u.d}` : '',
        h ? `${h} ${u.h}` : '',
        !d && m ? `${m} ${u.m}` : '',
    ].filter(Boolean);
    return parts.join(' ');
}
