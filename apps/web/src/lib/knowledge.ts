import type { MessageKey, Translate } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';

type Source = Schemas['KnowledgeSource'];

/** The knowledge base page's parts. */
export const TABS = [
    'sources',
    'questions',
    'answers',
    'profiles',
    'ask',
] as const;
export type Tab = (typeof TABS)[number];

/**
 * The parts a member may open: who only answers questions
 * (knowledge.answer) gets the questions and their own answers.
 */
export const tabsFor = (canRead: boolean, canManage: boolean): Tab[] =>
    TABS.filter((x) =>
        x === 'ask'
            ? canManage
            : canRead || ['questions', 'answers'].includes(x),
    );

/** Which unanswered questions the list shows. */
export const SHOWN = ['open', 'waiting', 'closed'] as const;
export type Shown = (typeof SHOWN)[number];

/** Whether a source is waiting or being read. */
export const isRunning = (s: Pick<Source, 'status'>) =>
    s.status === 'waiting' || s.status === 'reading';

/** A problem's words; a code this version does not know reads generally. */
export function problemText(t: Translate, code: string): string {
    const key = `knowledge.problems.${code}` as MessageKey;
    const text = t(key);
    return text === key ? t('knowledge.problems.other') : text;
}

/** Whether the panel has words for a code of the API's error details. */
export const isProblem = (t: Translate, code: string | undefined) =>
    !!code &&
    t(`knowledge.problems.${code}` as MessageKey) !==
        `knowledge.problems.${code}`;

/** What a source holds, or how far its read is. */
export function contentText(t: Translate, s: Source): string {
    if (isRunning(s) && s.documents > 0 && s.kind === 'website')
        return t('knowledge.counts.progress', {
            done: s.documents - s.documents_pending,
            total: s.documents,
        });
    if (s.kind === 'file') return s.file_name ?? '';
    return t(`knowledge.counts.${s.kind}`, { count: s.documents });
}

/** The text for a short excerpt: without the marks of its headings. */
export const plainText = (text: string) => text.replace(/^#+ /gm, '');
