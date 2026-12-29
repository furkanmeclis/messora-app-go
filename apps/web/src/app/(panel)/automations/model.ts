/**
 * Pure helpers for the automation screens: step and trigger shapes, the
 * conversion of single steps to and from the API, limits, plain-language
 * summaries and durations. Mirrors apps/backend/internal/modules/automation/program.go.
 * The step tree itself lives in graph.ts (the canvas).
 */
import type { MessageKey, Translate } from '@/i18n/translate';
import { hoursValid, OUTSIDE_HOURS } from './hours.ts';
import type {
    AutomationStep,
    AutomationTrigger,
    AutomationTriggerType,
    CampaignParams,
    Schemas,
} from '@/lib/types';

/** A message key built at run time (the dictionary has every variant). */
export function mk(key: string): MessageKey {
    return key as MessageKey;
}

// ── Limits (program.go) ────────────────────────────────────────────────────

export const MAX_STEPS = 50;
export const MAX_DEPTH = 4;
export const MAX_DELAY_SECONDS = 30 * 24 * 3600;
export const MIN_MUTE_SECONDS = 60;
export const MAX_MUTE_SECONDS = 90 * 24 * 3600;
export const MAX_KEYWORDS = 50;

// ── Triggers ───────────────────────────────────────────────────────────────

export const TRIGGER_TYPES: AutomationTriggerType[] = [
    'message_received',
    'new_contact',
    'tag_added',
    'message_status',
    'conversation_closed',
    'subscription_request',
    'window_closing',
    'no_reply',
    'campaign_reply',
    'reaction',
    'template_button',
    'ai_escalation',
    'extension_event',
];

/** window_closing: minutes before the 24-hour window closes (program.go). */
export const DEFAULT_WINDOW_MINUTES = 60;
export const MIN_WINDOW_MINUTES = 5;
export const MAX_WINDOW_MINUTES = 23 * 60;
/** no_reply: minutes without an answer. */
export const MIN_NO_REPLY_MINUTES = 5;
export const MAX_NO_REPLY_MINUTES = 30 * 24 * 60;

export const NO_REPLY_FROM = ['customer', 'agent'] as const;
/** reaction: '' = both. */
export const REACTIONS = ['positive', 'negative'] as const;
export const ESCALATION_REASONS = [
    'customer_request',
    'no_answer',
    'low_confidence',
    'critical_intent',
    'unauthorized_action',
    'window_closed',
    'ai_error',
] as const;

// ── Extension points ───────────────────────────────────────────────────────

/** An installed extension's triggers, actions and connections. */
export type ExtensionPoints = Schemas['ExtensionAutomationPoints'];
export type ExtensionPoint = Schemas['ExtensionAutomationPoint'];
export type ExtensionParam = Schemas['ExtensionPointParam'];
export type ExtensionVariable = Schemas['ExtensionPointVariable'];
export type PointKind = 'triggers' | 'actions';

/** The extension and its trigger or action, when installed. */
export function findPoint(
    extensions: readonly ExtensionPoints[] | undefined,
    kind: PointKind,
    extension: string | undefined,
    id: string | undefined,
): { ext: ExtensionPoints; point: ExtensionPoint } | undefined {
    const ext = extensions?.find((e) => e.extension === extension);
    const point = ext?.[kind].find((p) => p.id === id);
    return ext && point ? { ext, point } : undefined;
}

/**
 * A point's own name without the extension's name in front: manifests
 * label points "WooCommerce: order created" so they read well alone, and
 * the panel puts the extension's name before them itself. `capitalize`
 * starts the rest with a capital letter (a title, not a sentence).
 */
export function pointName(
    ext: Pick<ExtensionPoints, 'extension' | 'name'>,
    label: string,
    capitalize = false,
): string {
    let s = label.trim();
    for (const prefix of [ext.name, ext.extension]) {
        if (
            prefix &&
            s.toLocaleLowerCase().startsWith(`${prefix.toLocaleLowerCase()}:`)
        ) {
            s = s.slice(prefix.length + 1).trim();
            break;
        }
    }
    if (!s) return label.trim();
    return capitalize ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s;
}

/** "WooCommerce: Order created": the extension's name once, then the point's. */
export function pointTitle(
    ext: Pick<ExtensionPoints, 'extension' | 'name'>,
    point: Pick<ExtensionPoint, 'label'>,
): string {
    return `${ext.name || ext.extension}: ${pointName(ext, point.label, true)}`;
}

/** Whether any installed extension offers a trigger (or an action). */
export function hasPoints(
    extensions: readonly ExtensionPoints[] | undefined,
    kind: PointKind,
): boolean {
    return !!extensions?.some((e) => e[kind].length > 0);
}

/** Values of a point's params that have a default. */
export function pointDefaults(point: ExtensionPoint): Record<string, string> {
    return Object.fromEntries(
        point.params.flatMap((p) => (p.default ? [[p.key, p.default]] : [])),
    );
}

/** Non-empty values only (a trigger's "any" too means every value). */
export function cleanParams(
    params: Record<string, string> | undefined,
    trigger = false,
): Record<string, string> {
    return Object.fromEntries(
        Object.entries(params ?? {}).filter(
            ([, v]) => v.trim() !== '' && !(trigger && v === 'any'),
        ),
    );
}

/**
 * Problems of a point's params the server would reject
 * (extensions/points.go checkParams): too long, placeholders where none
 * are taken, and a required one left empty. A trigger's empty select or
 * toggle means "any", so only its free-text params are required.
 */
export function paramProblems(
    point: ExtensionPoint,
    params: Record<string, string> | undefined,
    action: boolean,
    t: Translate,
): { field: string; message: string }[] {
    const out: { field: string; message: string }[] = [];
    for (const p of point.params) {
        const v = params?.[p.key] ?? '';
        const field = `params.${p.key}`;
        if ([...v].length > p.max_length) {
            out.push({
                field,
                message: t('automations.problems.paramTooLong', {
                    max: p.max_length,
                }),
            });
        } else if (v.includes('{{') && !p.placeholders) {
            out.push({
                field,
                message: t('automations.problems.paramPlaceholders'),
            });
        } else if (
            p.required &&
            !p.default &&
            !v.trim() &&
            (action || !['select', 'toggle'].includes(p.type))
        ) {
            out.push({
                field,
                message: t('automations.problems.paramRequired'),
            });
        }
    }
    return out;
}

/** Trigger types to offer: extension events only once one is installed. */
export function availableTriggerTypes(
    extensions: readonly ExtensionPoints[] | undefined,
    current?: string,
): AutomationTriggerType[] {
    return TRIGGER_TYPES.filter(
        (v) =>
            v !== 'extension_event' ||
            current === v ||
            hasPoints(extensions, 'triggers'),
    );
}

/** Built-in trigger types; extension events are picked as concrete events. */
export const BUILTIN_TRIGGER_TYPES = TRIGGER_TYPES.filter(
    (v) => v !== 'extension_event',
);

/**
 * The trigger picker's groups: Messora's own triggers, then one group per
 * installed extension with its events.
 */
export type TriggerGroup =
    | { kind: 'builtin'; types: AutomationTriggerType[] }
    | { kind: 'extension'; ext: ExtensionPoints; events: ExtensionPoint[] };

export function triggerGroups(
    extensions: readonly ExtensionPoints[] | undefined,
): TriggerGroup[] {
    return [
        { kind: 'builtin', types: [...BUILTIN_TRIGGER_TYPES] },
        ...(extensions ?? [])
            .filter((e) => e.triggers.length > 0)
            .map((ext): TriggerGroup => ({
                kind: 'extension',
                ext,
                events: ext.triggers,
            })),
    ];
}

/**
 * The trigger's title: a built-in type's label, or "<Extension>: <Event>"
 * for an extension event (its keys when the extension is not installed).
 */
export function triggerTitle(
    type: string,
    trig: Pick<AutomationTrigger, 'extension' | 'event'> | undefined,
    t: Translate,
    extensions?: readonly ExtensionPoints[],
): string {
    if (type !== 'extension_event') return triggerLabel(type, t);
    const found = findPoint(
        extensions,
        'triggers',
        trig?.extension,
        trig?.event,
    );
    if (found) return pointTitle(found.ext, found.point);
    return trig?.extension && trig.event
        ? `${trig.extension}: ${trig.event}`
        : triggerLabel(type, t);
}

