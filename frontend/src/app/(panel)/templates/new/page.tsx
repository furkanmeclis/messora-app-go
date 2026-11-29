import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas, WhatsAppAccount } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { TemplateBuilder } from './builder';
import { draftFromSaved } from './draft';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('templates.create.title') };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function NewTemplatePage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('templates.manage');
    // Templates belong to a WhatsApp account; listing them needs channels.read.
    if (!can(me, 'channels.read')) redirect('/templates');
    const sp = await searchParams;
    const accounts = (
        await api<WhatsAppAccount[]>('/channels/accounts')
    ).data.map((a) => ({ id: a.id, name: a.name }));
    // ?draft=<id>: start from a saved draft (the sector guide's examples).
    const saved =
        sp.draft && UUID.test(sp.draft)
            ? await api<Schemas['TemplateDraft']>(
                  `/template-drafts/${sp.draft}`,
              )
                  .then((r) => r.data)
                  .catch(() => null)
            : null;
    const t = await getT();
    return (
        <>
            <PageHeading
                title={t('templates.create.title')}
                description={t('templates.builder.description')}
            />
            <TemplateBuilder
                accounts={accounts}
                initial={
                    saved
                        ? draftFromSaved(
                              accounts.length === 1 ? accounts[0]!.id : '',
                              saved,
                          )
                        : undefined
                }
                draftId={saved?.id}
            />
        </>
    );
}
