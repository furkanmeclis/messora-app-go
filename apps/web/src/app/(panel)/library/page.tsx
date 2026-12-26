import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { MediaAsset, MediaFolder, MediaLibrarySummary } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { libraryPlace, placeQuery } from '@/lib/media-library';
import { LibraryClient } from './library-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('library.title') };
}

export default async function LibraryPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('library.read');
    // ?asset=<id> opens a file (search results), ?upload=1 the upload
    // area (the command palette's "Upload a file"), ?folder=<path> a folder
    // and ?view= another list of the files.
    const sp = await searchParams;
    const asset =
        sp.asset && /^[0-9a-f-]{36}$/i.test(sp.asset) ? sp.asset : undefined;
    const place = libraryPlace(sp.view, sp.folder);
    const query = new URLSearchParams({
        limit: '200',
        ...placeQuery(place, me.user.id),
    });
    const [summary, folders, first] = await Promise.all([
        api<MediaLibrarySummary>('/library').then((r) => r.data),
        api<MediaFolder[]>('/library/folders').then((r) => r.data),
        api<MediaAsset[]>(`/library/assets?${query}`),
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
                folders={folders}
                place={place}
                assets={first.data}
                next={first.nextCursor}
                me={me.user.id}
                canUpload={can(me, 'library.upload')}
                canManage={can(me, 'library.manage')}
                canImport={
                    can(me, 'library.upload') && can(me, 'channels.manage')
                }
                openAsset={asset}
                focusUpload={sp.upload === '1'}
            />
        </>
    );
}