/** The extension's icon (SVG) of an extension trigger or action. */
export function extensionIconSvg(
    extension: string | undefined,
    extensions?: readonly ExtensionPoints[],
): string | undefined {
    if (!extension) return undefined;
    return (
        extensions?.find((e) => e.extension === extension)?.icon_svg ||
        undefined
    );
}

/**
 * Values an extension event carries ({{event:<key>}} in texts and template
 * variables, event.data.<key> in conditions); none for other triggers.
 */
export function eventVariablesOf(
    type: string,
    trig: Pick<AutomationTrigger, 'extension' | 'event'> | undefined,
    extensions?: readonly ExtensionPoints[],
): readonly ExtensionVariable[] {
    if (type !== 'extension_event') return [];
    return (
        findPoint(extensions, 'triggers', trig?.extension, trig?.event)?.point
            .variables ?? []
    );
}

export function triggerLabel(type: string, t: Translate): string {
    return TRIGGER_TYPES.includes(type as AutomationTriggerType)
        ? t(mk(`automations.triggers.${type}.label`))
        : type;
}

export const MATCH_MODES = ['any', 'contains', 'exact', 'starts_with'] as const;

export const MESSAGE_STATUSES = ['delivered', 'read', 'failed'] as const;

/** Kinds of subscription_request ('' = any of them). */
export const SUBSCRIPTION_KINDS = ['stop', 'request', 'resume'] as const;

/** Trigger options kept by the editor (all types at once). */
export type TriggerForm = {
    match: string;
    keywords: string[];
    phone_number_id: string;
    tag: string;
    status: string;
    campaign_id: string;
    /** subscription_request: '' (any), stop, request or resume. */
    subscription: string;
    /** window_closing / no_reply minutes (0 = the type's default). */
    minutes: number;
    include_answered: boolean;
    no_reply_from: string;
    include_campaigns: boolean;
    /** reaction: '' (both), positive or negative. */
    reaction: string;
    /** ai_escalation: [] = any reason. */
    reasons: string[];
    cooldown_seconds: number;
    /** extension_event: the extension and its event. */
    extension: string;
    event: string;
    /** extension_event: one connection ('' = any). */
    connection_id: string;
    /** extension_event: the event's options ('' or "any" = every value). */
    params: Record<string, string>;
};

export function triggerFromApi(t: AutomationTrigger | undefined): TriggerForm {
    return {
        match: t?.match ?? 'any',
        keywords: t?.keywords ?? [],
        phone_number_id: t?.phone_number_id ?? '',
        tag: t?.tag ?? '',
        status: t?.status ?? 'delivered',
        campaign_id: t?.campaign_id ?? '',
        subscription: t?.subscription ?? '',
        minutes: t?.minutes ?? 0,
        include_answered: t?.include_answered ?? false,
        no_reply_from: t?.no_reply_from ?? 'customer',
        include_campaigns: t?.include_campaigns ?? false,
        reaction: t?.reaction ?? '',
        reasons: t?.reasons ?? [],
        cooldown_seconds: t?.cooldown_seconds ?? 0,
        extension: t?.extension ?? '',
        event: t?.event ?? '',
        connection_id: t?.connection_id ?? '',
        params: t?.params ?? {},
    };
}

/** What the checks below read of a step (its branches are untyped JSON). */
type FlowStep = {
    type: string;
    if?: { field?: string };
    then?: FlowStep[];
    else?: FlowStep[];
};

export const DEFAULT_COOLDOWN_SECONDS = 3600;

/** Whether every incoming message gets the flow's fixed answer. */
function answersAlways(steps: readonly FlowStep[]): boolean {
    return steps.some((s) => {
        if (s.type === 'reply' || s.type === 'send_template') return true;
        if (s.type !== 'condition') return false;
        // Conditions on what was written choose their messages themselves.
        const field = s.if?.field ?? '';
        if (
            field === 'message.body' ||
            field === 'message.type' ||
            isVarField(field)
        )
            return false;
        return answersAlways([...(s.then ?? []), ...(s.else ?? [])]);
    });
}

function usesAI(steps: readonly FlowStep[]): boolean {
    return steps.some(
        (s) =>
            isAIStep(s.type) ||
            s.type === 'handoff_to_ai' ||
            usesAI([...(s.then ?? []), ...(s.else ?? [])]),
    );
}

/**
 * The waiting time per person a flow should have: an hour when any incoming
 * message gets the same answer, so that nobody receives it with every line
 * they write. 0 for the others: keywords choose their messages, and the AI
 * answers each one anew.
 */
export function suggestedCooldown(
    type: string,
    match: string,
    steps: readonly AutomationStep[],
): number {
    return type === 'message_received' &&
        match === 'any' &&
        answersAlways(steps as readonly FlowStep[]) &&
        !usesAI(steps as readonly FlowStep[])
        ? DEFAULT_COOLDOWN_SECONDS
        : 0;
}

/** Minutes of a time-based trigger as the engine applies them. */
export function triggerMinutes(type: string, f: TriggerForm): number {
    if (type === 'window_closing')
        return f.minutes > 0 ? f.minutes : DEFAULT_WINDOW_MINUTES;
    if (type === 'no_reply') return f.minutes > 0 ? f.minutes : 24 * 60;
    return f.minutes;
}

/** Problems of the trigger form the server would reject. */
export function triggerProblems(
    type: string,
    f: TriggerForm,
    t: Translate,
    /** The installed extensions (their events' params are checked). */
    extensions?: readonly ExtensionPoints[],
): { field: string; message: string }[] {
    const out: { field: string; message: string }[] = [];
    if (type === 'extension_event') {
        if (!f.extension || !f.event) {
            out.push({
                field: 'event',
                message: t('automations.problems.extensionEvent'),
            });
        } else {
            const found = findPoint(
                extensions,
                'triggers',
                f.extension,
                f.event,
            );
            if (found)
                out.push(...paramProblems(found.point, f.params, false, t));
        }
    }
    const m = triggerMinutes(type, f);
    if (
        type === 'window_closing' &&
        !(m >= MIN_WINDOW_MINUTES && m <= MAX_WINDOW_MINUTES)
    ) {
        out.push({
            field: 'minutes',
            message: t('automations.problems.windowMinutes'),
        });
    }
    if (
        type === 'no_reply' &&
        !(m >= MIN_NO_REPLY_MINUTES && m <= MAX_NO_REPLY_MINUTES)
    ) {
        out.push({
            field: 'minutes',
            message: t('automations.problems.noReplyMinutes'),
        });
    }
    return out;
}

/** Only the options that apply to the trigger type. */
export function triggerToApi(
    type: AutomationTriggerType,
    f: TriggerForm,
): AutomationTrigger {
    const t: AutomationTrigger = {};
    switch (type) {
        case 'message_received':
            t.match = f.match as AutomationTrigger['match'];
            if (f.match !== 'any') t.keywords = f.keywords;
            if (f.phone_number_id) t.phone_number_id = f.phone_number_id;
            break;
        case 'new_contact':
            if (f.phone_number_id) t.phone_number_id = f.phone_number_id;
            break;
        case 'tag_added':
            t.tag = f.tag.trim();
            break;
        case 'message_status':
            t.status = f.status as AutomationTrigger['status'];
            if (f.campaign_id) t.campaign_id = f.campaign_id;
            break;
        case 'subscription_request':
            if (f.subscription)
                t.subscription =
                    f.subscription as AutomationTrigger['subscription'];
            break;
        case 'window_closing':
            t.minutes = triggerMinutes(type, f);
            if (f.include_answered) t.include_answered = true;
            if (f.phone_number_id) t.phone_number_id = f.phone_number_id;
            break;
        case 'no_reply':
            t.no_reply_from =
                f.no_reply_from as AutomationTrigger['no_reply_from'];
            t.minutes = triggerMinutes(type, f);
            if (f.no_reply_from === 'customer' && f.include_campaigns)
                t.include_campaigns = true;
            if (f.phone_number_id) t.phone_number_id = f.phone_number_id;
            break;
        case 'campaign_reply':
            if (f.campaign_id) t.campaign_id = f.campaign_id;
            break;
        case 'reaction':
            if (f.reaction)
                t.reaction = f.reaction as AutomationTrigger['reaction'];
            if (f.campaign_id) t.campaign_id = f.campaign_id;
            break;
        case 'ai_escalation':
            if (f.reasons.length)
                t.reasons = f.reasons as AutomationTrigger['reasons'];
            break;
        case 'extension_event': {
            t.extension = f.extension;
            t.event = f.event;
            if (f.connection_id) t.connection_id = f.connection_id;
            const params = cleanParams(f.params, true);
            if (Object.keys(params).length) t.params = params;
            break;
        }
    }
    if (f.cooldown_seconds > 0) t.cooldown_seconds = f.cooldown_seconds;
    return t;
}

