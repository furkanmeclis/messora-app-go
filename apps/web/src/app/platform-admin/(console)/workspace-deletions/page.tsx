import type { Metadata } from 'next';
import { CalendarX2 } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { WorkspaceDeletionList } from './workspace-deletion-list';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('privacy.ended.title') };
}

/** Ended workspaces: warned, and deleted once an admin approves each one. */
export default async function WorkspaceDeletionsPage() {
    const [t, list] = await Promise.all([
        getT(),
        papi<Schemas['PlatformWorkspaceDeletion'][]>(
            '/platform/workspace-deletions',
        ).then((r) => r.data),
    ]);
    return (
        <AdminListPage
            icon={<CalendarX2 />}
            title={t('privacy.ended.title')}
            description={t('privacy.ended.description')}
        >
            <WorkspaceDeletionList rows={list} />
        </AdminListPage>
    );
}
