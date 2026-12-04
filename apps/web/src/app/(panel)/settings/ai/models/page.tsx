import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { hasFeature } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { SystemAINotice } from '../system-ai';
import { ModelsClient } from './models-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ai.sub.models') };
}

export default async function AIModelsPage() {
    const me = await requirePermission('ai.read');
    const [models, prices, settings, providers, t] = await Promise.all([
        api<Schemas['AIModel'][]>('/ai/models'),
        api<Schemas['AIPrice'][]>('/ai/prices'),
        api<Schemas['AISettings']>('/ai/settings'),
        api<Schemas['AIProvider'][]>('/ai/providers'),
        getT(),
    ]);
    const byo = hasFeature(me, 'byo_ai_keys');
    // Models and prices are those of the company's own connections.
    if (!byo || providers.data.length === 0) {
        return (
            <section className="max-w-4xl space-y-3">
                <div>
                    <h2 className="font-semibold tracking-tight">
                        {t('ai.models.title')}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                        {t('ai.models.ownOnly')}
                    </p>
                </div>
                <SystemAINotice
                    available={settings.data.system_ai_available}
                    byo={byo}
                    canManage={can(me, 'ai.manage')}
                />
            </section>
        );
    }
    return (
        <ModelsClient
            models={models.data}
            prices={prices.data}
            fakeAvailable={settings.data.fake_provider_available}
            // The price table belongs to the platform (read-only here).
            canManage={false}
        />
    );
}