function quoteList(words: string[], t: Translate): string {
    const q = words.map((w) => `'${w}'`);
    const or = t('automations.summary.or');
    if (q.length <= 3) {
        return q.length <= 1
            ? (q[0] ?? '')
            : `${q.slice(0, -1).join(', ')} ${or} ${q.at(-1)}`;
    }
    return `${q.slice(0, 3).join(', ')} ${t('automations.summary.orMore', {
        count: q.length - 3,
    })}`;
}

/**
 * Plain-language trigger, e.g. "When a message contains 'price' or
 * 'fiyat'". Lookups name phone numbers and campaigns when known.
 */
export function describeTrigger(
    type: AutomationTriggerType,
    trig: AutomationTrigger | undefined,
    t: Translate,
    names: {
        phones?: Map<string, string>;
        campaigns?: Map<string, string>;
        extensions?: readonly ExtensionPoints[];
    } = {},
): string {
    const opts = trig ?? {};
    let s: string;
    const onNumber = opts.phone_number_id
        ? t('automations.summary.onNumber', {
              number:
                  names.phones?.get(opts.phone_number_id) ??
                  t('automations.summary.oneNumber'),
          })
        : '';
    switch (type) {
        case 'message_received': {
            const kw = opts.keywords ?? [];
            const match = opts.match ?? 'any';
            s =
                match !== 'any' && kw.length
                    ? t(mk(`automations.summary.message.${match}`), {
                          words: quoteList(kw, t),
                      })
                    : t('automations.summary.anyMessage');
            s += onNumber;
            break;
        }
        case 'new_contact':
            s = t('automations.summary.newContact') + onNumber;
            break;
        case 'tag_added':
            s = t('automations.summary.tagAdded', { tag: opts.tag ?? '' });
            break;
        case 'message_status': {
            const st = opts.status ?? 'delivered';
            s = t(mk(`automations.summary.status.${st}`));
            if (opts.campaign_id) {
                const c = names.campaigns?.get(opts.campaign_id);
                s += c
                    ? t('automations.summary.inCampaign', { campaign: c })
                    : t('automations.summary.inOneCampaign');
            }
            break;
        }
        case 'conversation_closed':
            s = t('automations.summary.conversationClosed');
            break;
        case 'subscription_request':
            s = t(
                mk(
                    `automations.summary.subscription.${opts.subscription ?? 'any'}`,
                ),
            );
            break;
        case 'window_closing':
            s =
                t('automations.summary.windowClosing', {
                    duration: formatDuration(
                        (opts.minutes || DEFAULT_WINDOW_MINUTES) * 60,
                        t,
                    ),
                }) + onNumber;
            break;
        case 'no_reply':
            s =
                t(
                    opts.no_reply_from === 'agent'
                        ? 'automations.summary.noReplyAgent'
                        : 'automations.summary.noReplyCustomer',
                    {
                        duration: formatDuration(
                            (opts.minutes || 24 * 60) * 60,
                            t,
                        ),
                    },
                ) + onNumber;
            break;
        case 'campaign_reply':
        case 'reaction': {
            s =
                type === 'campaign_reply'
                    ? t('automations.summary.campaignReply')
                    : t(
                          mk(
                              `automations.summary.reaction.${opts.reaction ?? 'any'}`,
                          ),
                      );
            if (opts.campaign_id) {
                const c = names.campaigns?.get(opts.campaign_id);
                s += c
                    ? t('automations.summary.inCampaign', { campaign: c })
                    : t('automations.summary.inOneCampaign');
            }
            break;
        }
        case 'template_button':
            s = t('automations.summary.templateButton');
            break;
        case 'ai_escalation':
            s = opts.reasons?.length
                ? t('automations.summary.aiEscalationFor', {
                      reasons: opts.reasons
                          .map((r) =>
                              t(mk(`automations.escalationReasons.${r}`)),
                          )
                          .join(', '),
                  })
                : t('automations.summary.aiEscalation');
            break;
        case 'extension_event': {
            const found = findPoint(
                names.extensions,
                'triggers',
                opts.extension,
                opts.event,
            );
            s = t('automations.summary.extensionEvent', {
                extension: found?.ext.name ?? opts.extension ?? '',
                event: found
                    ? pointName(found.ext, found.point.label)
                    : (opts.event ?? ''),
            });
            const set = Object.entries(cleanParams(opts.params, true)).map(
                ([k, v]) => {
                    const p = found?.point.params.find((x) => x.key === k);
                    const value =
                        p?.options.find((o) => o.value === v)?.label ?? v;
                    return `${p?.label ?? k}: ${value}`;
                },
            );
            if (set.length)
                s += t('automations.summary.withParams', {
                    params: set.join(', '),
                });
            if (opts.connection_id) {
                const c = found?.ext.connections.find(
                    (x) => x.id === opts.connection_id,
                );
                s += c
                    ? t('automations.summary.onConnection', {
                          connection: c.name,
                      })
                    : t('automations.summary.oneConnection');
            }
            break;
        }
        default:
            s = t('automations.summary.unknown', { type: String(type) });
    }
    if (opts.cooldown_seconds) {
        s += t('automations.summary.cooldown', {
            duration: formatDuration(opts.cooldown_seconds, t),
        });
    }
    return s;
}

// ── Durations ──────────────────────────────────────────────────────────────

export const DURATION_UNITS = [
    { value: 'seconds', seconds: 1 },
    { value: 'minutes', seconds: 60 },
    { value: 'hours', seconds: 3600 },
    { value: 'days', seconds: 86400 },
] as const;

export type DurationUnit = (typeof DURATION_UNITS)[number]['value'];

/** Largest unit that expresses the seconds exactly. */
export function splitDuration(seconds: number): {
    amount: number;
    unit: DurationUnit;
} {
    for (const u of [...DURATION_UNITS].reverse()) {
        if (seconds > 0 && seconds % u.seconds === 0) {
            return { amount: seconds / u.seconds, unit: u.value };
        }
    }
    return { amount: seconds, unit: 'seconds' };
}

export function unitSeconds(unit: DurationUnit): number {
    return DURATION_UNITS.find((u) => u.value === unit)?.seconds ?? 1;
}

/** "1 hour", "90 minutes", "2 days" (in the user's language). */
export function formatDuration(seconds: number, t: Translate): string {
    const { amount, unit } = splitDuration(seconds);
    return t(mk(`automations.duration.${unit}`), { count: amount });
}

// ── Steps ──────────────────────────────────────────────────────────────────

export type StepType =
    | 'reply'
    | 'send_template'
    | 'add_tag'
    | 'remove_tag'
    | 'add_to_group'
    | 'set_field'
    | 'condition'
    | 'http_request'
    | 'send_email'
    | 'delay'
    | 'assign'
    | 'transfer_to_department'
    | 'close_conversation'
    | 'mute'
    | 'handoff_to_ai'
    | 'handoff_to_human'
    | 'add_internal_note'
    | 'ai_generate_message'
    | 'ai_analyze_message'
    | 'ai_detect_intent'
    | 'ai_extract_fields'
    | 'ai_classify_segment'
    | 'ai_auto_reply'
    | 'ai_route_to_agent'
    | 'ai_build_profile'
    | 'extension_action';

/** AI steps: they need the company's AI turned on. */
export const AI_STEP_TYPES: StepType[] = [
    'ai_generate_message',
    'ai_analyze_message',
    'ai_detect_intent',
    'ai_extract_fields',
    'ai_classify_segment',
    'ai_auto_reply',
    'ai_route_to_agent',
    'ai_build_profile',
];

