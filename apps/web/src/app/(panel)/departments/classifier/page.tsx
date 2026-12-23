import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import { extensionActive } from '@/lib/feature-gates';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { loadDepartments } from '../data';
import { DepartmentsNav } from '../departments-nav';
import { NotInstalled } from '../not-installed';
import { ClassifierClient } from './classifier-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('departments.classifier.title') };
}

/** Departments › External classifier: the company's own routing service. */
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
    const [classifier, calls] = await Promise.all([
        api<Schemas['DepartmentClassifier']>('/departments/classifier').then(
            (r) => r.data,
        ),
        api<Schemas['DepartmentClassifierCall'][]>(
            '/departments/classifier/calls?limit=20',
        )
            .then((r) => r.data)
            .catch(() => [] as Schemas['DepartmentClassifierCall'][]),
    ]);
    const states = me.tenant?.plan?.extensions;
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
                webhookAvailable={
                    extensionActive('webhooks', states) &&
                    extensionActive('public-api', states)
                }
            />
        </>
    );
}
