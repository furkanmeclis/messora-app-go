import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import { hasFeature } from '@/lib/plan';
import type { Schemas, User } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { loadDepartment, loadDepartments } from '../data';
import { SetupWizard } from './wizard-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('departments.setupTitle') };
}

/** Departments › Setup: the wizard that starts Departments mode. */
export default async function DepartmentSetupPage() {
    const me = await requirePermission('departments.manage');
    const t = await getT();
    const list = await loadDepartments();
    if (list === null) {
        return (
            <>
                <PageHeading title={t('departments.setupTitle')} />
                <Alert>
                    <AlertDescription>
                        {t('departments.notInstalled')}{' '}
                        <Link href="/market/departments">
                            {t('departments.openMarket')}
                        </Link>
                    </AlertDescription>
                </Alert>
            </>
        );
    }
    const [full, users, settings, routing, ai] = await Promise.all([
        Promise.all(list.map((d) => loadDepartment(d.id))),
        api<User[]>('/users')
            .then((r) => r.data)
            .catch(() => [] as User[]),
        api<Schemas['DepartmentSettings']>('/departments/settings').then(
            (r) => r.data,
        ),
        api<Schemas['DepartmentRouting']>('/departments/routing').then(
            (r) => r.data,
        ),
        api<Schemas['AISettings']>('/ai/settings')
            .then((r) => r.data)
            .catch(() => null),
    ]);
    const aiAvailable = hasFeature(me, 'ai_agents') && !!ai?.enabled;
    return (
        <>
            <PageHeading
                title={t('departments.setupTitle')}
                description={t('departments.setupHint')}
            />
            <SetupWizard
                departments={full}
                users={users.filter((u) => u.status === 'active')}
                settings={settings}
                routing={routing}
                aiAvailable={aiAvailable}
            />
        </>
    );
}
