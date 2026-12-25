import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import { PageHeading } from '../../panel-header';
import { NotInstalled, notActive } from '../load';
import { SourceForm } from './source-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('knowledge.add') };
}

/** Adds a website, a file or a list of questions. */
export default async function NewKnowledgeSourcePage() {
    await requirePermission('knowledge.manage');
    const t = await getT();
    try {
        await api('/knowledge/usage');
    } catch (err) {
        if (notActive(err)) return <NotInstalled />;
        throw err;
    }
    return (
        <>
            <Link
                href="/ai-knowledge"
                className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="size-4" /> {t('knowledge.title')}
            </Link>
            <PageHeading
                title={t('knowledge.add')}
                description={t('knowledge.form.rights')}
            />
            <SourceForm />
        </>
    );
}
