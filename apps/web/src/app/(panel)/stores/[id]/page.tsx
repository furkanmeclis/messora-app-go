import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { StoreView } from './store-view';

type Params = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function load(id: string) {
    if (!UUID.test(id)) notFound();
    try {
        return (await api<Schemas['Store']>(`/stores/${id}`)).data;
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) notFound();
        throw err;
    }
}

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('stores.title') };
}

/** One connected store: how its import goes and what is stored. */
export default async function StorePage({ params }: Params) {
    const me = await requirePermission('commerce.read');
    const store = await load((await params).id);
    return (
        <StoreView
            initial={store}
            canManage={can(me, 'extensions.manage')}
            canSeeAI={can(me, 'ai.read')}
        />
    );
}
