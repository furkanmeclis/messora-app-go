import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { requirePermission } from '@/lib/server/auth';
import { PageHeading } from '../../panel-header';
import { loadTrash } from './data';
import { TrashTable } from './trash-table';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('contacts.trash.title') };
}

/** Contacts → Trash: deleted contacts, for 30 days. */
export default async function ContactTrashPage() {
    await requirePermission('contacts.delete');
    const t = await getT();
    const first = await loadTrash(1);
    return (
        <>
            <PageHeading
                title={t('contacts.trash.title')}
                description={t('contacts.trash.description')}
            />
            <TrashTable initial={first.items} next={first.next} />
        </>
    );
}
