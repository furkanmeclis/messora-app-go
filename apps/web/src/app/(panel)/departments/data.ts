import 'server-only';

import { api, ApiError } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';

export type Department = Schemas['Department'];

/** The workspace's departments, or null while the extension is not
 * active (403 EXTENSION_NOT_ACTIVE). */
export async function loadDepartments(
    includeArchived = false,
): Promise<Department[] | null> {
    try {
        return (
            await api<Department[]>(
                `/departments${includeArchived ? '?include_archived=true' : ''}`,
            )
        ).data;
    } catch (err) {
        if (err instanceof ApiError && err.code === 'EXTENSION_NOT_ACTIVE') {
            return null;
        }
        throw err;
    }
}

/** One department with its members. */
export async function loadDepartment(id: string): Promise<Department> {
    return (await api<Department>(`/departments/${id}`)).data;
}
