import { fold } from '../i18n/text.ts';

/**
 * The webhook event catalogue as the panel shows it: events
 * grouped by category, an example payload for each (docs/WEBHOOKS.md) and
 * the checks of the endpoint form. Pure functions: unit-tested.
 */

export const EVENT_GROUPS = [
    'messages',
    'conversations',
    'campaigns',
    'contacts',
    'templates',
    'partner',
    'other',
] as const;
export type EventGroup = (typeof EVENT_GROUPS)[number];

/**
 * The Partner API's events (docs/PARTNERS.md "Webhook events"): only a
 * provider workspace receives them; they are set through
 * /partner/webhook-endpoints and every payload carries the sub-customer.
 */
export const PARTNER_EVENT_TYPES = [
    'message.sent',
    'message.delivered',
    'message.read',
    'message.failed',
    'credit.low',
    'credit.expired',
    'recipient.opted_out',
    'reply.received',
] as const;
export type PartnerEventType = (typeof PARTNER_EVENT_TYPES)[number];

/** Whether type is a Partner API event. */
export function isPartnerEvent(type: string): type is PartnerEventType {
    return (PARTNER_EVENT_TYPES as readonly string[]).includes(type);
}

/** Splits selected event types into the workspace's and the Partner API's. */
export function splitEventTypes(types: readonly string[]): {
    standard: string[];
    partner: string[];
} {
    return {
        standard: types.filter((t) => !isPartnerEvent(t)),
        partner: types.filter((t) => isPartnerEvent(t)),
    };
}

const PREFIX_GROUP: Record<string, EventGroup> = {
    message: 'messages',
    conversation: 'conversations',
    campaign: 'campaigns',
    contact: 'contacts',
    template: 'templates',
};

/** The group of an event type; types of a new family land in "other". */
export function groupOf(type: string): EventGroup {
    if (isPartnerEvent(type)) return 'partner';
    return PREFIX_GROUP[type.split('.')[0] ?? ''] ?? 'other';
}

/** The i18n key of an event type ("message.received" → "message_received"). */
export function eventKey(type: string): string {
    return type.replace(/[^a-z0-9]+/gi, '_');
}

export type EventItem = { type: string; description: string };
export type Grouped<T extends EventItem> = { group: EventGroup; events: T[] };

/**
 * Groups a catalogue in the fixed group order (catalogue order inside a
 * group); empty groups are left out. match filters events (search).
 */
export function groupEvents<T extends EventItem>(
    catalogue: readonly T[],
    match: (e: T) => boolean = () => true,
): Grouped<T>[] {
    return EVENT_GROUPS.map((group) => ({
        group,
        events: catalogue.filter((e) => groupOf(e.type) === group && match(e)),
    })).filter((g) => g.events.length > 0);
}

/** Case- and diacritic-insensitive search over the type and descriptions. */
export function matchesQuery(query: string, ...texts: string[]): boolean {
    const q = fold(query.trim());
    if (!q) return true;
    return texts.some((t) => fold(t).includes(q));
}

/** Whether all, some or none of types are selected (a tri-state box). */
export function selectionState(
    selected: ReadonlySet<string>,
    types: readonly string[],
): boolean | 'indeterminate' {
    const n = types.filter((t) => selected.has(t)).length;
    if (n === 0) return false;
    return n === types.length ? true : 'indeterminate';
}

/** selected with every one of types switched on (or off). */
export function toggleAll(
    selected: ReadonlySet<string>,
    types: readonly string[],
    on: boolean,
): Set<string> {
    const out = new Set(selected);
    for (const t of types) {
        if (on) out.add(t);
        else out.delete(t);
    }
    return out;
}

// ── URL checks ─────────────────────────────────────────────────────────────

function privateIPv4(h: string): boolean {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
    if (!m) return false;
    const [a, b] = [Number(m[1]), Number(m[2])];
    return (
        a === 10 ||
        a === 127 ||
        a === 0 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        (a === 100 && b >= 64 && b <= 127)
    );
}

/**
 * Whether a host name points at a private network by its look: loopback,
 * RFC 1918, link-local, unique local IPv6, localhost and the internal
 * suffixes. (The server resolves names and decides; this is only a hint.)
 */
export function isPrivateHost(host: string): boolean {
    const h = host
        .toLowerCase()
        .replace(/^\[|\]$/g, '')
        .replace(/\.$/, '');
    if (privateIPv4(h)) return true;
    if (h.includes(':')) {
        return (
            h === '::1' ||
            h === '::' ||
            /^f[cd][0-9a-f]{2}:/.test(h) ||
            /^fe[89ab][0-9a-f]:/.test(h)
        );
    }
    return (
        h === 'localhost' ||
        h.endsWith('.localhost') ||
        h.endsWith('.local') ||
        h.endsWith('.internal') ||
        h.endsWith('.lan') ||
        h.endsWith('.home.arpa') ||
        !h.includes('.')
    );
}

