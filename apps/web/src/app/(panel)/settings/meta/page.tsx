import type { Metadata } from 'next';
import { getLocale, getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type {
    MetaConnection,
    TechProvider,
    WhatsAppAccount,
} from '@/lib/types';
import { MetaConnectionView } from './meta-connection-client';
import { SettingsHeading } from '../heading';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('channels.meta.title') };
}

/**
 * Settings → WhatsApp / Meta: the company's own Meta app
 * and, when the platform turned it on, "Connect with Meta" through
 * Messora's app.
 */
export default async function MetaConnectionPage() {
    await requirePermission('channels.manage');
    const [connection, accounts] = await Promise.all([
        api<MetaConnection>('/channels/meta-connection').then((r) => r.data),
        api<WhatsAppAccount[]>('/channels/accounts').then((r) => r.data),
    ]);
    const techProvider = connection.tech_provider_enabled
        ? await api<TechProvider>('/channels/tech-provider', {
              locale: await getLocale(),
          })
              .then((r) => r.data)
              .catch(() => null)
        : null;
    return (
        <>
            <SettingsHeading page="meta" />
            <MetaConnectionView
                connection={connection}
                accounts={accounts}
                techProvider={techProvider}
            />
        </>
    );
}
