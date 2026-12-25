import type { Metadata } from 'next';
import Link from 'next/link';
import { Info, Plus } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { TABS, type Tab } from '@/lib/knowledge';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { NotInstalled, notActive } from './load';
import { AskPanel } from './ask-client';
import { ProfilesList } from './profiles-client';
import { QuestionsTable } from './questions-client';
import { SourcesTable, Usage } from './sources-client';
import { KnowledgeTabs } from './tabs';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('knowledge.title') };
}

/** The AI knowledge base: its sources, the questions without an answer,
 * the AI profiles that use it and a place to try it. */
export default async function KnowledgePage({
    searchParams,
}: {
    searchParams: Promise<{ tab?: string }>;
}) {
    const me = await requirePermission('knowledge.read');
    const t = await getT();
    const canManage = can(me, 'knowledge.manage');
    const wanted = (await searchParams).tab as Tab;
    const tab: Tab =
        TABS.includes(wanted) && (wanted !== 'ask' || canManage)
            ? wanted
            : 'sources';
    let sources: Schemas['KnowledgeSource'][];
    let usage: Schemas['KnowledgeUsage'];
    let questions: Schemas['UnansweredQuestion'][];
    let profiles: Schemas['KnowledgeProfile'][];
    try {
        [sources, usage, questions, profiles] = await Promise.all([
            api<Schemas['KnowledgeSource'][]>('/knowledge/sources').then(
                (r) => r.data,
            ),
            api<Schemas['KnowledgeUsage']>('/knowledge/usage').then(
                (r) => r.data,
            ),
            api<Schemas['UnansweredQuestion'][]>('/knowledge/questions').then(
                (r) => r.data,
            ),
            api<Schemas['KnowledgeProfile'][]>('/knowledge/profiles').then(
                (r) => r.data,
            ),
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
            <KnowledgeTabs
                tab={tab}
                questions={questions.length}
                canManage={canManage}
            />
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
                    {sources.length > 0 && <Usage usage={usage} />}
                    <SourcesTable sources={sources} canManage={canManage} />
                </>
            )}
            {tab === 'questions' && (
                <QuestionsTable
                    questions={questions}
                    lists={sources.filter((s) => s.kind === 'faq')}
                    canManage={canManage}
                />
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
