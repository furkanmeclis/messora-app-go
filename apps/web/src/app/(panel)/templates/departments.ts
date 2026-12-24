import 'server-only';
import { api } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import type { Me, Schemas } from '@/lib/types';

/**
 * The departments a template can be opened to: only in Departments mode and
 * only for managers (departments.manage); otherwise none.
 */
export async function templateDepartments(
    me: Me,
): Promise<Schemas['DepartmentRef'][]> {
    if (!can(me, 'departments.manage')) return [];
    try {
        const settings = await api<Schemas['DepartmentSettings']>(
            '/departments/settings',
        );
        if (!settings.data.mode) return [];
        const list = await api<Schemas['Department'][]>('/departments');
        return list.data.map(({ id, code, name }) => ({ id, code, name }));
    } catch {
        return [];
    }
}