export function isAIStep(type: string): boolean {
    return (AI_STEP_TYPES as string[]).includes(type);
}

/**
 * The Market extension a step needs (modules as extensions, spec §3.3):
 * AI steps and the AI handoff need AI agents, the HTTP request needs
 * Webhook. null: a core step.
 */
export function stepExtension(type: string): string | null {
    if (isAIStep(type) || type === 'handoff_to_ai') return 'ai-agents';
    if (type === 'http_request') return 'webhooks';
    if (type === 'transfer_to_department') return 'departments';
    return null;
}

/**
 * The extension a step waits for: the one it needs when that is not
 * active in the workspace (states: /me tenant.plan.extensions; absent:
 * no extension system, nothing is locked). null: usable.
 */
export function lockedStep(
    type: string,
    states?: Readonly<Record<string, string>> | null,
): string | null {
    const key = stepExtension(type);
    if (!key || !states) return null;
    return states[key] === 'active' ? null : key;
}

/** Steps a retry policy applies to (program.go retryable). */
export function isRetryable(type: string): boolean {
    return (
        ['http_request', 'send_email', 'reply', 'send_template'].includes(
            type,
        ) || isAIStep(type)
    );
}

export const MAX_RETRIES = 10;
export const MAX_BACKOFF_SECONDS = 3600;
export const MAX_CHOICES = 20;
const VARIABLE_RE = /^[a-z][a-z0-9_]{0,39}$/;
const INTENT_RE = /^[a-z0-9_]{1,40}$/;
const ATTR_RE = /^[A-Za-z0-9_.-]{1,64}$/;

/** Run variables the AI steps write by default ({{var:<name>}}). */
export const DEFAULT_VARIABLES: Record<string, string> = {
    ai_generate_message: 'ai_message',
    ai_detect_intent: 'intent',
    ai_classify_segment: 'segment',
};

export function validVariable(v: string): boolean {
    return VARIABLE_RE.test(v);
}

/** Keys an AI step may fill: contact fields or attr:<key>. */
export function validFieldKey(key: string): boolean {
    if (key.startsWith('attr:')) return ATTR_RE.test(key.slice(5));
    return (CONTACT_FIELDS as readonly string[]).includes(key);
}

/** Colour family of a node on the canvas and in the palette. */
export type Category =
    'trigger' | 'message' | 'data' | 'flow' | 'ai' | 'integration';

export const STEP_TYPES: { type: StepType; category: Category }[] = [
    { type: 'reply', category: 'message' },
    { type: 'send_template', category: 'message' },
    { type: 'add_tag', category: 'data' },
    { type: 'remove_tag', category: 'data' },
    { type: 'add_to_group', category: 'data' },
    { type: 'set_field', category: 'data' },
    { type: 'assign', category: 'data' },
    { type: 'transfer_to_department', category: 'data' },
    { type: 'close_conversation', category: 'data' },
    { type: 'handoff_to_human', category: 'data' },
    { type: 'handoff_to_ai', category: 'data' },
    { type: 'add_internal_note', category: 'data' },
    { type: 'condition', category: 'flow' },
    { type: 'delay', category: 'flow' },
    { type: 'mute', category: 'flow' },
    ...AI_STEP_TYPES.map((type) => ({ type, category: 'ai' as const })),
    { type: 'http_request', category: 'integration' },
    { type: 'send_email', category: 'integration' },
    { type: 'extension_action', category: 'integration' },
];

/** Step types to offer: extension actions only once one is installed. */
export function availableStepTypes(
    extensions: readonly ExtensionPoints[] | undefined,
): { type: StepType; category: Category }[] {
    const actions = hasPoints(extensions, 'actions');
    return STEP_TYPES.filter((s) => s.type !== 'extension_action' || actions);
}

/**
 * The installed extensions' actions one by one ("WooCommerce: Add order
 * note"), offered in the palette instead of a generic "extension action".
 * `key` is "<extension>/<action>".
 */
export function extensionActions(
    extensions: readonly ExtensionPoints[] | undefined,
): { key: string; ext: ExtensionPoints; point: ExtensionPoint }[] {
    return (extensions ?? []).flatMap((ext) =>
        ext.actions.map((point) => ({
            key: `${ext.extension}/${point.id}`,
            ext,
            point,
        })),
    );
}

/** A new extension_action step set to one action ("<extension>/<action>"). */
export function newExtensionAction(
    key: string,
    extensions: readonly ExtensionPoints[] | undefined,
): EditorStep {
    const i = key.indexOf('/');
    const extension = i < 0 ? key : key.slice(0, i);
    const action = i < 0 ? '' : key.slice(i + 1);
    const found = findPoint(extensions, 'actions', extension, action);
    return {
        ...newStep('extension_action'),
        extension,
        action,
        connection_id: '',
        params: found ? pointDefaults(found.point) : {},
    };
}

export const CATEGORIES: Exclude<Category, 'trigger'>[] = [
    'message',
    'data',
    'flow',
    'ai',
    'integration',
];

const KNOWN = new Set<string>(STEP_TYPES.map((s) => s.type));

export function isKnownStep(type: string): type is StepType {
    return KNOWN.has(type);
}

export function stepCategory(type: string): Category {
    return STEP_TYPES.find((s) => s.type === type)?.category ?? 'integration';
}

export function stepLabel(type: string, t: Translate): string {
    if (type === 'branch') return t('automations.steps.condition.label');
    return isKnownStep(type) ? t(mk(`automations.steps.${type}.label`)) : type;
}

export const CONTACT_FIELDS = [
    'name',
    'email',
    'var1',
    'var2',
    'var3',
    'var4',
    'var5',
] as const;

export function contactFieldLabel(f: string, t: Translate): string {
    if (f === 'name') return t('automations.contactFields.name');
    if (f === 'email') return t('automations.contactFields.email');
    const n = /^var([1-5])$/.exec(f)?.[1];
    return n ? t('automations.contactFields.var', { n }) : f;
}

export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

export type TemplateVars = string[] | Record<string, string>;

export type HeaderRow = { key: string; name: string; value: string };

/**
 * One step as edited on the canvas: its id plus the API fields of its type.
 * Branches are edges of the canvas, not fields (see graph.ts).
 */
export type EditorStep = {
    id: string;
    type: string;
    text?: string;
    /** send_template: marketing also to contacts with unknown consent. */
    include_unknown_consent?: boolean;
    template?: {
        name: string;
        language: string;
        body?: TemplateVars;
        header?: TemplateVars;
        buttons?: string[];
        fallback?: Record<string, string>;
        header_media?: {
            type: 'image' | 'video' | 'document';
            id?: string;
            link?: string;
            filename?: string;
        };
    } & Pick<
        CampaignParams,
        | 'location'
        | 'coupon_code'
        | 'expiration_time_ms'
        | 'cards'
        | 'otp_code'
        | 'flow'
    >;
    tag?: string;
    group_id?: string;
    field?: string;
    value?: string;
    if?: { field: string; operator: string; value?: string };
    url?: string;
    method?: string;
    headers?: HeaderRow[];
    body?: string;
    to?: string;
    subject?: string;
    seconds?: number;
    assignee_id?: string;
    /** transfer_to_department: the target and the transfer note. */
    department_id?: string;
    note?: string;
    /** add_internal_note: the AI reads the note as an instruction. */
    for_ai?: boolean;
    /** handoff_to_ai: auto_reply | awaiting_approval. */
    mode?: string;
    /** AI steps. */
    prompt?: string;
    output?: string;
    variable?: string;
    intents?: string[];
    fields?: { key: string; label: string; rowKey: string }[];
    tags?: string[];
    group_ids?: string[];
    attribute?: string;
    /** extension_action: the extension and its action. */
    extension?: string;
    action?: string;
    /** extension_action: '' = the connection of the triggering event. */
    connection_id?: string;
    /** extension_action: the action's options. */
    params?: Record<string, string>;
    /** Retry policy (HTTP, e-mail, message and AI steps); max 0 = off. */
    retry?: { max: number; backoff: number };
    /** A step type this editor does not know, kept as loaded. */
    raw?: AutomationStep;
};

/**
 * A new step id, the shape the server generates ("n" + 12 base-36
 * characters); unique enough that two editors never collide.
 */
