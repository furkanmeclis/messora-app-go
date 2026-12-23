import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { loadDepartments } from './data';
import { DepartmentsClient } from './departments-client';
import { DepartmentsNav } from './departments-nav';
import { NewDepartment } from './new-department';
import { NotInstalled } from './not-installed';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('departments.title') };
}

/** Departments: the list; routing, the classifier and the settings are tabs. */
export default async function DepartmentsPage() {
    const me = await requirePermission('departments.read');
    const t = await getT();
    const list = await loadDepartments(true);
    if (list === null) {
        return (
            <>
                <PageHeading title={t('departments.title')} />
                <NotInstalled />
            </>
        );
    }
    const manage = can(me, 'departments.manage');
    const settings = (
        await api<Schemas['DepartmentSettings']>('/departments/settings')
    ).data;
    return (
        <>
            <PageHeading
                title={t('departments.title')}
                description={t('departments.description')}
                actions={manage ? <NewDepartment /> : undefined}
            />
            <DepartmentsNav manage={manage} />
            {manage && !settings.setup_completed_at && (
                <Alert className="mb-6">
                    <AlertTitle>{t('departments.setupTitle')}</AlertTitle>
                    <AlertDescription className="space-y-3">
                        <p>{t('departments.setupHint')}</p>
                        <Button size="sm" asChild>
                            <Link href="/departments/setup">
                                {t('departments.openSetup')}
                            </Link>
                        </Button>
                    </AlertDescription>
                </Alert>
            )}
            <DepartmentsClient departments={list} />
        </>
    );
}
