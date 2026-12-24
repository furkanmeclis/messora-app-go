import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../../panel-header';
import { NotInstalled } from '../../not-installed';
import { DepartmentHeading } from '../department-heading';
import { loadDepartmentPage } from '../load';
import { DepartmentSettings } from './settings-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('departments.tabSettings') };
}

/** Departments › one department › Settings. */
export default async function DepartmentSettingsTab({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const page = await loadDepartmentPage(id);
    if (page === null) {
        const t = await getT();
        return (
            <>
                <PageHeading title={t('departments.title')} />
                <NotInstalled />
            </>
        );
    }
    const { list, department, admin, manage, sla } = page;
    const profiles = await api<Schemas['AIProfile'][]>('/ai/profiles')
        .then((r) => r.data)
        .catch(() => null);
    return (
        <>
            <DepartmentHeading department={department} sla={sla} />
            <DepartmentSettings
                key={department.updated_at}
                department={department}
                departments={list}
                profiles={profiles}
                manage={manage && department.status === 'active'}
                admin={admin}
            />
        </>
    );
}