export function newStepId(): string {
    const digits = '0123456789abcdefghijklmnopqrstuvwxyz';
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    let id = 'n';
    for (const b of bytes) id += digits[b % digits.length];
    return id;
}

let keySeq = 0;
/** Key for a row added in the browser (e.g. an HTTP header). */
export function newKey(): string {
    keySeq += 1;
    return `k${keySeq}`;
}

function str(v: unknown): string | undefined {
    return typeof v === 'string' ? v : undefined;
}

function vars(v: unknown): TemplateVars | undefined {
    if (Array.isArray(v)) return v.map((x) => String(x ?? ''));
    if (v && typeof v === 'object') {
        return Object.fromEntries(
            Object.entries(v).map(([k, x]) => [k, String(x ?? '')]),
        );
    }
    return undefined;
}

/** One step as stored (its own fields; branches are read by graph.ts). */
export function stepFromApi(raw: AutomationStep, id: string): EditorStep {
    const s = raw as Record<string, unknown>;
    const type = String(s.type ?? '');
    if (!isKnownStep(type)) {
        const { then: _t, else: _e, ...rest } = s;
        void _t;
        void _e;
        return { id, type, raw: rest as AutomationStep };
    }
    const tpl = s.template as Record<string, unknown> | undefined;
    const cond = s.if as Record<string, unknown> | undefined;
    const headers = s.headers as Record<string, string> | undefined;
    return {
        id,
        type,
        text: str(s.text),
        include_unknown_consent:
            s.include_unknown_consent === true || undefined,
        template: tpl
            ? {
                  name: str(tpl.name) ?? '',
                  language: str(tpl.language) ?? '',
                  body: vars(tpl.body),
                  header: vars(tpl.header),
                  buttons: Array.isArray(tpl.buttons)
                      ? tpl.buttons.map((x) => String(x ?? ''))
                      : undefined,
                  fallback:
                      tpl.fallback && typeof tpl.fallback === 'object'
                          ? (tpl.fallback as Record<string, string>)
                          : undefined,
                  header_media:
                      tpl.header_media && typeof tpl.header_media === 'object'
                          ? (tpl.header_media as NonNullable<
                                EditorStep['template']
                            >['header_media'])
                          : undefined,
                  ...pickExtras(tpl),
              }
            : undefined,
        tag: str(s.tag),
        group_id: str(s.group_id),
        field: str(s.field),
        value: str(s.value),
        if: cond
            ? {
                  field: str(cond.field) ?? '',
                  operator: str(cond.operator) ?? '',
                  value: str(cond.value) ?? '',
              }
            : undefined,
        url: str(s.url),
        method: str(s.method) || undefined,
        headers: headers
            ? Object.entries(headers).map(([name, value], j) => ({
                  key: `${id}h${j}`,
                  name,
                  value: String(value),
              }))
            : undefined,
        body: str(s.body),
        to: str(s.to),
        subject: str(s.subject),
        seconds: typeof s.seconds === 'number' ? s.seconds : undefined,
        assignee_id: str(s.assignee_id),
        department_id: str(s.department_id),
        note: str(s.note),
        for_ai: typeof s.for_ai === 'boolean' ? s.for_ai : undefined,
        mode: str(s.mode),
        prompt: str(s.prompt),
        output: str(s.output),
        variable: str(s.variable),
        intents: strings(s.intents),
        fields: Array.isArray(s.fields)
            ? (s.fields as Record<string, unknown>[]).map((f, j) => ({
                  key: str(f?.key) ?? '',
                  label: str(f?.label) ?? '',
                  rowKey: `${id}f${j}`,
              }))
            : undefined,
        tags: strings(s.tags),
        group_ids: strings(s.group_ids),
        attribute: str(s.attribute),
        extension: str(s.extension),
        action: str(s.action),
        connection_id: str(s.connection_id),
        params:
            s.params && typeof s.params === 'object'
                ? Object.fromEntries(
                      Object.entries(s.params).map(([k, v]) => [
                          k,
                          String(v ?? ''),
                      ]),
                  )
                : undefined,
        retry: retryFrom(s.retry),
    };
}

function strings(v: unknown): string[] | undefined {
    return Array.isArray(v) ? v.map((x) => String(x ?? '')) : undefined;
}

function retryFrom(v: unknown): EditorStep['retry'] {
    if (!v || typeof v !== 'object') return undefined;
    const r = v as Record<string, unknown>;
    return {
        max: typeof r.max === 'number' ? r.max : 0,
        backoff: typeof r.backoff === 'number' ? r.backoff : 0,
    };
}

function cleanVars(v: TemplateVars | undefined): TemplateVars | undefined {
    if (!v) return undefined;
    if (Array.isArray(v)) return v.length ? v : undefined;
    return Object.keys(v).length ? v : undefined;
}

export function operatorNeedsValue(op: string): boolean {
    return !['is_set', 'is_not_set', 'is_true', 'is_false'].includes(op);
}

/**
 * One editor step to the API shape, with only the fields of its type.
 * Branches (then / else) are added by graph.ts.
 */
export function stepToApi(s: EditorStep): AutomationStep {
    if (s.raw) return { ...s.raw, id: s.id };
    const out = baseToApi(s);
    if (isRetryable(s.type) && s.retry && s.retry.max > 0) {
        out.retry = { max: s.retry.max, backoff: s.retry.backoff };
    }
    return out;
}

function baseToApi(s: EditorStep): AutomationStep {
    const id = s.id;
    const type = s.type;
    switch (type) {
        case 'reply':
            return { id, type, text: s.text ?? '' };
        case 'send_template': {
            const tpl = s.template ?? { name: '', language: '' };
            const out: Record<string, unknown> = {
                name: tpl.name,
                language: tpl.language,
            };
            const body = cleanVars(tpl.body);
            const header = cleanVars(tpl.header);
            if (body) out.body = body;
            if (header) out.header = header;
            if (tpl.buttons?.some((b) => b.trim())) out.buttons = tpl.buttons;
            if (tpl.fallback && Object.keys(tpl.fallback).length)
                out.fallback = tpl.fallback;
            if (tpl.header_media) out.header_media = tpl.header_media;
            for (const k of EXTRA_KEYS)
                if (tpl[k] !== undefined) out[k] = tpl[k];
            return s.include_unknown_consent
                ? { id, type, template: out, include_unknown_consent: true }
                : { id, type, template: out };
        }
        case 'add_tag':
        case 'remove_tag':
            return { id, type, tag: (s.tag ?? '').trim() };
        case 'add_to_group':
            return s.group_id
                ? { id, type, group_id: s.group_id }
                : { id, type };
        case 'set_field':
            return { id, type, field: s.field ?? '', value: s.value ?? '' };
        case 'condition': {
            const c = s.if ?? { field: '', operator: '' };
            return {
                id,
                type,
                if:
                    operatorNeedsValue(c.operator) || c.field === OUTSIDE_HOURS
                        ? {
                              field: c.field,
                              operator: c.operator,
                              value: c.value ?? '',
                          }
                        : { field: c.field, operator: c.operator },
            };
        }
        case 'http_request': {
            const out: AutomationStep = {
                id,
                type,
                url: (s.url ?? '').trim(),
                method: s.method ?? 'POST',
            };
            const headers = (s.headers ?? []).filter((h) => h.name.trim());
            if (headers.length) {
                out.headers = Object.fromEntries(
                    headers.map((h) => [h.name.trim(), h.value]),
                );
            }
            if (s.body) out.body = s.body;
            return out;
        }
        case 'send_email':
            return {
                id,
                type,
                to: (s.to ?? '').trim(),
                subject: s.subject ?? '',
                body: s.body ?? '',
            };
        case 'delay':
        case 'mute':
            return { id, type, seconds: s.seconds ?? 0 };
        case 'assign':
            return s.assignee_id
                ? { id, type, assignee_id: s.assignee_id }
                : { id, type };
        case 'transfer_to_department':
            return s.note?.trim()
                ? {
                      id,
                      type,
                      department_id: s.department_id ?? '',
                      note: s.note,
                  }
                : { id, type, department_id: s.department_id ?? '' };
        case 'handoff_to_human':
        case 'ai_route_to_agent': {
            const out: AutomationStep = { id, type };
            if (s.assignee_id) out.assignee_id = s.assignee_id;
            if (s.text?.trim()) out.text = s.text;
            if (type === 'ai_route_to_agent' && s.prompt?.trim())
                out.prompt = s.prompt;
            return out;
        }
        case 'handoff_to_ai':
            return s.mode && s.mode !== 'auto_reply'
                ? { id, type, mode: s.mode }
                : { id, type };
        case 'add_internal_note':
            return s.for_ai
                ? { id, type, text: s.text ?? '', for_ai: true }
                : { id, type, text: s.text ?? '' };
        case 'ai_generate_message': {
            const out: AutomationStep = { id, type, prompt: s.prompt ?? '' };
            if (s.output === 'send') out.output = 'send';
            if (s.variable?.trim()) out.variable = s.variable.trim();
            return out;
        }
        case 'ai_detect_intent': {
            const out: AutomationStep = {
                id,
                type,
                intents: (s.intents ?? []).map((x) => x.trim()),
            };
            if (s.variable?.trim()) out.variable = s.variable.trim();
            if (s.prompt?.trim()) out.prompt = s.prompt;
            return out;
        }
        case 'ai_extract_fields': {
            const out: AutomationStep = {
                id,
                type,
                fields: (s.fields ?? []).map((f) =>
                    f.label.trim()
                        ? { key: f.key, label: f.label.trim() }
                        : { key: f.key },
                ),
            };
            if (s.prompt?.trim()) out.prompt = s.prompt;
            return out;
        }
        case 'ai_classify_segment': {
            const out: AutomationStep = { id, type };
            if (s.group_ids?.length) out.group_ids = s.group_ids;
            else out.tags = (s.tags ?? []).map((x) => x.trim());
            if (s.variable?.trim()) out.variable = s.variable.trim();
            if (s.prompt?.trim()) out.prompt = s.prompt;
            return out;
        }
        case 'ai_build_profile': {
            const out: AutomationStep = { id, type };
            if (s.attribute?.trim()) out.attribute = s.attribute.trim();
            if (s.prompt?.trim()) out.prompt = s.prompt;
            return out;
        }
        case 'ai_analyze_message':
        case 'ai_auto_reply': {
            const out: AutomationStep = { id, type };
            if (s.prompt?.trim()) out.prompt = s.prompt;
            return out;
        }
        case 'extension_action': {
            const out: AutomationStep = {
                id,
                type,
                extension: s.extension ?? '',
                action: s.action ?? '',
            };
            if (s.connection_id) out.connection_id = s.connection_id;
            out.params = cleanParams(s.params);
            return out;
        }
        default:
            return { id, type };
    }
}

