import type { Metadata } from 'next';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import {
    AIKeysClient,
    AISettingsCard,
    AssistantModelCard,
} from './ai-keys-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('plans.admin.aiKeys.title') };
}

/** Messora's own AI provider keys and the AI credit conversion. */
export default async function PlatformAIKeysPage() {
    const [t, providers, settings] = await Promise.all([
        getT(),
        papi<Schemas['PlatformAIProvider'][]>('/platform/ai-providers').then(
            (r) => r.data,
        ),
        papi<Schemas['PlatformAISettings']>('/platform/ai-settings').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<KeyRound />}
                title={t('plans.admin.aiKeys.title')}
                description={t('plans.admin.aiKeys.description')}
            />
            <div className="grid max-w-5xl gap-6">
                <Alert data-testid="ai-platform-key">
                    <ShieldCheck />
                    <AlertTitle>
                        {t('plans.admin.aiKeys.alwaysTitle')}
                    </AlertTitle>
                    <AlertDescription>
                        {t('plans.admin.aiKeys.alwaysHint')}
                    </AlertDescription>
                </Alert>
                <AIKeysClient
                    providers={providers}
                    fakeAvailable={settings.fake_provider_available}
                />
                <AISettingsCard settings={settings} providers={providers} />
                <AssistantModelCard settings={settings} providers={providers} />
            </div>
        </>
    );
}
