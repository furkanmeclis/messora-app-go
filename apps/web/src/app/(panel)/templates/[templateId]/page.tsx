import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { can, requirePermission } from '@/lib/server/auth';
import { PageHeading } from '../../panel-header';
import { templateById, templateDepartments, templateTags } from '../page-data';
import { TemplatePageDetail } from '../template-detail';

type Props = { params: Promise<{ templateId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const t = await getT();
    const tpl = await templateById((await params).templateId).catch(() => null);
    return { title: tpl?.name ?? t('templates.title') };
}

/** One template with everything about it; notifications lead here. */
export default async function TemplatePage({ params }: Props) {
    const me = await requirePermission('templates.read');
    const template = await templateById((await params).templateId);
    if (!template) notFound();
    const [tags, departments] = await Promise.all([
        templateTags(),
        templateDepartments(me),
    ]);
    const t = await getT();
    const manage = can(me, 'templates.manage');
    // Without templates.manage the company may have to approve it.
    const create = manage || can(me, 'templates.create');
    return (
        <>
            <PageHeading
                title={template.name}
                actions={
                    <Button asChild variant="outline">
                        <Link href="/templates">
                            <ArrowLeft /> {t('templates.detail.back')}
                        </Link>
                    </Button>
                }
            />
            <TemplatePageDetail
                template={template}
                rights={{
                    manage,
                    create,
                    // The builder lists the WhatsApp accounts.
                    canCopy: create && can(me, 'channels.read'),
                    canCampaign: can(me, 'campaigns.create'),
                }}
                tags={tags}
                departments={departments}
            />
        </>
    );
}