/** A new step of the given type with sensible defaults. */
export function newStep(type: StepType, id = newStepId()): EditorStep {
    switch (type) {
        case 'reply':
            return { id, type, text: '' };
        case 'send_template':
            return { id, type, template: { name: '', language: '' } };
        case 'add_tag':
        case 'remove_tag':
            return { id, type, tag: '' };
        case 'add_to_group':
            return { id, type, group_id: '' };
        case 'set_field':
            return { id, type, field: 'name', value: '' };
        case 'condition':
            return {
                id,
                type,
                if: { field: 'message.body', operator: 'contains', value: '' },
            };
        case 'http_request':
            return {
                id,
                type,
                url: 'https://',
                method: 'POST',
                headers: [],
                body: '',
            };
        case 'send_email':
            return { id, type, to: '', subject: '', body: '' };
        case 'delay':
            return { id, type, seconds: 3600 };
        case 'mute':
            return { id, type, seconds: 86400 };
        case 'assign':
            return { id, type, assignee_id: '' };
        case 'transfer_to_department':
            return { id, type, department_id: '', note: '' };
        case 'handoff_to_human':
        case 'ai_route_to_agent':
            return { id, type, assignee_id: '', text: '' };
        case 'handoff_to_ai':
            return { id, type, mode: 'auto_reply' };
        case 'add_internal_note':
            return { id, type, text: '', for_ai: false };
        case 'ai_generate_message':
            return { id, type, prompt: '', output: 'variable', variable: '' };
        case 'ai_detect_intent':
            return { id, type, intents: [] };
        case 'ai_extract_fields':
            return {
                id,
                type,
                fields: [{ key: 'name', label: '', rowKey: newKey() }],
            };
        case 'ai_classify_segment':
            return { id, type, tags: [], group_ids: [] };
        case 'extension_action':
            return {
                id,
                type,
                extension: '',
                action: '',
                connection_id: '',
                params: {},
            };
        default:
            return { id, type };
    }
}

/** Copy of a step under a new id (for "Duplicate"). */
export function cloneStep(s: EditorStep): EditorStep {
    return {
        ...structuredClone(s),
        id: newStepId(),
        headers: s.headers?.map((h) => ({ ...h, key: newKey() })),
        fields: s.fields?.map((f) => ({ ...f, rowKey: newKey() })),
    };
}

/** A setup item of an installed preset: a value the user must choose. */
export type SetupItem = { step_id: string; field: string; label: string };

/** Open setup items by step id. */
export function setupByStep(
    setup: SetupItem[] | undefined,
): Map<string, SetupItem[]> {
    const m = new Map<string, SetupItem[]>();
    for (const s of setup ?? []) {
        m.set(s.step_id, [...(m.get(s.step_id) ?? []), s]);
    }
    return m;
}

/** Whether a step's setup field has a value now (presets.go filled). */
export function setupFilled(s: EditorStep, field: string): boolean {
    switch (field) {
        case 'template':
            return !!s.template?.name.trim() && !!s.template.language.trim();
        case 'assignee_id':
            return !!s.assignee_id;
        case 'group_id':
            return !!s.group_id;
        case 'group_ids':
            return !!s.group_ids?.length;
        case 'tags':
            return !!s.tags?.length;
    }
    const v = (stepToApi(s) as Record<string, unknown>)[field];
    if (v === undefined || v === null) return false;
    return typeof v === 'string' ? v.trim() !== '' : true;
}

/** Setup items still open for the steps as edited. */
export function pendingSetup(
    setup: SetupItem[] | undefined,
    steps: EditorStep[],
): SetupItem[] {
    const byId = new Map(steps.map((s) => [s.id, s]));
    return (setup ?? []).filter((it) => {
        const s = byId.get(it.step_id);
        return !!s && !setupFilled(s, it.field);
    });
}

/**
 * Problems the server would reject, checked in the browser so they show on
 * the canvas while editing. The server stays authoritative.
 */
