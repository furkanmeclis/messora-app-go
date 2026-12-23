import type { Metadata } from 'next';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import type { Schemas, User } from '@/lib/types';
import { PageHeading } from '../../../panel-header';
import { NotInstalled } from '../../not-installed';
import { DepartmentHeading } from '../department-heading';
import { loadDepartmentPage } from '../load';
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
    const t = await getT();
    const page = await loadDepartmentPage(id);
    if (page === null) {
        return (
            <>
                <PageHeading title={t('sla.title')} />
                <NotInstalled />
            </>
        );
    }
    const { me, department, manage, sla, tickets } = page;
    let policies: Schemas['SLAPolicy'][];
    try {
        policies = (
            await api<Schemas['SLAPolicy'][]>(`/departments/${id}/sla-policies`)
        ).data;
    } catch (err) {
        if (err instanceof ApiError && err.code === 'EXTENSION_NOT_ACTIVE') {
            return (
                <>
                    <DepartmentHeading department={department} sla={sla} />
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
            <DepartmentHeading department={department} sla />
            <SLAClient
                departmentId={id}
                policies={policies}
                report={report}
                names={names}
                tickets={tickets}
                manage={manage}
            />
        </>
    );
}
