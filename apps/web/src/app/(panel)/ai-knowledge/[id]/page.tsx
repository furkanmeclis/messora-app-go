import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { NotInstalled, notActive } from '../load';
import { SourceClient } from './source-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('knowledge.title') };
}

/** One source: its state and the text that was read from it. */
export default async function KnowledgeSourcePage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ problems?: string }>;
}) {
    const { id } = await params;
    const problems = (await searchParams).problems === '1';
    const me = await requirePermission('knowledge.read');
    const t = await getT();
    let source: Schemas['KnowledgeSource'];
    let docs: { data: Schemas['KnowledgeDocument'][]; nextCursor?: string };
    try {
        [source, docs] = await Promise.all([
            api<Schemas['KnowledgeSource']>(`/knowledge/sources/${id}`).then(
                (r) => r.data,
            ),
            api<Schemas['KnowledgeDocument'][]>(
                `/knowledge/sources/${id}/documents?limit=100${problems ? '&problems=true' : ''}`,
            ),
        ]);
    } catch (err) {
        if (notActive(err)) return <NotInstalled />;
        if (
            err instanceof ApiError &&
            (err.status === 404 || err.status === 422)
        )
            notFound();
        throw err;
    }
    return (
        <>
            <Link
                href="/ai-knowledge"
                className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="size-4" /> {t('knowledge.title')}
            </Link>
            <SourceClient
                key={`${id}-${problems}`}
                source={source}
                documents={docs.data}
                cursor={docs.nextCursor}
                problems={problems}
                canManage={can(me, 'knowledge.manage')}
            />
        </>
    );
}
