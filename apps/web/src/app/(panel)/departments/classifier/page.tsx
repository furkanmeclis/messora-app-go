import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { requestOrigin } from '@/lib/server/tenant-host';
import { ROUTE_SCOPE, ROUTING_EVENT } from '@/lib/classifier-samples';
import { extensionActive } from '@/lib/feature-gates';
import type { ApiKey, Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { loadDepartments } from '../data';
import { DepartmentsNav } from '../departments-nav';
import { NotInstalled } from '../not-installed';
import { ClassifierClient } from './classifier-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('departments.classifier.title') };
}

/** Departments › Your own system: how a company connects its own routing
 * service (examples, address, secret, test, call log). */
export default async function ClassifierPage() {
    const me = await requirePermission('departments.manage');
    const t = await getT();
    const list = await loadDepartments();
    if (list === null) {
        return (
            <>
                <PageHeading title={t('departments.classifier.title')} />
                <NotInstalled />
            </>
        );
    }
    const states = me.tenant?.plan?.extensions;
    const webhookAvailable =
        extensionActive('webhooks', states) &&
        extensionActive('public-api', states);
    const [classifier, calls, routing, endpoint, key] = await Promise.all([
        api<Schemas['DepartmentClassifier']>('/departments/classifier').then(
            (r) => r.data,
        ),
        api<Schemas['DepartmentClassifierCall'][]>(
            '/departments/classifier/calls?limit=20',
        )
            .then((r) => r.data)
            .catch(() => [] as Schemas['DepartmentClassifierCall'][]),
        api<Schemas['DepartmentRouting']>('/departments/routing').then(
            (r) => r.data,
        ),
        // What webhook mode needs besides this page; null: not ours to see.
        webhookAvailable && can(me, 'webhooks.manage')
            ? api<Schemas['WebhookEndpoint'][]>('/webhook-endpoints')
                  .then((r) =>
                      r.data.some(
                          (e) =>
                              e.active && e.event_types.includes(ROUTING_EVENT),
                      ),
                  )
                  .catch(() => null)
            : null,
        webhookAvailable && can(me, 'api_keys.manage')
            ? api<ApiKey[]>('/api-keys')
                  .then((r) =>
                      r.data.some((k) => k.scopes.includes(ROUTE_SCOPE)),
                  )
                  .catch(() => null)
            : null,
    ]);
    const step = routing.methods.findIndex((m) => m.method === 'external');
    return (
        <>
            <PageHeading
                title={t('departments.title')}
                description={t('departments.classifier.description')}
            />
            <DepartmentsNav manage />
            <ClassifierClient
                classifier={classifier}
                calls={calls}
                departments={list}
                webhookAvailable={webhookAvailable}
                webhookReady={{ endpoint, key }}
                routingStep={routing.methods[step]?.enabled ? step + 1 : null}
                apiBase={
                    me.tenant?.api_base_url ??
                    `${requestOrigin(await headers())}/api/v1`
                }
            />
        </>
    );
}
