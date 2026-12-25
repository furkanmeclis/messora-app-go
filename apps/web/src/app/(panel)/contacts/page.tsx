import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { contactParams, parseContactFilters } from '@/lib/contact-filters';
import type {
    Contact,
    ContactGroup,
    ContactIdentityConflict,
    Segment,
    Tag,
} from '@/lib/types';
import { PageHeading } from '../panel-header';
import { ContactsTable } from './contacts-table';
import { IdentityConflictsCard } from './identity-conflicts';
import { ExportMenu, NewContactDialog } from './contacts-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('contacts.title') };
}

export default async function ContactsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('contacts.read');
    const t = await getT();
    const sp = await searchParams;
    const filters = parseContactFilters(
        new URLSearchParams(
            Object.entries(sp).filter(
                (e): e is [string, string] => typeof e[1] === 'string',
            ),
        ),
    );
    const query = contactParams(filters);
    const canSegments = can(me, 'segments.read');
    const SORTS = ['newest', 'oldest', 'name_asc', 'name_desc', 'last_message'];
    const sort = SORTS.includes(sp.sort ?? '') ? sp.sort! : 'newest';
    const pageSize = [25, 50, 100, 200].includes(Number(sp.limit))
        ? Number(sp.limit)
        : 50;
    const page = Math.max(
        1,
        Math.min(100000, Number.parseInt(sp.page ?? '1', 10) || 1),
    );
    const listQuery = new URLSearchParams(query);
    listQuery.set('page', String(page));
    listQuery.set('limit', String(pageSize));
    listQuery.set('sort', sort);

    const [list, tags, groups, segments, conflicts] = await Promise.all([
        api<Contact[]>(`/contacts?${listQuery}`),
        api<Tag[]>('/tags').then((r) => r.data),
        api<ContactGroup[]>('/groups').then((r) => r.data),
        canSegments
            ? api<Segment[]>('/segments').then((r) => r.data)
            : Promise.resolve([] as Segment[]),
        // The list is the page; without the review items it still works.
        api<ContactIdentityConflict[]>('/contact-identity-conflicts')
            .then((r) => r.data)
            .catch(() => [] as ContactIdentityConflict[]),
    ]);

    // A page after the last one (an old link, contacts deleted since).
    const lastPage = Math.ceil((list.total ?? 0) / pageSize);
    if (list.data.length === 0 && lastPage > 0 && page > lastPage) {
        listQuery.set('page', String(lastPage));
        redirect(`/contacts?${listQuery}`);
    }

    return (
        <>
            <PageHeading
                title={t('contacts.title')}
                description={t('contacts.description')}
                actions={
                    <div className="flex flex-wrap gap-2">
                        {can(me, 'contacts.import') && (
                            <Button variant="outline" asChild shortcut="i">
                                <Link href="/contacts/import">
                                    <Upload /> {t('contacts.import')}
                                </Link>
                            </Button>
                        )}
                        {can(me, 'contacts.export') && (
                            <ExportMenu
                                query={query.toString()}
                                total={list.total ?? list.data.length}
                            />
                        )}
                        {can(me, 'contacts.create') && <NewContactDialog />}
                    </div>
                }
            />
            <div className="space-y-4">
                <IdentityConflictsCard
                    items={conflicts}
                    canUpdate={can(me, 'contacts.update')}
                />
                <ContactsTable
                    contacts={list.data}
                    total={list.total ?? list.data.length}
                    page={page}
                    pageSize={pageSize}
                    sort={sort}
                    filters={filters}
                    filtered={query.size > 0}
                    tags={tags.map((tag) => ({ id: tag.id, name: tag.name }))}
                    groups={groups.map((g) => ({ id: g.id, name: g.name }))}
                    segments={segments.map((s) => ({
                        id: s.id,
                        name: s.name,
                    }))}
                    canUpdate={can(me, 'contacts.update')}
                    canDelete={can(me, 'contacts.delete')}
                />
            </div>
        </>
    );
}
