import 'server-only';
import { cache } from 'react';
import { ApiError, api } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import type { Me, Schemas, Template } from '@/lib/types';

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

/** The workspace's own tags for templates, by name. */
export async function templateTags(): Promise<Schemas['TemplateTag'][]> {
    return api<Schemas['TemplateTag'][]>('/template-tags')
        .then((r) => r.data)
        .catch(() => []);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** One template, or null when there is none (or the member may not see it). */
export const templateById = cache(
    async (id: string): Promise<Template | null> => {
        if (!UUID.test(id)) return null;
        try {
            return (await api<Template>(`/templates/${id}`)).data;
        } catch (e) {
            if (e instanceof ApiError && e.status === 404) return null;
            throw e;
        }
    },
);
