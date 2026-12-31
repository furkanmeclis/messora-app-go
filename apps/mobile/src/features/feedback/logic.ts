import type { Schemas } from '@/api/client';
import type { MessageKey, Translate } from '@/i18n/translate';

/**
 * The feedback engine in the app (docs/SUPPORT.md "Feedback engine"), the
 * same rules as the panel's (apps/web/src/lib/feedback.ts).
 */
export type Form = Schemas['FeedbackForm'];
export type FormPart = Schemas['FeedbackFormPart'];
export type State = Schemas['FeedbackState'];
export type Frequency = Schemas['FeedbackFrequency'];
export type Display = Schemas['FeedbackDisplay'];

export const FREQUENCIES: Frequency[] = ['daily', 'weekly', 'monthly', 'never'];

/** What the menus call a module; one renamed there is renamed here too. */
const NAMES: Record<string, MessageKey | { brand: string }> = {
    inbox: 'nav.inbox',
    contacts: 'nav.contacts',
    campaigns: 'nav.campaigns',
    templates: 'nav.templates',
    automations: 'nav.automations',
    library: 'nav.library',
    'ai-assistant': 'nav.assistant',
    'ai-agents': 'nav.agents',
    'ai-knowledge': 'feedback.modules.knowledge',
    departments: 'feedback.modules.departments',
    tickets: 'nav.tickets',
    'public-api': 'feedback.modules.apiKeys',
    webhooks: 'feedback.modules.webhooks',
    mcp: 'nav.aiApps',
    iys: { brand: 'İYS' },
    woocommerce: { brand: 'WooCommerce' },
    clickfix: { brand: 'ClickFix' },
    twenty: { brand: 'Twenty CRM' },
    'easytrade-crm': { brand: 'EasyTrade CRM' },
};

/** A module's name; one this version does not know keeps its key. */
export function moduleName(t: Translate, key: string): string {
    const n = NAMES[key];
    if (!n) return key;
    return typeof n === 'string' ? t(n) : n.brand;
}

export const knownModule = (key: string) => key in NAMES;

export function questionText(
    t: Translate,
    text: string,
    module: string | null,
): string {
    return module === null
        ? text
        : text.split('{module}').join(moduleName(t, module));
}

const PATHS: Record<string, string> = {
    inbox: 'inbox',
    contacts: 'contacts',
    campaigns: 'campaigns',
    templates: 'templates',
    automations: 'automations',
    library: 'library',
    assistant: 'ai-assistant',
    agents: 'ai-agents',
    tickets: 'tickets',
};

/** The module a screen belongs to, or null. */
export function moduleOfPath(path: string): string | null {
    return PATHS[path.split('/')[1] ?? ''] ?? null;
}

/** Screens that only list something: nobody writes, prepares or pays. */
const CALM = new Set([
    '/inbox',
    '/contacts',
    '/notifications',
    // The same list as a tab, for a member without Ora.
    '/alerts',
    '/more',
    '/overview',
    '/campaigns',
    '/templates',
    '/automations',
    '/library',
    '/tickets',
    '/analytics',
    '/settings',
]);

/** Whether the card may stand on this screen. */
export const calm = (path: string) => CALM.has(path);

/** How long after the keyboard went somebody still counts as writing. */
export const WRITING_MS = 30_000;

/** Whether an invitation may show now. */
export function quiet(now: {
    path: string;
    active: boolean;
    keyboard: boolean;
    sheet: boolean;
    sinceTypedMs: number;
}): boolean {
    return (
        now.active &&
        !now.keyboard &&
        !now.sheet &&
        now.sinceTypedMs >= WRITING_MS &&
        calm(now.path)
    );
}

/**
 * Whether Ora has just finished a piece of work: a complete answer
 * for which it ran a tool, with nothing left for the person to decide.
 */
export function finishedWork(
    m: Pick<Schemas['AssistantMessage'], 'status' | 'error_code' | 'parts'>,
): boolean {
    return (
        m.status === 'complete' &&
        !m.error_code &&
        m.parts.some((p) => p.type === 'tool' && p.state === 'done') &&
        !m.parts.some(
            (p) => p.state === 'pending' || p.question?.state === 'open',
        )
    );
}

export type PartDraft = {
    score?: number;
    answers: Record<string, string>;
    publish?: Display;
};
export const emptyPart = (): PartDraft => ({ answers: {} });

/** Whether a question is asked: some only after a low score. */
export function asked(
    q: Pick<Schemas['FeedbackQuestion'], 'below'>,
    score: number | undefined,
): boolean {
    return q.below === null || (score !== undefined && score < q.below);
}

/** The parts that still need a score, by index. */
export function missingScores(form: Form, parts: PartDraft[]): number[] {
    return form.parts.flatMap((p, i) =>
        p.questions.some((q) => q.type === 'score') && !parts[i]?.score
            ? [i]
            : [],
    );
}

/** The text a part would publish: the answer, word for word ('' = none). */
export function publishText(form: Form, draft: PartDraft | undefined): string {
    return form.publish
        ? (draft?.answers[form.publish.answer_key] ?? '').trim()
        : '';
}

/** What is sent: only what was asked, only a publication that was allowed. */
export function toRequest(
    form: Form,
    drafts: PartDraft[],
    invited: boolean,
    attachments: string[],
): Schemas['FeedbackResponseRequest'] {
    return {
        kind: form.kind as Schemas['FeedbackResponseRequest']['kind'],
        version: form.version,
        invited,
        parts: form.parts.map((p, i) => {
            const d = drafts[i] ?? emptyPart();
            const answers: Record<string, string> = {};
            for (const q of p.questions) {
                const text = (d.answers[q.key] ?? '').trim();
                if (q.type === 'text' && text && asked(q, d.score))
                    answers[q.key] = text;
            }
            const text = publishText(form, d);
            return {
                ...(p.module ? { module: p.module } : {}),
                ...(p.unused ? { unused: true } : { score: d.score }),
                answers,
                ...(form.publish && !p.unused && d.publish && text
                    ? {
                          publish: {
                              version: form.publish.version,
                              display: d.publish,
                              text,
                          },
                      }
                    : {}),
            };
        }),
        ...(attachments.length ? { attachment_ids: attachments } : {}),
    };
}
