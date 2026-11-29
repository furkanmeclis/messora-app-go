import type { Metadata } from 'next';
import { Users } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { apiQuery, pageParams } from '../table-params';
import { UserList } from './user-list';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.users.title') };
}

const SORTS = [
    'newest',
    'oldest',
    'email_asc',
    'email_desc',
    'last_login',
] as const;

export default async function UsersPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const { page, limit, sort } = pageParams(sp, SORTS);
    const q = apiQuery(sp, ['q', 'status', 'mfa', 'platform_admin'], {
        page,
        limit,
        sort: sort ?? 'newest',
    });
    const [t, list] = await Promise.all([
        getT(),
        papi<Schemas['PlatformUser'][]>(`/platform/users?${q}`),
    ]);
    return (
        <>
            <Heading
                icon={<Users />}
                title={t('platform.users.title')}
                description={t('platform.users.description')}
            />
            <UserList
                rows={list.data}
                total={list.total ?? list.data.length}
                page={page}
                pageSize={limit}
                sort={sort}
            />
        </>
    );
}