export type UrlCheck =
    | { ok: false; error: 'empty' | 'invalid' | 'scheme' | 'credentials' }
    | { ok: true; insecure: boolean; private: boolean };

/** Checks an endpoint URL before it is sent (the API checks again). */
export function checkEndpointUrl(raw: string): UrlCheck {
    const s = raw.trim();
    if (!s) return { ok: false, error: 'empty' };
    let u: URL;
    try {
        u = new URL(s);
    } catch {
        return { ok: false, error: 'invalid' };
    }
    if (u.protocol !== 'https:' && u.protocol !== 'http:')
        return { ok: false, error: 'scheme' };
    if (!u.hostname || s.length > 2048) return { ok: false, error: 'invalid' };
    if (u.username || u.password) return { ok: false, error: 'credentials' };
    return {
        ok: true,
        insecure: u.protocol === 'http:',
        private: isPrivateHost(u.hostname),
    };
}

// ── Example payloads (docs/WEBHOOKS.md "Events") ───────────────────────────

const ID = {
    event: '01a207bd-bfc2-729b-b21e-020333b3cae2',
    message: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a01',
    conversation: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a02',
    phone: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a03',
    contact: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a04',
    user: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a05',
    campaign: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a06',
    endpoint: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a07',
    template: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a08',
    account: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a09',
};
const AT = '2026-11-23T09:30:05.123Z';
const contact = {
    id: ID.contact,
    phone: '+905551112233',
    wa_user_id: '',
    wa_username: '',
    name: 'Ali',
};

const message = {
    message_id: ID.message,
    wamid: 'wamid.HBgMOTA1NTUxMTEyMjMzFQIAEhgg',
    conversation_id: ID.conversation,
    phone_number_id: ID.phone,
    direction: 'inbound',
    message_type: 'text',
    status: 'received',
    contact,
};

const conversation = (status: string, assignee: string | null) => ({
    conversation_id: ID.conversation,
    phone_number_id: ID.phone,
    contact,
    status,
    assignee_id: assignee,
    actor: { type: 'user', id: ID.user },
});

const campaign = (status: string, lastError: string | null) => ({
    campaign_id: ID.campaign,
    name: 'November launch',
    status,
    total_recipients: 1200,
    counts: {
        recipients_queued: 1180,
        recipients_skipped: 20,
        sent: 300,
        delivered: 850,
        read: 20,
        failed: 10,
    },
    last_error: lastError,
    end_reason: null,
    scheduled_at: null,
    started_at: '2026-11-23T08:00:00Z',
    finished_at: '2026-11-23T09:30:00Z',
});

const contactData = (optedOut: boolean, source = 'api') => ({
    contact_id: ID.contact,
    phone: '+905551112233',
    wa_user_id: '',
    wa_username: '',
    name: 'Zeynep',
    email: null,
    opted_out: optedOut,
    opted_out_at: optedOut ? '2026-11-23T09:30:00Z' : null,
    source,
    updated_at: '2026-11-23T09:30:00Z',
});

const DATA: Record<string, unknown> = {
    'message.received': {
        ...message,
        text: 'Where is my order?',
        reply_to_wamid: null,
        occurred_at: '2026-11-23T09:30:04Z',
    },
    'message.auto_reply': {
        ...message,
        text: 'Thank you for contacting us, we will get back to you.',
        reply_to_wamid: null,
        auto_reply: {
            automatic: true,
            decided_by: 'signals',
            signals: ['timing', 'phrase'],
            pending: false,
        },
        occurred_at: '2026-11-23T09:30:04Z',
    },
    'message.status': {
        ...message,
        direction: 'outbound',
        status: 'delivered',
        campaign_id: ID.campaign,
        error: null,
        occurred_at: '2026-11-23T09:30:04Z',
    },
    'conversation.assigned': conversation('open', ID.user),
    'conversation.closed': conversation('closed', ID.user),
    'conversation.reopened': {
        ...conversation('open', null),
        actor: { type: 'system', id: null },
    },
    'campaign.scheduled': {
        ...campaign('scheduled', null),
        total_recipients: 0,
        counts: {},
        scheduled_at: '2026-11-24T08:00:00Z',
        started_at: null,
    },
    'campaign.unscheduled': {
        ...campaign('draft', null),
        total_recipients: 0,
        counts: {},
        started_at: null,
    },
    'campaign.started': {
        ...campaign('running', null),
        counts: { recipients_queued: 1180, recipients_skipped: 20 },
    },
    'campaign.completed': campaign('completed', null),
    'campaign.failed': campaign(
        'failed',
        'The template was paused by Meta (132015).',
    ),
    'campaign.cancelled': campaign('cancelled', null),
    'contact.created': contactData(false),
    'contact.updated': contactData(false, 'manual'),
    'contact.opted_out': contactData(true, 'manual'),
    'contact.opted_in': contactData(false, 'manual'),
    'template.status': {
        template_id: ID.template,
        meta_template_id: '1203948576612345',
        account_id: ID.account,
        waba_id: '104996745859234',
        name: 'order_shipped',
        language: 'tr',
        category: 'UTILITY',
        status: 'REJECTED',
        previous_status: 'PENDING',
        reason: 'INVALID_FORMAT',
        detail: null,
        source: 'meta',
        occurred_at: '2026-11-23T09:30:04Z',
    },
    'webhook.test': {
        endpoint_id: ID.endpoint,
        message: 'This is a test event from Messora.',
    },
    ...partnerExamples(),
};

