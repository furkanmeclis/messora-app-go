import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus, Store } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { AUTOMATION_RECIPES, marketShelfHref } from '@/lib/market';
import type { Automation } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { AutomationTable } from './automations-client';
import { loadNames } from './data';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('automations.list.title') };
}

export default async function AutomationsPage() {
    const me = await requirePermission('automations.read');
    const t = await getT();
    const [list, names] = await Promise.all([
        api<Automation[]>('/automations'),
        loadNames(me),
    ]);
    const canManage = can(me, 'automations.manage');
    // The Market's ready-made automations, for who may open the Market.
    const readyMade =
        canManage && can(me, 'extensions.manage')
            ? marketShelfHref(AUTOMATION_RECIPES)
            : undefined;

    return (
        <>
            <PageHeading
                title={t('automations.list.title')}
                description={t('automations.list.description')}
                actions={
                    canManage && (
                        <div className="flex flex-wrap gap-2">
                            {readyMade && list.data.length > 0 && (
                                <Button asChild variant="outline">
                                    <Link href={readyMade}>
                                        <Store />{' '}
                                        {t('automations.list.readyMade')}
                                    </Link>
                                </Button>
                            )}
                            <Button asChild>
                                <Link href="/automations/new">
                                    <Plus /> {t('automations.new.title')}
                                </Link>
                            </Button>
                        </div>
                    )
                }
            />
            <AutomationTable
                automations={list.data}
                phones={names.phones}
                campaigns={names.campaigns}
                extensions={names.extensions}
                canManage={canManage}
                readyMade={readyMade}
            />
        </>
    );
}