export function stepProblems(
    s: EditorStep,
    t: Translate,
    /**
     * Fields of the step still open in the automation's setup (an
     * installed preset): their missing value does not block saving.
     */
    open?: ReadonlySet<string>,
    /** The installed extensions (their actions' params are checked). */
    extensions?: readonly ExtensionPoints[],
): { field: string; message: string }[] {
    const out: { field: string; message: string }[] = [];
    const add = (field: string, key: MessageKey) => {
        if (!open?.has(field)) out.push({ field, message: t(key) });
    };
    const texts: [string, string | undefined][] =
        s.type === 'reply'
            ? [['text', s.text]]
            : s.type === 'send_email'
              ? [
                    ['subject', s.subject],
                    ['body', s.body],
                ]
              : [];
    for (const [field, text] of texts) {
        const name = unknownPlaceholder(text ?? '');
        if (name)
            out.push({
                field,
                message: t('automations.problems.placeholder', { name }),
            });
    }
    if (s.retry && isRetryable(s.type) && s.retry.max > 0) {
        if (!(s.retry.max >= 0 && s.retry.max <= MAX_RETRIES)) {
            add('retry.max', 'automations.problems.retryMax');
        }
        if (!(s.retry.backoff >= 1 && s.retry.backoff <= MAX_BACKOFF_SECONDS)) {
            add('retry.backoff', 'automations.problems.retryBackoff');
        }
    }
    if (s.variable && !validVariable(s.variable)) {
        add('variable', 'automations.problems.variable');
    }
    switch (s.type) {
        case 'transfer_to_department':
            if (!s.department_id)
                add('department_id', 'automations.problems.department');
            if ((s.note?.length ?? 0) > 2000)
                add('note', 'automations.problems.handoffNote');
            break;
        case 'add_internal_note':
            if (!s.text?.trim() || (s.text?.length ?? 0) > 4000)
                add('text', 'automations.problems.note');
            break;
        case 'handoff_to_human':
        case 'ai_route_to_agent':
            if ((s.text?.length ?? 0) > 500)
                add('text', 'automations.problems.handoffNote');
            break;
        case 'ai_generate_message':
            if (!s.prompt?.trim()) add('prompt', 'automations.problems.prompt');
            break;
        case 'ai_detect_intent': {
            const list = s.intents ?? [];
            if (list.length === 0 || list.length > MAX_CHOICES) {
                add('intents', 'automations.problems.intents');
            } else if (
                list.some((x) => !INTENT_RE.test(x.trim()) || x === 'other')
            ) {
                add('intents', 'automations.problems.intentName');
            }
            break;
        }
        case 'ai_extract_fields': {
            const list = s.fields ?? [];
            if (
                list.length === 0 ||
                list.length > MAX_CHOICES ||
                list.some((f) => !validFieldKey(f.key))
            ) {
                add('fields', 'automations.problems.extractFields');
            }
            break;
        }
        case 'ai_classify_segment': {
            const tags = s.tags ?? [];
            const groups = s.group_ids ?? [];
            if ((tags.length === 0) === (groups.length === 0)) {
                add('tags', 'automations.problems.segment');
            } else if (
                tags.length > MAX_CHOICES ||
                groups.length > MAX_CHOICES ||
                tags.some((x) => !x.trim() || x.trim().length > 60)
            ) {
                add('tags', 'automations.problems.segment');
            }
            break;
        }
        case 'ai_build_profile':
            if (s.attribute && !ATTR_RE.test(s.attribute))
                add('attribute', 'automations.problems.attribute');
            break;
        case 'extension_action': {
            if (!s.extension || !s.action) {
                add('action', 'automations.problems.extensionAction');
                break;
            }
            const found = findPoint(
                extensions,
                'actions',
                s.extension,
                s.action,
            );
            if (found) {
                for (const p of paramProblems(found.point, s.params, true, t))
                    if (!open?.has(p.field)) out.push(p);
            }
            break;
        }
    }
    switch (s.type) {
        case 'reply':
            if (!s.text?.trim()) add('text', 'automations.problems.text');
            break;
        case 'send_template':
            if (!s.template?.name || !s.template.language) {
                add('template', 'automations.problems.template');
            }
            break;
        case 'add_tag':
        case 'remove_tag':
            if (!s.tag?.trim()) add('tag', 'automations.problems.tag');
            break;
        case 'add_to_group':
            if (!s.group_id) add('group_id', 'automations.problems.group');
            break;
        case 'http_request':
            if (!/^https:\/\/[^/\s]+/i.test((s.url ?? '').trim())) {
                add('url', 'automations.problems.url');
            }
            break;
        case 'send_email':
            if (
                !(s.to ?? '').includes('@') ||
                !s.subject?.trim() ||
                !s.body?.trim()
            ) {
                add('', 'automations.problems.email');
            }
            break;
        case 'delay': {
            const v = s.seconds ?? 0;
            if (!(v >= 1 && v <= MAX_DELAY_SECONDS)) {
                add('seconds', 'automations.problems.delay');
            }
            break;
        }
        case 'mute': {
            const v = s.seconds ?? 0;
            if (!(v >= MIN_MUTE_SECONDS && v <= MAX_MUTE_SECONDS)) {
                add('seconds', 'automations.problems.mute');
            }
            break;
        }
        case 'condition':
            if (
                s.if &&
                isVarField(s.if.field) &&
                !validVariable(s.if.field.slice(4))
            ) {
                add('if.field', 'automations.problems.variable');
            }
            if (
                s.if &&
                operatorNeedsValue(s.if.operator) &&
                !(s.if.value ?? '').trim()
            ) {
                add('if.value', 'automations.problems.conditionValue');
            }
            if (s.if?.field === OUTSIDE_HOURS && !hoursValid(s.if.value)) {
                add('if.value', 'automations.problems.workingHours');
            }
            break;
    }
    return out;
}

/** One line describing what a step does, for its node on the canvas. */
export function summarizeStep(
    s: EditorStep,
    t: Translate,
    lookup: {
        groups?: Map<string, string>;
        users?: Map<string, string>;
        departments?: Map<string, string>;
        extensions?: readonly ExtensionPoints[];
    } = {},
): string {
    const q = (v: string | undefined) => (v ? `'${v}'` : '…');
    switch (s.type) {
        case 'reply':
            return s.text?.trim() || t('automations.node.empty');
        case 'send_template':
            return s.template?.name
                ? `${s.template.name} · ${s.template.language}`
                : t('automations.node.empty');
        case 'add_tag':
        case 'remove_tag':
            return s.tag?.trim()
                ? `#${s.tag.trim()}`
                : t('automations.node.empty');
        case 'add_to_group':
            return s.group_id
                ? (lookup.groups?.get(s.group_id) ??
                      t('automations.fields.unknownGroup'))
                : t('automations.node.empty');
        case 'set_field':
            return `${contactFieldLabel(s.field ?? '', t)} = ${s.value ? q(s.value) : t('automations.node.cleared')}`;
        case 'condition': {
            const c = s.if;
            if (!c) return t('automations.node.empty');
            const field = conditionFieldLabel(c.field, t);
            const op = operatorLabel(c.field, c.operator, t);
            return operatorNeedsValue(c.operator)
                ? `${field} ${op} ${q(c.value)}`
                : `${field} ${op}`;
        }
        case 'http_request':
            return `${s.method ?? 'POST'} ${s.url ?? ''}`.trim();
        case 'send_email':
            return s.to?.trim()
                ? t('automations.node.emailTo', { to: s.to.trim() })
                : t('automations.node.empty');
        case 'delay':
            return t('automations.node.waitFor', {
                duration: formatDuration(s.seconds ?? 0, t),
            });
        case 'mute':
            return t('automations.node.muteFor', {
                duration: formatDuration(s.seconds ?? 0, t),
            });
        case 'assign':
            return s.assignee_id
                ? (lookup.users?.get(s.assignee_id) ??
                      t('automations.fields.anotherUser'))
                : t('automations.fields.unassign');
        case 'transfer_to_department':
            return s.department_id
                ? (lookup.departments?.get(s.department_id) ?? '…')
                : t('automations.node.empty');
        case 'close_conversation':
            return t('automations.steps.close_conversation.hint');
        case 'handoff_to_human':
        case 'ai_route_to_agent':
            return s.assignee_id
                ? (lookup.users?.get(s.assignee_id) ??
                      t('automations.fields.anotherUser'))
                : t('automations.node.toPool');
        case 'handoff_to_ai':
            return t(
                s.mode === 'awaiting_approval'
                    ? 'automations.node.aiApproval'
                    : 'automations.node.aiAutoReply',
            );
        case 'add_internal_note':
            return s.text?.trim() || t('automations.node.empty');
        case 'ai_generate_message':
            return s.prompt?.trim()
                ? `${s.output === 'send' ? '→ ' : ''}${s.prompt.trim()}`
                : t('automations.node.empty');
        case 'ai_detect_intent':
            return s.intents?.length
                ? s.intents.join(' · ')
                : t('automations.node.empty');
        case 'ai_extract_fields':
            return s.fields?.length
                ? s.fields
                      .map((f) => f.label || contactFieldLabel(f.key, t))
                      .join(', ')
                : t('automations.node.empty');
        case 'ai_classify_segment':
            if (s.group_ids?.length)
                return s.group_ids
                    .map(
                        (g) =>
                            lookup.groups?.get(g) ??
                            t('automations.fields.unknownGroup'),
                    )
                    .join(' · ');
            return s.tags?.length
                ? s.tags.map((x) => `#${x}`).join(' ')
                : t('automations.node.empty');
        case 'ai_analyze_message':
        case 'ai_auto_reply':
        case 'ai_build_profile':
            return t(mk(`automations.steps.${s.type}.hint`));
        case 'extension_action': {
            if (!s.extension || !s.action) return t('automations.node.empty');
            const found = findPoint(
                lookup.extensions,
                'actions',
                s.extension,
                s.action,
            );
            const what = found
                ? pointTitle(found.ext, found.point)
                : `${s.extension}: ${s.action}`;
            const conn =
                s.connection_id &&
                found?.ext.connections.find((c) => c.id === s.connection_id);
            return conn ? `${what} · ${conn.name}` : what;
        }
        default:
            return t('automations.node.unknownType');
    }
}