function partnerExamples(): Record<string, unknown> {
    const customer = {
        id: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a10',
        external_id: 'acc-1042',
        display_name: 'Yıldız Muhasebe',
    };
    const balance = {
        available: 40,
        reserved: 2,
        next_expiry: '2027-01-31T21:00:00Z',
        next_expiry_amount: 40,
    };
    const send = (status: string, state: string) => ({
        id: ID.message,
        customer,
        to: '+905551112233',
        phone_number_id: ID.phone,
        template: { name: 'invoice_ready', language: 'tr' },
        status,
        wamid: 'wamid.HBgMOTA1NTUxMTEyMjMzFQIAEhgg',
        credits: { amount: 2, state },
        error:
            status === 'failed'
                ? { code: '131026', title: 'Message undeliverable' }
                : null,
        created_at: '2026-11-23T09:30:00Z',
        sent_at: status === 'failed' ? null : '2026-11-23T09:30:02Z',
        delivered_at:
            status === 'delivered' || status === 'read'
                ? '2026-11-23T09:30:04Z'
                : null,
        read_at: status === 'read' ? '2026-11-23T09:31:00Z' : null,
        failed_at: status === 'failed' ? '2026-11-23T09:30:03Z' : null,
    });
    return {
        'message.sent': send('sent', 'consumed'),
        'message.delivered': send('delivered', 'consumed'),
        'message.read': send('read', 'consumed'),
        'message.failed': send('failed', 'released'),
        'credit.low': { customer, threshold: 50, balance },
        'credit.expired': { customer, expired: 120, balance },
        'recipient.opted_out': {
            customer,
            phone: '+905551112233',
            wa_user_id: '',
            wa_username: '',
            scope: 'global',
            source: 'keyword',
            reason: 'Keyword: İPTAL',
            opted_out_at: AT,
            attribution: 'last_sent',
        },
        'reply.received': {
            customer,
            attribution: 'quoted',
            in_reply_to: ID.message,
            other_customers: [],
            message_id: '01a207bd-9b11-7c41-8a6e-3f0e2d1c0a11',
            wamid: 'wamid.HBgMOTA1NTUxMTEyMjMzFQIAEhgh',
            phone_number_id: ID.phone,
            from: '+905551112233',
            from_user_id: '',
            from_username: '',
            profile_name: 'Ali',
            message_type: 'text',
            text: 'Teşekkürler, ödedim.',
            media: null,
            reply_to_wamid: 'wamid.HBgMOTA1NTUxMTEyMjMzFQIAEhgg',
            received_at: AT,
        },
    };
}

/** Whether an example payload exists for type. */
export function hasExample(type: string): boolean {
    return type in DATA;
}

/** The whole request body of type (the envelope around its data). */
export function examplePayload(type: string): Record<string, unknown> {
    return {
        id: ID.event,
        type,
        version: 1,
        created_at: AT,
        data: DATA[type] ?? {},
    };
}

/** examplePayload as indented JSON. */
export function exampleJSON(type: string): string {
    return JSON.stringify(examplePayload(type), null, 2);
}

/** A delivery still on its way (the test panel keeps polling). */
export function deliveryInFlight(status: string): boolean {
    return status === 'pending' || status === 'delivering';
}

/** A response body cut to n characters for display. */
export function excerpt(body: string | null | undefined, n = 600): string {
    if (!body) return '';
    return body.length > n ? `${body.slice(0, n)}…` : body;
}
