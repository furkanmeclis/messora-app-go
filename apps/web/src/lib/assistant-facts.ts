import type { MessageKey, Translate } from '../i18n/translate.ts';

/**
 * The approval card in the reader's words: every argument of a call that
 * waits for the member, by a readable name. Nothing is left out: a field
 * without a name of its own is shown as "Other field (name)", and an empty
 * value is one that will be cleared. Mirrored by the app's
 * apps/mobile/src/features/assistant/facts.ts.
 */

export type Fact = { label: string; value: string };

export type Words = {
    t: Translate;
    /** A date and time as the member reads it. */
    date: (iso: string) => string;
    /** An automation's step and trigger, by type. */
    step: (type: string) => string;
    trigger: (type: string) => string;
    /** Names of the records behind the ids (AssistantPart.records). */
    records?: readonly { id: string; name: string }[];
    /** How many people the call reaches; count is null when not known. */
    people?: { count: number | null };
    /** What Meta is estimated to charge; amount is null when not known. */
    cost?: { amount: string | null; currency: string; unpriced: number };
    /** About how many credits a new routine uses; null when not known. */
    credits?: { per_run: number | null; per_month: number | null };
    /** An amount of money as the member reads it. */
    money?: (amount: string, currency: string) => string;
};

type Obj = Record<string, unknown>;

const text = (t: Translate, key: string): string | null => {
    const s = t(key as MessageKey);
    return s === key ? null : s;
};

/** Which words an argument gets (`assistant.args.*`). */
const ARGS: Record<string, string> = {
    accepted_warnings: 'warnings',
    tag_name: 'tag',
    tags: 'tag',
    body: 'text',
    caption: 'text',
    template_name: 'template',
    template_language: 'language',
    content_language: 'language',
    lang: 'language',
    discount_text: 'discount',
    starts_at: 'from',
    ends_at: 'until',
    scheduled_at: 'when',
    suggested_start_at: 'when',
    resume_at: 'when',
    back_at: 'until',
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
    contact_type: 'type',
    media_asset_id: 'file',
    image_asset_id: 'file',
    image_media_id: 'file',
    image_url: 'file',
    media: 'file',
    phone_number_id: 'number',
    reply_department_id: 'department',
    label_ids: 'labels',
    draftId: 'template',
    endpointId: 'webhook',
    profileId: 'profile',
    ai_profile_id: 'profile',
    extensionKey: 'extension',
    messageId: 'message',
    user_id: 'member',
    system_prompt: 'instructions',
    for_ai: 'forAi',
    attributes: 'fields',
    values: 'settings',
    business_hours: 'hours',
    auto_reply: 'autoReply',
    automatic: 'autoReply',
    handoff_options: 'handoff',
    read_files: 'readFiles',
    reply_to: 'replyTo',
    interactive: 'buttons',
    template_params: 'params',
    parameters: 'params',
    max_mps: 'speed',
    include_unknown_consent: 'unknownConsent',
    run_button_automations: 'buttonAutomations',
    resend_plan: 'resend',
    accept_privacy: 'privacy',
    privacy_version: 'privacyVersion',
    confirmed_category: 'category',
    if: 'condition',
    then: 'yesBranch',
    else: 'noBranch',
    seconds: 'wait',
    accountId: 'account',
    all_sources: 'allSources',
    allowed_actions: 'allowed',
    approvalId: 'approval',
    ask_first: 'askFirst',
    assetId: 'file',
    assign_to: 'assignTo',
    at: 'when',
    attribution_days: 'attributionDays',
    button_text: 'button',
    by_length: 'replyPace',
    campaignLabelId: 'labels',
    classify_campaign_replies: 'classify',
    connectionId: 'connection',
    connection_id: 'connection',
    consented_only: 'consentedOnly',
    context_messages: 'contextMessages',
    cooldown_seconds: 'wait',
    data_collection: 'dataCollection',
    data_sharing_notice: 'dataNotice',
    date_format: 'dateFormat',
    de: 'language',
    default_locale: 'language',
    default_timezone: 'timezone',
    deliveryId: 'delivery',
    disclosure_mode: 'disclosure',
    documentId: 'document',
    ecosystem_rate_pct: 'deferredRate',
    email_digest: 'emailDigest',
    entryId: 'entry',
    event: 'events',
    first_response_minutes: 'firstResponse',
    from_user_id: 'fromMember',
    handoff_when_complete: 'handComplete',
    id: 'record',
    in_app: 'inApp',
    jobId: 'job',
    label: 'name',
    marketing_consent: 'marketing',
    max_replies_per_hour: 'maxReplies',
    max_seconds: 'limit',
    min_attempts: 'minimum',
    min_seconds: 'minimum',
    min_signals: 'minimum',
    mobile_previews: 'previews',
    mobile_push: 'push',
    monthly_limit: 'limit',
    new_path: 'newPath',
    next_response_minutes: 'nextResponse',
    no_reply_needed: 'noReplyNeeded',
    on_critical_intents: 'handCritical',
    on_human_takeover: 'handTakeover',
    on_low_confidence: 'handUnsure',
    on_no_answer: 'handNoAnswer',
    on_request: 'handRequest',
    on_unauthorized_action: 'handForbidden',
    opt_out_rate_pct: 'optOutRate',
    organization_name: 'name',
    page_limit: 'pageLimit',
    phoneNumberId: 'number',
    phrases: 'keywords',
    previous_campaign: 'previousCampaign',
    quality_stop: 'qualityLevel',
    quiet_hours: 'quietHours',
    reaction_map: 'reaction',
    reasons: 'reason',
    recipientId: 'recipient',
    refresh_every: 'refresh',
    reply_pace: 'replyPace',
    resolution_minutes: 'resolution',
    resume: 'keywords',
    resume_message: 'resumeMessage',
    sample_contact_id: 'sample',
    send_read_receipts: 'readReceipts',
    share_by_default: 'shareByDefault',
    sourceId: 'source',
    source_ids: 'sources',
    stop: 'keywords',
    stop_message: 'stopMessage',
    stop_on_account_restriction: 'stopRestricted',
    stop_on_deferred: 'stopDeferred',
    stop_on_quality_drop: 'stopQuality',
    stop_on_template_paused: 'stopTemplate',
    storeId: 'store',
    templateTagId: 'tag',
    ticket_priority: 'priority',
    time_format: 'timeFormat',
    unassigned_enabled: 'unassigned',
    unassigned_minutes: 'unassignedMinutes',
    unknown_marketing: 'unknownConsent',
    visibility: 'visibleTo',
    waiting_enabled: 'waiting',
    waiting_minutes: 'waitingMinutes',
    warn_before_minutes: 'warnBefore',
    stop_on_131048: 'stopSpam',
};

