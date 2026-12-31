/**
 * The feedback engine in the panel (docs/SUPPORT.md "Feedback engine"):
 * which module a page belongs to, when an invitation would disturb, and the
 * draft of a form. Pure; the unit tests run it under node --test.
 */
import type { Schemas } from './types';

export type Form = Schemas['FeedbackForm'];
export type FormPart = Schemas['FeedbackFormPart'];
export type Frequency = Schemas['FeedbackFrequency'];
export type Display = Schemas['FeedbackDisplay'];

export const FREQUENCIES: Frequency[] = ['daily', 'weekly', 'monthly', 'never'];

/** A module (internal/modules/feedback/modules.go) and where it lives. */
const PATHS: [string, string][] = [
    ['/inbox', 'inbox'],
    ['/contacts', 'contacts'],
    ['/campaigns', 'campaigns'],
    ['/templates', 'templates'],
    ['/automations', 'automations'],
    ['/library', 'library'],
    ['/assistant', 'ai-assistant'],
    ['/ai-profiles', 'ai-agents'],
    ['/ai-knowledge', 'ai-knowledge'],
    ['/departments', 'departments'],
    ['/tickets', 'tickets'],
];

const under = (path: string, base: string) =>
    path === base || path.startsWith(`${base}/`);

/** The module a page belongs to, or null (the home, settings, support). */
export function moduleOfPath(path: string): string | null {
    return PATHS.find(([base]) => under(path, base))?.[1] ?? null;
}

/** Pages where somebody prepares, writes or pays: no invitation there. */
const BUSY = [
    /^\/campaigns\/(new|[^/]+\/edit)$/,
    /^\/templates\/((offers\/)?new|[^/]+\/edit)$/,
    /^\/automations\/(new|[^/]+)$/,
    /^\/ai-profiles\/[^/]+$/,
    /^\/ai-knowledge\/new$/,
    /^\/contacts\/(import|segments\/new)$/,
    /^\/settings\/(billing|plan)(\/|$)/,
    /^\/market\//,
    /^\/support\/new$/,
    /^\/assistant$/,
];

export function busyPath(path: string): boolean {
    return BUSY.some((r) => r.test(path));
}

/** How long after the last key somebody still counts as writing. */
export const WRITING_MS = 30_000;

/** Whether an invitation may show now. */
export function quiet(now: {
    path: string;
    visible: boolean;
    /** Another window is open: a dialog, a menu, another offer. */
    window: boolean;
    /** A field has the focus, or holds a text that was not sent. */
    writing: boolean;
    sinceKeyMs: number;
}): boolean {
    return (
        now.visible &&
        !now.window &&
        !now.writing &&
        now.sinceKeyMs >= WRITING_MS &&
        !busyPath(now.path)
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

const needsScore = (p: FormPart) => p.questions.some((q) => q.type === 'score');

/** The parts that still need a score, by index. */
export function missingScores(form: Form, parts: PartDraft[]): number[] {
    return form.parts.flatMap((p, i) =>
        needsScore(p) && !parts[i]?.score ? [i] : [],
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
                ...(p.module && { module: p.module }),
                ...(p.unused ? { unused: true } : { score: d.score }),
                answers,
                ...(form.publish &&
                    !p.unused &&
                    d.publish &&
                    text && {
                        publish: {
                            version: form.publish.version,
                            display: d.publish,
                            text,
                        },
                    }),
            };
        }),
        ...(attachments.length > 0 && { attachment_ids: attachments }),
    };
}
