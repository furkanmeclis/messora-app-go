import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { notFound } from 'next/navigation';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas, User } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { loadDepartment, loadDepartments } from '../data';
import { NotInstalled } from '../not-installed';
import { DepartmentClient } from './department-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('departments.title') };
}

/** One department: details, business hours, members, archive. */
export default async function DepartmentPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const me = await requirePermission('departments.read');
    const t = await getT();
    const list = await loadDepartments();
    if (list === null) {
        return (
            <>
                <PageHeading title={t('departments.title')} />
                <NotInstalled />
            </>
        );
    }
    let department: Schemas['Department'];
    try {
        department = await loadDepartment(id);
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) notFound();
        throw err;
    }
    const manage =
        can(me, 'departments.manage') || department.my_role === 'lead';
    const [users, profiles] = await Promise.all([
        can(me, 'users.manage')
            ? api<User[]>('/users').then((r) => r.data)
            : Promise.resolve<User[]>([]),
        api<Schemas['AIProfile'][]>('/ai/profiles')
            .then((r) => r.data)
            .catch(() => null),
    ]);
    return (
        <>
            <PageHeading
                title={department.name}
                description={`@${department.code}`}
                actions={
                    <Button variant="outline" asChild>
                        <Link href={`/departments/${department.id}/sla`}>
                            {t('sla.title')}
                        </Link>
                    </Button>
                }
            />
            <DepartmentClient
                department={department}
                departments={list}
                users={users.filter((u) => u.status === 'active')}
                profiles={profiles}
                manage={manage}
                admin={can(me, 'departments.manage')}
            />
        </>
    );
}