/** Objects whose keys are the workspace's own words. */
const OWN_KEYS = new Set([
    'attributes',
    'values',
    'reaction_map',
    'template_params',
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}$/i;
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d/;
/** How many items of a list the card spells out. */
const LISTED = 20;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const isObj = (v: unknown): v is Obj =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
const isEmpty = (v: unknown): boolean =>
    v === null ||
    v === '' ||
    (Array.isArray(v) && v.length === 0) ||
    (isObj(v) && Object.keys(v).length === 0);

/** "Contact" for contact_id, contactId and contact_ids. */
function wordOf(key: string): string {
    if (ARGS[key]) return ARGS[key];
    return key.replace(/(_id|Id|_ids|Ids)$/, '');
}

export function labelOf(t: Translate, key: string): string {
    const n = /^var([1-5])$/.exec(key)?.[1];
    if (n) return t('assistant.args.var', { n });
    return (
        text(t, `assistant.args.${wordOf(key)}`) ??
        t('assistant.args.other', { name: key })
    );
}

/** A state or kind of the API ("APPROVED") in the reader's words. */
export function valueWord(t: Translate, v: string): string {
    return (
        (/^[A-Za-z_]+$/.test(v) &&
            text(t, `assistant.values.${v.toLowerCase()}`)) ||
        v
    );
}

function scalar(w: Words, v: unknown): string {
    if (typeof v === 'boolean') return w.t(v ? 'common.yes' : 'common.no');
    if (typeof v !== 'string') return String(v);
    if (UUID.test(v))
        return w.records?.find((r) => r.id === v)?.name ?? `…${v.slice(-8)}`;
    if (ISO.test(v) && !Number.isNaN(Date.parse(v))) return w.date(v);
    return v;
}

/** Free text is shown as written; only a kind or state is translated. */
const KINDS = new Set([
    'accepted_warnings',
    'action',
    'assignment_mode',
    'audience',
    'category',
    'classes',
    'confirmed_category',
    'days',
    'disclosure_mode',
    'email_digest',
    'format',
    'header',
    'kind',
    'marketing_consent',
    'match',
    'mode',
    'no_reply_from',
    'on_human_takeover',
    'priority',
    'quality_stop',
    'reaction',
    'reaction_map',
    'reasons',
    'refresh_every',
    'reopen_rule',
    'role',
    'scope',
    'status',
    'subscription',
    'ticket_priority',
    'to',
    'type',
    'unknown_marketing',
    'visibility',
]);

/**
 * A segment's rules in the API's own words ("tag has vip AND …"): who
 * approves a segment decides on exactly these.
 */
function rules(w: Words, node: unknown): string {
    const n = (node ?? {}) as Obj;
    const s = Array.isArray(n.rules)
        ? n.rules
              .map((r) => {
                  const inner = rules(w, r);
                  return isObj(r) && Array.isArray(r.rules)
                      ? `(${inner})`
                      : inner;
              })
              .join(` ${String(n.op ?? 'and').toUpperCase()} `)
        : [n.field, n.operator, n.value]
              .filter((x) => x !== null && x !== undefined)
              .map((x) =>
                  Array.isArray(x)
                      ? x.map((y) => scalar(w, y)).join(', ')
                      : isObj(x)
                        ? restOf(w, x, [])
                        : scalar(w, x),
              )
              .join(' ');
    return n.not === true ? `NOT (${s})` : s;
}

/** What is left of a part besides the fields already said. */
function restOf(w: Words, o: Obj, said: readonly string[], own = false) {
    return Object.entries(o)
        .filter(([k, v]) => !said.includes(k) && v !== undefined)
        .map(([k, v]) => {
            const value = isEmpty(v)
                ? w.t('assistant.tool.cleared')
                : describe(w, k, v);
            return `${own ? k : labelOf(w.t, k)}: ${value}`;
        })
        .join(', ');
}

/** Where a button leads: what approving it puts in the customer's hand. */
function buttonLine(w: Words, b: Obj): string {
    const type = str(b.type).toLowerCase();
    // An example is a sample of a variable link, but the code of a coupon.
    const target =
        str(b.url) ||
        str(b.phone_number) ||
        (type === 'copy_code' ? [b.example].flat().map(String).join(', ') : '');
    const said = ['type', 'text', 'url', 'phone_number', 'example'];
    return [
        `${w.t('assistant.parts.button', { type: valueWord(w.t, type) })}: ${[str(b.text), target].filter(Boolean).join(' → ')}`,
        restOf(w, b, said),
    ]
        .filter(Boolean)
        .join(', ');
}

/**
 * A template's parts, a line each: what the customer will read, see and
 * tap. Samples of the variables are left out, they are only for Meta.
 */
function templateLines(w: Words, parts: unknown[]): string[] {
    const { t } = w;
    return parts.flatMap((p) => {
        const c = (p ?? {}) as Obj;
        const type = str(c.type).toLowerCase();
        const said = ['type', 'text', 'format', 'example', 'buttons', 'cards'];
        const rest = restOf(w, c, said);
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
                    format && format !== 'text' ? valueWord(t, format) : '',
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
            out.push(
                line(t('assistant.args.other', { name: type }), str(c.text)),
            );
        if (Array.isArray(c.buttons))
            for (const b of c.buttons)
                out.push(buttonLine(w, (b ?? {}) as Obj));
        if (Array.isArray(c.cards))
            c.cards.forEach((card, i) => {
                const inner = (card as Obj | null)?.components;
                out.push(
                    t('assistant.parts.card', { n: i + 1 }),
                    ...templateLines(w, Array.isArray(inner) ? inner : []),
                );
            });
        return out.filter(Boolean);
    });
}

/** An automation's steps, a line each, branches indented by number. */
function stepLines(w: Words, steps: unknown[], prefix = ''): string[] {
    return steps.flatMap((s, i) => {
        const o = (s ?? {}) as Obj;
        const n = `${prefix}${i + 1}`;
        const rest = restOf(w, o, ['type', 'id', 'then', 'else']);
        const out = [`${n}. ${w.step(str(o.type))}${rest ? ` (${rest})` : ''}`];
        for (const k of ['then', 'else'] as const) {
            const branch = o[k];
            if (!Array.isArray(branch) || branch.length === 0) continue;
            out.push(
                `${n} ${labelOf(w.t, k)}:`,
                ...stepLines(w, branch, `${n}.`),
            );
        }
        return out;
    });
}

function describe(w: Words, key: string, v: unknown): string {
    if (key === 'trigger_type' && typeof v === 'string') return w.trigger(v);
    if ((key === 'definition' || key === 'if') && isObj(v)) {
        if (Array.isArray(v.rules) || 'field' in v) return rules(w, v);
    }
    if (Array.isArray(v)) {
        if (key === 'steps') return stepLines(w, v).join('\n');
        if (key === 'components' && v.every(isObj) && v.some((c) => c.type))
            return templateLines(w, v).join('\n');
        const shown = v.slice(0, LISTED).map((x) => describe(w, key, x));
        const rest = v.length - shown.length;
        const list = shown.join(v.some(isObj) ? '; ' : ', ');
        return rest > 0
            ? `${list} ${w.t('assistant.tool.more', { count: rest })}`
            : list;
    }
    if (isObj(v)) {
        // What a campaign's buttons mean, by the button's own text.
        if (key === 'reaction_map')
            return Object.entries(v)
                .map(([k, x]) => `${k}: ${valueWord(w.t, String(x))}`)
                .join(', ');
        if (OWN_KEYS.has(key)) return restOf(w, v, [], true);
        // A template's language: {code: 'tr'}.
        if (key === 'language' && typeof v.code === 'string') return v.code;
        // What is written first, then everything else.
        const main = ['body', 'text', 'name'].find(
            (k) => typeof v[k] === 'string' && v[k],
        );
        if (!main) return restOf(w, v, []);
        const rest = restOf(w, v, [main]);
        return `${str(v[main])}${rest ? ` (${rest})` : ''}`;
    }
    if (typeof v === 'string' && KINDS.has(key)) return valueWord(w.t, v);
    return scalar(w, v);
}

/** The estimated cost: never 0 for one that is not known. */
function costValue(w: Words, c: NonNullable<Words['cost']>): string {
    if (c.amount === null || !c.currency)
        return w.t('assistant.tool.peopleUnknown');
    const amount =
        w.money?.(c.amount, c.currency) ?? `${c.amount} ${c.currency}`;
    return c.unpriced > 0
        ? w.t('assistant.tool.costAtLeast', { amount })
        : amount;
}

/** An estimate, without the decimals nobody can know. */
const about = (n: number) =>
    String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

/** What a waiting call would do, as label and value. */
export function approvalFacts(
    w: Words,
    tool: string,
    args: Record<string, unknown> | undefined,
): Fact[] {
    const out: Fact[] = [];
    if (w.people)
        out.push({
            label: w.t('assistant.args.people'),
            value:
                w.people.count === null
                    ? w.t('assistant.tool.peopleUnknown')
                    : String(w.people.count),
        });
    if (w.cost)
        out.push({
            label: w.t('assistant.args.estimatedCost'),
            value: costValue(w, w.cost),
        });
    if (w.credits)
        out.push({
            label: w.t('assistant.args.routineCredits'),
            value:
                w.credits.per_run === null || w.credits.per_month === null
                    ? w.t('assistant.tool.peopleUnknown')
                    : w.t('assistant.tool.routineCredits', {
                          run: about(w.credits.per_run),
                          month: about(w.credits.per_month),
                      }),
        });
    for (const [key, v] of Object.entries(args ?? {})) {
        // Only guards a retry; it changes nothing.
        if (v === undefined || key === 'idempotency_key') continue;
        const cleared = /^clear_(.+)$/.exec(key)?.[1];
        if (cleared && typeof v === 'boolean') {
            if (v)
                out.push({
                    label: labelOf(w.t, cleared),
                    value: w.t('assistant.tool.cleared'),
                });
            continue;
        }
        const label =
            key === 'audience' && tool.endsWith('_note')
                ? w.t('assistant.args.visibleTo')
                : key === 'ticketId' || key === 'ticket_id'
                  ? w.t('assistant.args.ticket')
                  : key === 'draftId' && tool.endsWith('_ai_draft')
                    ? w.t('assistant.args.draft')
                    : labelOf(w.t, key);
        out.push({
            label,
            value: isEmpty(v)
                ? w.t('assistant.tool.cleared')
                : describe(w, key, v),
        });
    }
    return out;
}

/** What a tool is called, in the reader's language. */
export function toolTitle(
    t: Translate,
    part: { type?: string; name?: string; title?: string },
): string {
    return (
        (part.name && text(t, `assistant.tools.${part.name}`)) ||
        part.title ||
        t('assistant.tool.unknown')
    );
}

/** Why a step failed, in the reader's words; never the API's own message. */
export function stepProblem(t: Translate, code: string | undefined): string {
    if (code) {
        const own = text(t, `assistant.problems.${code}`);
        if (own) return own;
        const known = text(t, `errors.${code}`);
        // A text with a detail to fill in says nothing without it.
        if (known && !/\{\w+\}/.test(known)) return known;
    }
    return t('assistant.problems.generic');
}