// ── API validation errors ──────────────────────────────────────────────────

export type StepError = { field: string; message: string };

/**
 * Finds the step an API error path points at, e.g. `steps[1].then[0].text`
 * (or the schema guard's `steps.1.text`), in the steps as sent. Returns the
 * step's id and the remaining field path ("" for the whole step).
 */
export function locateStep(
    steps: AutomationStep[],
    path: string,
): { id: string; field: string } | null {
    const p = path.replace(/\.(\d+)(?=\.|$)/g, '[$1]');
    if (!p.startsWith('steps[')) return null;
    let rest = p.slice('steps'.length);
    let list: AutomationStep[] | undefined = steps;
    let found: AutomationStep | undefined;
    for (;;) {
        const m = /^\[(\d+)\]/.exec(rest);
        if (!m) break;
        const next: AutomationStep | undefined = list?.[Number(m[1])];
        if (!next) break;
        found = next;
        rest = rest.slice(m[0].length);
        const b = /^\.(then|else)(?=\[)/.exec(rest);
        if (!b) break;
        list = (found as Record<string, unknown>)[b[1]!] as
            AutomationStep[] | undefined;
        rest = rest.slice(b[0].length);
    }
    if (!found?.id) return null;
    const field = rest.replace(/^\./, '');
    // "then" / "else" errors concern the condition's branches.
    return { id: found.id, field };
}

/** Splits API field errors into per-step errors and the rest. */
export function mapErrors(
    steps: AutomationStep[],
    fieldErrors: Record<string, string> | undefined,
): { steps: Record<string, StepError>; other: Record<string, string> } {
    const out = {
        steps: {} as Record<string, StepError>,
        other: {} as Record<string, string>,
    };
    for (const [path, message] of Object.entries(fieldErrors ?? {})) {
        const at = locateStep(steps, path);
        if (at) out.steps[at.id] = { field: at.field, message };
        else out.other[path] = message;
    }
    return out;
}

// ── Placeholders and conditions ────────────────────────────────────────────

export const PLACEHOLDERS = [
    '{{name}}',
    '{{first_name}}',
    '{{phone}}',
    '{{email}}',
    '{{var1}}',
    '{{var2}}',
    '{{var3}}',
    '{{var4}}',
    '{{var5}}',
    '{{attr:key}}',
    '{{message}}',
    '{{var:name}}',
] as const;

/** What a placeholder stands for, in plain words. */
export function placeholderLabel(
    ph: (typeof PLACEHOLDERS)[number],
    t: Translate,
): string {
    const key = ph.slice(2, -2);
    const n = /^var([1-5])$/.exec(key)?.[1];
    return n
        ? t('automations.contactFields.var', { n })
        : t(mk(`automations.inputs.names.${key.split(':')[0]}`));
}

/** The first "{{…}}" of a text that no run fills in (program.go). */
export function unknownPlaceholder(text: string): string | undefined {
    return (text.match(/\{\{[^{}]*\}\}/g) ?? []).find(
        (m) =>
            !/^\{\{\s*(name|first_name|phone|email|var[1-5]|message|(attr|var|event):[A-Za-z0-9_ .-]+)\s*\}\}$/.test(
                m,
            ),
    );
}

const TEXT_OPS = [
    'contains',
    'not_contains',
    'equals',
    'not_equals',
    'starts_with',
    'is_set',
    'is_not_set',
];
const BOOL_OPS = ['is_true', 'is_false'];
const TAG_OPS = ['equals', 'not_equals'];

export const CONDITION_FIELDS: { value: string; ops: string[] }[] = [
    { value: 'message.body', ops: TEXT_OPS },
    { value: OUTSIDE_HOURS, ops: BOOL_OPS },
    { value: 'message.type', ops: TEXT_OPS },
    { value: 'contact.name', ops: TEXT_OPS },
    { value: 'contact.email', ops: TEXT_OPS },
    { value: 'contact.phone', ops: TEXT_OPS },
    ...[1, 2, 3, 4, 5].map((n) => ({
        value: `contact.var${n}`,
        ops: TEXT_OPS,
    })),
    { value: 'contact.tag', ops: TAG_OPS },
    { value: 'contact.opted_out', ops: BOOL_OPS },
    { value: 'contact.came_from_ad', ops: BOOL_OPS },
    { value: 'contact.ad_source_id', ops: TAG_OPS },
    { value: 'conversation.window_open', ops: BOOL_OPS },
    { value: 'conversation.replied_from_phone', ops: BOOL_OPS },
    { value: 'conversation.department', ops: TAG_OPS },
    { value: 'event.tag', ops: TEXT_OPS },
    { value: 'event.status', ops: TEXT_OPS },
    { value: 'event.subscription', ops: TEXT_OPS },
    { value: 'event.reaction', ops: TEXT_OPS },
    { value: 'event.reason', ops: TEXT_OPS },
];

/** Condition fields of run variables: var.<name>. */
export function isVarField(field: string): boolean {
    return field.startsWith('var.');
}

/** Condition fields of an extension event's values: event.data.<key>. */
export function isEventDataField(field: string): boolean {
    return field.startsWith('event.data.');
}

export function conditionFieldLabel(field: string, t: Translate): string {
    const m = /^contact\.var([1-5])$/.exec(field);
    if (m) return t('automations.conditionFields.var', { n: m[1]! });
    if (isEventDataField(field))
        return t('automations.conditionFields.eventData', {
            name: field.slice('event.data.'.length),
        });
    if (isVarField(field))
        return t('automations.conditionFields.runVar', {
            name: field.slice(4),
        });
    return CONDITION_FIELDS.some((f) => f.value === field)
        ? t(mk(`automations.conditionFields.${field.replace('.', '_')}`))
        : field;
}

export function operatorsFor(field: string): string[] {
    return CONDITION_FIELDS.find((f) => f.value === field)?.ops ?? TEXT_OPS;
}

export function operatorLabel(field: string, op: string, t: Translate): string {
    if (field === 'contact.tag') {
        return op === 'not_equals' || op === 'not_contains'
            ? t('automations.operators.not_has_tag')
            : t('automations.operators.has_tag');
    }
    if (field === OUTSIDE_HOURS) {
        return op === 'is_false'
            ? t('automations.operators.inside_hours')
            : t('automations.operators.outside_hours');
    }
    return [...TEXT_OPS, ...BOOL_OPS].includes(op)
        ? t(mk(`automations.operators.${op}`))
        : op;
}

// ── Templates ──────────────────────────────────────────────────────────────

/**
 * Variables a template expects in its body and text header: positional
 * ({{1}}, {{2}} → a list) or named ({{order_id}} → an object).
 */
export function templateVariables(components: Record<string, unknown>[]): {
    body: { named: boolean; names: string[] };
    header: { named: boolean; names: string[] };
} {
    const scan = (type: string) => {
        const c = components.find(
            (x) => String(x.type ?? '').toUpperCase() === type,
        );
        const text = typeof c?.text === 'string' ? c.text : '';
        const names = [
            ...new Set(
                [...text.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].map(
                    (m) => m[1]!,
                ),
            ),
        ];
        const named = names.some((n) => !/^\d+$/.test(n));
        if (!named) names.sort((a, b) => Number(a) - Number(b));
        return { named, names };
    };
    return { body: scan('BODY'), header: scan('HEADER') };
}

/** Template values beyond variables and header media (campaigns.Extras). */
const EXTRA_KEYS = [
    'location',
    'coupon_code',
    'expiration_time_ms',
    'cards',
    'otp_code',
    'flow',
] as const;

type Extras = Pick<
    NonNullable<EditorStep['template']>,
    (typeof EXTRA_KEYS)[number]
>;

function pickExtras(tpl: Record<string, unknown>): Extras {
    const out: Record<string, unknown> = {};
    for (const k of EXTRA_KEYS) if (tpl[k] !== undefined) out[k] = tpl[k];
    return out as Extras;
}
