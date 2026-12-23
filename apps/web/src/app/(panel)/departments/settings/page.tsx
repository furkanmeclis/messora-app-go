import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { loadDepartments } from '../data';
import { DepartmentsNav } from '../departments-nav';
import { NotInstalled } from '../not-installed';
import { CompanySettings } from './settings-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('departments.settingsTitle') };
}

/** Departments › Company settings: the default department and what stays
 * visible after a transfer. */
export default async function DepartmentSettingsPage() {
    await requirePermission('departments.manage');
    const t = await getT();
    const list = await loadDepartments();
    if (list === null) {
        return (
            <>
                <PageHeading title={t('departments.settingsTitle')} />
                <NotInstalled />
            </>
        );
    }
    const settings = (
        await api<Schemas['DepartmentSettings']>('/departments/settings')
    ).data;
    return (
        <>
            <PageHeading
                title={t('departments.title')}
                description={t('departments.settingsHint')}
            />
            <DepartmentsNav manage />
            <CompanySettings settings={settings} departments={list} />
        </>
    );
}
