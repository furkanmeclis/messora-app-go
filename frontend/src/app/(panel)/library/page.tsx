import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { MediaAsset, MediaLibrarySummary } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { LibraryClient } from './library-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('library.title') };
}

export default async function LibraryPage() {
    const me = await requirePermission('library.read');
    const [summary, first] = await Promise.all([
        api<MediaLibrarySummary>('/library').then((r) => r.data),
        api<MediaAsset[]>('/library/assets?limit=200'),
    ]);
    const t = await getT();
    return (
        <>
            <PageHeading
                title={t('library.title')}
                description={t('library.description')}
            />
            <LibraryClient
                summary={summary}
                assets={first.data}
                next={first.nextCursor}
                me={me.user.id}
                canUpload={can(me, 'library.upload')}
                canManage={can(me, 'library.manage')}
            />
        </>
    );
}
