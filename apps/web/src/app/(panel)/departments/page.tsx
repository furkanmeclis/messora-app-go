import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { loadDepartments } from './data';
import { DepartmentsClient } from './departments-client';
import { NotInstalled } from './not-installed';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('departments.title') };
}

/** Departments: the list, the company settings and links to routing. */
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
                actions={
                    manage ? (
                        <div className="flex gap-2">
                            <Button variant="outline" asChild>
                                <Link href="/departments/routing">
                                    {t('departments.routing.title')}
                                </Link>
                            </Button>
                            <Button variant="outline" asChild>
                                <Link href="/departments/classifier">
                                    {t('departments.classifier.title')}
                                </Link>
                            </Button>
                        </div>
                    ) : undefined
                }
            />
            {manage && !settings.setup_completed_at && (
                <Alert className="mb-4">
                    <AlertDescription>
                        {t('departments.setupHint')}{' '}
                        <Link className="underline" href="/departments/setup">
                            {t('departments.openSetup')}
                        </Link>
                    </AlertDescription>
                </Alert>
            )}
            <DepartmentsClient
                departments={list}
                settings={settings}
                manage={manage}
            />
        </>
    );
}
