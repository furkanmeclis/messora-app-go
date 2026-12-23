import type { MessageKey } from '@/i18n/translate';
import type { Metadata } from 'next';
import { extensionActive } from '@/lib/feature-gates';
import { scopeExtension } from '@/lib/approvals';
import { headers } from 'next/headers';
import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import { requestOrigin } from '@/lib/server/tenant-host';
import type { ApiKey } from '@/lib/types';
import { hasFeature } from '@/lib/plan';
import { UpgradeHint } from '@/components/plan-hint';
import { FeatureLockedPage } from '@/components/feature-intro';
import { planCatalog } from '@/lib/server/plan-catalog';
import { PageHeading } from '../../panel-header';
import { ApiBaseCard, ApiKeyTable, CreateKeyDialog } from './keys-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('apiKeys.title') };
}

export default async function ApiKeysPage() {
    const me = await requirePermission('api_keys.manage');
    const t = await getT();
    const keys = (await api<ApiKey[]>('/api-keys')).data;
    // The workspace's own API address (there is no shared API host).
    const apiBase =
        me.tenant?.api_base_url ?? `${requestOrigin(await headers())}/api/v1`;
    const scopes = me.permissions.map((key) => {
        const k = `apiKeys.permissions.${key}` as MessageKey;
        const description = t(k);
        // A scope of an extension that is not active is shown greyed.
        const ext = scopeExtension(key);
        const locked =
            ext && !extensionActive(ext, me.tenant?.plan?.extensions)
                ? ext
                : null;
        return {
            key,
            description: description === k ? key : description,
            locked,
        };
    });

    const publicApi = hasFeature(me, 'public_api');
    // Locked and nothing to clean up: the feature intro, full page.
    if (!publicApi && keys.length === 0) {
        return (
            <FeatureLockedPage
                feature="public_api"
                plans={await planCatalog()}
                states={me.tenant?.plan?.extensions}
            />
        );
    }
    return (
        <>
            <PageHeading
                title={t('apiKeys.title')}
                description={t('apiKeys.description')}
                actions={
                    <>
                        <Button variant="outline" asChild>
                            <Link href="/docs/api" target="_blank">
                                <BookOpen />
                                {t('apiDocs.link')}
                            </Link>
                        </Button>
                        {publicApi && <CreateKeyDialog scopes={scopes} />}
                    </>
                }
            />
            {!publicApi && (
                <div className="mb-4">
                    <UpgradeHint
                        testId="public-api-locked"
                        feature="public_api"
                        states={me.tenant?.plan?.extensions}
                    >
                        {t('plans.gate.apiKeys')}
                    </UpgradeHint>
                </div>
            )}
            <ApiBaseCard baseUrl={apiBase} />
            <ApiKeyTable keys={keys} />
        </>
    );
}
