import type { Metadata } from 'next';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas, Template, WhatsAppAccount } from '@/lib/types';
import { TemplateDrafts } from './drafts-list';
import { MyRequests } from './my-requests';
import { TEMPLATE_STATUSES } from '@/lib/templates';
import { getT } from '@/i18n/server';
import { PageHeading } from '../panel-header';
import { templateDepartments, templateTags } from './page-data';
import { ManageTemplateTags } from './template-tags';
import {
    NewTemplateButton,
    SyncTemplatesButton,
    TemplateFilters,
    TemplateList,
} from './templates-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('templates.title') };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function TemplatesPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('templates.read');
    const sp = await searchParams;
    const account = sp.account && UUID.test(sp.account) ? sp.account : '';
    const status = TEMPLATE_STATUSES.find((s) => s === sp.status) ?? '';
    const query = new URLSearchParams();
    if (account) query.set('account_id', account);
    if (status) query.set('status', status);

    const [templates, accounts, drafts] = await Promise.all([
        api<Template[]>(`/templates?${query}`).then((r) => r.data),
        can(me, 'channels.read')
            ? api<WhatsAppAccount[]>('/channels/accounts')
                  .then((r) => r.data.map((a) => ({ id: a.id, name: a.name })))
                  .catch(() => null)
            : Promise.resolve(null),
        api<Schemas['TemplateDraft'][]>('/template-drafts')
            .then((r) => r.data)
            .catch(() => [] as Schemas['TemplateDraft'][]),
    ]);
    const [myRequests, departments, tags] = await Promise.all([
        api<Schemas['ApprovalRequest'][]>('/approvals?mine=true')
            .then((r) => r.data.slice(0, 10))
            .catch(() => [] as Schemas['ApprovalRequest'][]),
        // Departments mode: managers open templates to departments.
        templateDepartments(me),
        templateTags(),
    ]);
    // Without channels.read the accounts are known from the templates.
    const accountOptions =
        accounts ??
        Array.from(
            new Map(
                templates.map((t) => [
                    t.account_id,
                    { id: t.account_id, name: t.account_name ?? t.account_id },
                ]),
            ).values(),
        );
    const manage = can(me, 'templates.manage');
    // Without templates.manage the company may have to approve it.
    const create = manage || can(me, 'templates.create');
    const filtered = !!(account || status);
    const t = await getT();

    return (
        <>
            <PageHeading
                title={t('templates.title')}
                description={t('templates.description')}
                actions={
                    <div className="flex flex-wrap gap-2">
                        {can(me, 'channels.manage') && accounts && (
                            <SyncTemplatesButton
                                accounts={accounts}
                                canSaveMedia={can(me, 'library.upload')}
                            />
                        )}
                        {manage && templates.length > 0 && (
                            <ManageTemplateTags tags={tags} />
                        )}
                        {create && accounts && accounts.length > 0 && (
                            <NewTemplateButton />
                        )}
                    </div>
                }
            />
            <div className="space-y-4">
                <MyRequests requests={myRequests} />
                <TemplateDrafts
                    drafts={drafts}
                    manage={create}
                    hasAccounts={!!accounts && accounts.length > 0}
                />
                {/* Drafts only: no filters and no "no templates" below them. */}
                {(templates.length > 0 || filtered || drafts.length === 0) && (
                    <>
                        {(templates.length > 0 || filtered) && (
                            <TemplateFilters
                                accounts={accountOptions}
                                account={account}
                                status={status}
                            />
                        )}
                        <TemplateList
                            templates={templates}
                            rights={{
                                manage,
                                create,
                                canCopy:
                                    create && !!accounts && accounts.length > 0,
                                canCampaign: can(me, 'campaigns.create'),
                            }}
                            tags={tags}
                            filtered={filtered}
                            hasAccounts={accountOptions.length > 0 || !!account}
                            departments={departments}
                        />
                    </>
                )}
            </div>
        </>
    );
}
