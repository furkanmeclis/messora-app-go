import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas, Template, WhatsAppAccount } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { templateDepartments } from '../page-data';
import { TemplateBuilder } from './builder';
import { copyName, draftFromSaved, type TemplateDefaults } from './draft';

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
    const me = await requirePermission('templates.manage', 'templates.create');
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
    // ?copy=<id>: start from an existing template under a new name. Meta
    // keeps a rejected one as it is. With &edited=1 the browser puts what was
    // typed in its edit, which Meta did not accept, in place of its content.
    const source =
        !saved && sp.copy && UUID.test(sp.copy)
            ? await api<Template>(`/templates/${sp.copy}`)
                  .then((r) => r.data)
                  .catch(() => null)
            : null;
    // The workspace's defaults prefill a new template (Settings → Template
    // defaults); without them the builder's own defaults apply.
    const defaults = await api<TemplateDefaults>('/settings/template-defaults')
        .then((r) => r.data)
        .catch(() => undefined);
    // Names in use: a copy gets a free one, and a taken one is refused.
    const existing = await api<Template[]>('/templates')
        .then((r) =>
            r.data.map(({ account_id, name, language }) => ({
                account_id,
                name,
                language,
            })),
        )
        .catch(() => []);
    const departments = await templateDepartments(me);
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
                              defaults,
                          )
                        : source
                          ? draftFromSaved(
                                source.account_id,
                                {
                                    ...source,
                                    name: copyName(
                                        source.name,
                                        existing
                                            .filter(
                                                (x) =>
                                                    x.account_id ===
                                                    source.account_id,
                                            )
                                            .map((x) => x.name),
                                    ),
                                    category: source.category.toUpperCase(),
                                    components: source.components as Record<
                                        string,
                                        unknown
                                    >[],
                                },
                                // Its own parts only, without a default footer.
                                undefined,
                            )
                          : undefined
                }
                defaults={defaults}
                draftId={saved?.id}
                copiedFrom={source ?? undefined}
                edited={sp.edited === '1'}
                departments={departments}
                existing={existing}
            />
        </>
    );
}
