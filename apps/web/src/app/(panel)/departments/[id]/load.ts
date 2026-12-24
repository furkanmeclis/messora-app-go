import 'server-only';

import { notFound } from 'next/navigation';
import { extensionActive } from '@/lib/feature-gates';
import { ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { loadDepartment, loadDepartments, type Department } from '../data';

/** What every page of one department needs: the department, the company's
 * others and what the member may do. null while the extension is not
 * active; an unknown department is a 404. */
export async function loadDepartmentPage(id: string) {
    const me = await requirePermission('departments.read');
    const list = await loadDepartments();
    if (list === null) return null;
    let department: Department;
    try {
        department = await loadDepartment(id);
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) notFound();
        throw err;
    }
    const admin = can(me, 'departments.manage');
    const extensions = me.tenant?.plan?.extensions;
    return {
        me,
        list,
        department,
        admin,
        /** Owners and admins, and the department's own leads. */
        manage: admin || department.my_role === 'lead',
        sla: extensionActive('departments-sla', extensions),
        tickets: extensionActive('departments-tickets', extensions),
    };
}
