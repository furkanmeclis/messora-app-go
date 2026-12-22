import type { Metadata } from 'next';
import { FileCode2 } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../../list-page';
import { SourceMapList, SourceMapToken } from './source-maps-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('mobileApp.sourceMaps.title') };
}

/** The uploaded source maps and the upload token CI uses. */
export default async function MobileSourceMapsPage() {
    const [t, , list] = await Promise.all([
        getT(),
        requirePlatformMe(),
        papi<Schemas['MobileSourceMapList']>(
            '/platform/mobile-app/source-maps',
        ).then((r) => r.data),
    ]);
    return (
        <AdminListPage
            icon={<FileCode2 />}
            title={t('mobileApp.sourceMaps.title')}
            description={t('mobileApp.sourceMaps.description')}
            intro={<SourceMapToken token={list.token} />}
        >
            <SourceMapList maps={list.maps} />
        </AdminListPage>
    );
}
