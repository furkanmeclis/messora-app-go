import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { hasFeature } from '@/lib/plan';
import type { PhoneNumber, Schemas, Tag } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { loadDepartments } from '../data';
import { DepartmentsNav } from '../departments-nav';
import { NotInstalled } from '../not-installed';
import { RoutingClient } from './routing-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('departments.routing.title') };
}

/** Departments › Routing: the method chain and the number and tag rules. */
export default async function RoutingPage() {
    const me = await requirePermission('departments.read');
    const t = await getT();
    const list = await loadDepartments();
    if (list === null) {
        return (
            <>
                <PageHeading title={t('departments.routing.title')} />
                <NotInstalled />
            </>
        );
    }
    const [routing, numbers, tags, ai] = await Promise.all([
        api<Schemas['DepartmentRouting']>('/departments/routing').then(
            (r) => r.data,
        ),
        api<PhoneNumber[]>('/channels/phone-numbers')
            .then((r) => r.data)
            .catch(() => [] as PhoneNumber[]),
        api<Tag[]>('/tags')
            .then((r) => r.data)
            .catch(() => [] as Tag[]),
        api<Schemas['AISettings']>('/ai/settings')
            .then((r) => r.data)
            .catch(() => null),
    ]);
    return (
        <>
            <PageHeading
                title={t('departments.title')}
                description={t('departments.routing.description')}
            />
            <DepartmentsNav manage={can(me, 'departments.manage')} />
            <RoutingClient
                routing={routing}
                departments={list}
                numbers={numbers}
                tags={tags}
                aiAvailable={hasFeature(me, 'ai_agents') && !!ai?.enabled}
                manage={can(me, 'departments.manage')}
            />
        </>
    );
}
