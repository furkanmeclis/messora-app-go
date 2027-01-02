import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { canRebuild } from '@/lib/template-detail';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../../panel-header';
import { TemplateBuilder } from '../../new/builder';
import { draftForEdit } from '../../new/draft';
import { templateById } from '../../page-data';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('templates.edit.title') };
}

export default async function EditTemplatePage({
    params,
}: {
    params: Promise<{ templateId: string }>;
}) {
    const me = await requirePermission('templates.manage', 'templates.create');
    const template = await templateById((await params).templateId);
    if (!template) notFound();
    const usage = (
        await api<Schemas['TemplateUsage']>(`/templates/${template.id}/usage`)
    ).data;
    const t = await getT();
    const users = [
        ...usage.automations.map((x) => x.name),
        ...usage.offers.map((x) => x.name),
    ];
    const usedBy = users.slice(0, 5);
    if (users.length > 5)
        usedBy.push(t('templates.detail.more', { count: users.length - 5 }));
    return (
        <>
            <PageHeading
                title={t('templates.edit.title')}
                description={t('templates.edit.description')}
            />
            {canRebuild(template.components) ? (
                <TemplateBuilder
                    accounts={[
                        {
                            id: template.account_id,
                            name: template.account_name ?? template.account_id,
                        },
                    ]}
                    edit={{
                        id: template.id,
                        draft: draftForEdit(
                            template,
                            t('templates.edit.currentFile'),
                        ),
                        state: usage.edit,
                        usedBy: usedBy.join(', '),
                        canCopy: can(me, 'channels.read'),
                    }}
                />
            ) : (
                <Alert data-testid="template-edit-unsupported">
                    <AlertCircle />
                    <AlertDescription className="space-y-2">
                        <p>{t('templates.edit.unsupported')}</p>
                        <Link
                            href={`/templates/${template.id}`}
                            className="underline underline-offset-4"
                        >
                            {template.name}
                        </Link>
                    </AlertDescription>
                </Alert>
            )}
        </>
    );
}
