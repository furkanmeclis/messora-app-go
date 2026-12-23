import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { NotInstalled } from '../not-installed';
import { DepartmentFacts } from './department-facts';
import { DepartmentHeading } from './department-heading';
import { loadDepartmentPage } from './load';
import { Members } from './members';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('departments.title') };
}

/** One department: its members, who is available and how it works. */
export default async function DepartmentPage({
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
    const { me, department, manage, sla } = page;
    const [candidates, presence] = await Promise.all([
        // Leads set their members without users.manage, so the list comes
        // from the department and not from /users.
        manage
            ? api<Schemas['DepartmentMemberCandidate'][]>(
                  `/departments/${id}/member-candidates`,
              ).then((r) => r.data)
            : Promise.resolve([]),
        api<Schemas['DepartmentPresence'][]>(`/departments/${id}/presence`)
            .then((r) => r.data)
            .catch(() => [] as Schemas['DepartmentPresence'][]),
    ]);
    return (
        <>
            <DepartmentHeading department={department} sla={sla} />
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <Members
                    department={department}
                    candidates={candidates}
                    presence={presence}
                    manage={manage && department.status === 'active'}
                    canInvite={can(me, 'users.manage')}
                    live={
                        can(me, 'conversations.read_all') ||
                        !!department.my_role
                    }
                />
                <DepartmentFacts department={department} presence={presence} />
            </div>
        </>
    );
}
