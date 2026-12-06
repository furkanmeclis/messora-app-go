import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getT } from '@/i18n/server';
import { SearchDetail } from '../detail';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('google.search.detail.query') };
}

/** One search query's history, from the stored Search Console days. */
export default async function GoogleSearchQueryPage({
    searchParams,
}: {
    searchParams: Promise<{ q?: string; from?: string; to?: string }>;
}) {
    const sp = await searchParams;
    const q = (sp.q ?? '').trim();
    if (!q || q.length > 800) notFound();
    return <SearchDetail kind="query" keyValue={q} sp={sp} />;
}
