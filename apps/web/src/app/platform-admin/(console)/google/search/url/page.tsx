import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getT } from '@/i18n/server';
import { SearchDetail } from '../detail';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('google.search.detail.page') };
}

/** One page's history in search, from the stored Search Console days. */
export default async function GoogleSearchPagePage({
    searchParams,
}: {
    searchParams: Promise<{ u?: string; from?: string; to?: string }>;
}) {
    const sp = await searchParams;
    const u = (sp.u ?? '').trim();
    if (!/^https?:\/\//.test(u) || u.length > 2000) notFound();
    return <SearchDetail kind="page" keyValue={u} sp={sp} />;
}
