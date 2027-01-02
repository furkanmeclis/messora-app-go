import type { Metadata } from 'next';
import Link from 'next/link';
import { Info, Plus } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { SHOWN, tabsFor, type Tab } from '@/lib/knowledge';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { NotInstalled, notActive } from './load';
import { AnswersTable } from './answers-client';
import { AskPanel } from './ask-client';
import { ProfilesList } from './profiles-client';
import { QuestionsTable } from './questions-client';
import { SourcesTable, Usage } from './sources-client';
import { KnowledgeTabs } from './tabs';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('knowledge.title') };
}

const UUID = /^[0-9a-f-]{36}$/i;

/** The AI knowledge base: its sources, the questions without an answer,
 * the AI profiles that use it and a place to try it. */
export default async function KnowledgePage({
    searchParams,
}: {
    searchParams: Promise<{ tab?: string; show?: string; answer?: string }>;
}) {
    const me = await requirePermission('knowledge.read', 'knowledge.answer');
    const t = await getT();
    const canManage = can(me, 'knowledge.manage');
    const canRead = can(me, 'knowledge.read');
    const params = await searchParams;
    const tabs = tabsFor(canRead, canManage);
    const tab: Tab = tabs.find((x) => x === params.tab) ?? tabs[0]!;
    const show = SHOWN.find((x) => x === params.show) ?? 'open';
    let sources: Schemas['KnowledgeSource'][];
    let usage: Schemas['KnowledgeUsage'] | null;
    let questions: Schemas['UnansweredQuestion'][];
    let shown: Schemas['UnansweredQuestion'][] = [];
    let suggestions: Schemas['QuestionSuggestion'][] = [];
    let answers: Schemas['QuestionAnswer'][] = [];
    let profiles: Schemas['KnowledgeProfile'][];
    let answering: Schemas['UnansweredQuestion'] | null = null;
    const get = <T,>(path: string, on = true, none = [] as T) =>
        on ? api<T>(`/knowledge/${path}`).then((r) => r.data) : none;
    try {
        [
            sources,
            usage,
            questions,
            profiles,
            shown,
            suggestions,
            answers,
            answering,
        ] = await Promise.all([
            get<Schemas['KnowledgeSource'][]>('sources', canRead),
            get<Schemas['KnowledgeUsage'] | null>('usage', canRead, null),
            get<Schemas['UnansweredQuestion'][]>('questions'),
            get<Schemas['KnowledgeProfile'][]>('profiles', canRead),
            get<Schemas['UnansweredQuestion'][]>(
                `questions?status=${show}`,
                tab === 'questions' && show !== 'open',
            ),
            get<Schemas['QuestionSuggestion'][]>(
                'question-suggestions',
                tab === 'questions' && show === 'open' && canManage,
            ),
            get<Schemas['QuestionAnswer'][]>('answers', tab === 'answers'),
            // ?answer= opens a question (a link of Ora's summary); one
            // that is gone by now opens nothing.
            tab === 'questions' && params.answer && UUID.test(params.answer)
                ? api<Schemas['UnansweredQuestionDetail']>(
                      `/knowledge/questions/${params.answer}`,
                  ).then(
                      (r) => r.data.question,
                      () => null,
                  )
                : null,
        ]);
    } catch (err) {
        if (notActive(err)) return <NotInstalled />;
        throw err;
    }
    const unused =
        canManage && sources.length > 0 && !profiles.some((p) => p.enabled);
    return (
        <>
            <PageHeading
                title={t('knowledge.title')}
                description={t('knowledge.description')}
                actions={
                    canManage && (
                        <Button asChild>
                            <Link href="/ai-knowledge/new">
                                <Plus /> {t('knowledge.add')}
                            </Link>
                        </Button>
                    )
                }
            />
            <KnowledgeTabs tab={tab} tabs={tabs} questions={questions.length} />
            {unused && tab !== 'profiles' && (
                <Alert className="mb-4">
                    <Info />
                    <AlertDescription>
                        {t('knowledge.profiles.unused')}{' '}
                        <Link
                            className="underline"
                            href="/ai-knowledge?tab=profiles"
                        >
                            {t('knowledge.profiles.choose')}
                        </Link>
                    </AlertDescription>
                </Alert>
            )}
            {tab === 'sources' && (
                <>
                    {sources.length > 0 && usage && <Usage usage={usage} />}
                    <SourcesTable sources={sources} canManage={canManage} />
                </>
            )}
            {tab === 'questions' && (
                <QuestionsTable
                    key={`${show} ${answering?.id ?? ''}`}
                    show={show}
                    answering={answering}
                    questions={show === 'open' ? questions : shown}
                    suggestions={suggestions}
                    lists={sources.filter((s) => s.kind === 'faq')}
                    canManage={canManage}
                    me={me.user.id}
                />
            )}
            {tab === 'answers' && (
                <AnswersTable answers={answers} canOpen={canRead} />
            )}
            {tab === 'profiles' && (
                <ProfilesList
                    profiles={profiles}
                    sources={sources}
                    canManage={canManage}
                />
            )}
            {tab === 'ask' && <AskPanel profiles={profiles} />}
        </>
    );
}
