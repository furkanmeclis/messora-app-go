import type { Metadata } from 'next';
import Link from 'next/link';
import { Info, Plus } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { NotInstalled, notActive } from './load';
import { SourcesTable, Usage } from './sources-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('knowledge.title') };
}

/** The AI knowledge base: its sources and what they use of the plan. */
export default async function KnowledgePage() {
    const me = await requirePermission('knowledge.read');
    const t = await getT();
    let sources: Schemas['KnowledgeSource'][];
    let usage: Schemas['KnowledgeUsage'];
    try {
        [sources, usage] = await Promise.all([
            api<Schemas['KnowledgeSource'][]>('/knowledge/sources').then(
                (r) => r.data,
            ),
            api<Schemas['KnowledgeUsage']>('/knowledge/usage').then(
                (r) => r.data,
            ),
        ]);
    } catch (err) {
        if (notActive(err)) return <NotInstalled />;
        throw err;
    }
    const canManage = can(me, 'knowledge.manage');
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
            <Alert className="mb-4">
                <Info />
                <AlertDescription>{t('knowledge.soon')}</AlertDescription>
            </Alert>
            {sources.length > 0 && <Usage usage={usage} />}
            <SourcesTable sources={sources} canManage={canManage} />
        </>
    );
}
