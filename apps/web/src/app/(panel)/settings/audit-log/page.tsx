import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { AuditLog, Schemas, User } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { AuditTable } from './audit-client';
import { SupportAccess } from './support-access';

const UUID = /^[0-9a-f-]{36}$/i;

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('audit.title') };
}

export default async function AuditPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('audit.read');
    const { action, actor } = await searchParams;
    const q = new URLSearchParams({ limit: '50' });
    if (action) q.set('action', action);
    const person = actor && UUID.test(actor) ? actor : undefined;
    if (person) q.set('actor_id', person);
    const [first, t, grants, members] = await Promise.all([
        api<AuditLog[]>(`/audit-logs?${q}`),
        getT(),
        api<Schemas['SupportGrant'][]>('/support-access')
            .then((r) => r.data)
            .catch(() => [] as Schemas['SupportGrant'][]),
        // Names for the people an entry is about, and the person filter.
        can(me, 'users.manage')
            ? api<User[]>('/users')
                  .then((r) => r.data.map(({ id, name }) => ({ id, name })))
                  .catch(() => [])
            : [],
    ]);
    return (
        <>
            <PageHeading
                title={t('audit.title')}
                description={t('audit.description')}
            />
            {!action && !person && <SupportAccess grants={grants} />}
            <AuditTable
                key={`${action ?? ''}|${person ?? ''}`}
                initial={first.data}
                initialCursor={first.nextCursor}
                action={action}
                actor={person}
                members={members}
            />
        </>
    );
}
