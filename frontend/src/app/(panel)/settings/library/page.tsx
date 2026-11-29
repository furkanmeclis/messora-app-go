import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { MediaLibrarySummary } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { LibrarySettingsForm } from './library-settings-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.library.title') };
}

/** The media library's workspace settings (docs/LIBRARY.md). */
export default async function LibrarySettingsPage() {
    const me = await requirePermission('library.read');
    const summary = (await api<MediaLibrarySummary>('/library')).data;
    return (
        <>
            <SettingsHeading page="library" />
            <div className="max-w-3xl">
                <LibrarySettingsForm
                    shareByDefault={summary.settings.share_by_default}
                    readOnly={!can(me, 'library.manage')}
                />
            </div>
        </>
    );
}
