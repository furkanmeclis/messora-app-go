import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { extensionActive } from '@/lib/feature-gates';
import type { Schemas, User } from '@/lib/types';
import { PageHeading } from '../../../panel-header';
import { loadDepartment } from '../../data';
import { SLAClient } from './sla-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('sla.title') };
}

/** Departments › one department › SLA: targets and breaches. */
export default async function DepartmentSLAPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const me = await requirePermission('departments.read');
    const t = await getT();
    let department: Schemas['Department'];
    try {
        department = await loadDepartment(id);
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) notFound();
        throw err;
    }
    let policies: Schemas['SLAPolicy'][];
    try {
        policies = (
            await api<Schemas['SLAPolicy'][]>(`/departments/${id}/sla-policies`)
        ).data;
    } catch (err) {
        if (err instanceof ApiError && err.code === 'EXTENSION_NOT_ACTIVE') {
            return (
                <>
                    <PageHeading
                        title={`${department.name} · ${t('sla.title')}`}
                    />
                    <Alert>
                        <AlertDescription>
                            {t('departments.notInstalled')}
                        </AlertDescription>
                    </Alert>
                </>
            );
        }
        throw err;
    }
    const to = new Date();
    const from = new Date(to.getTime() - 30 * 86_400_000);
    const [report, users] = await Promise.all([
        api<Schemas['SLAReportRow'][]>(
            `/sla/report?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
        )
            .then((r) => r.data.filter((x) => x.department_id === id))
            .catch(() => [] as Schemas['SLAReportRow'][]),
        can(me, 'users.manage')
            ? api<User[]>('/users')
                  .then((r) => r.data)
                  .catch(() => [] as User[])
            : Promise.resolve([] as User[]),
    ]);
    const names: Record<string, string> = {};
    for (const u of users) names[u.id] = u.name;
    for (const m of department.members ?? []) names[m.user.id] = m.user.name;
    return (
        <>
            <PageHeading title={`${department.name} · ${t('sla.title')}`} />
            <SLAClient
                departmentId={id}
                policies={policies}
                report={report}
                names={names}
                tickets={extensionActive(
                    'departments-tickets',
                    me.tenant?.plan?.extensions,
                )}
                manage={
                    can(me, 'departments.manage') ||
                    department.my_role === 'lead'
                }
            />
        </>
    );
}
