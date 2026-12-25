import type { Metadata } from 'next';
import { getLocale, getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { getAppearance } from '@/lib/server/appearance';
import { can, requireMe } from '@/lib/server/auth';
import { AUTOMATION_RECIPES } from '@/lib/market';
import { hasFeature } from '@/lib/plan';
import type {
    MetaConnection,
    Schemas,
    Settings,
    SmtpSettings,
    TechProvider,
    WhatsAppAccount,
} from '@/lib/types';
import { Wizard } from './wizard';

export async function generateMetadata(): Promise<Metadata> {
    const [t, { organization_name: organization }] = await Promise.all([
        getT(),
        getAppearance(),
    ]);
    return { title: t('wizard.title', { organization }) };
}

export default async function WelcomePage() {
    const me = await requireMe();
    const customSmtp = hasFeature(me, 'custom_smtp');
    const [settings, smtp, accounts, connection, packs] = await Promise.all([
        api<Settings>('/settings').then((r) => r.data),
        customSmtp
            ? api<SmtpSettings>('/settings/smtp').then((r) => r.data)
            : Promise.resolve(null),
        api<WhatsAppAccount[]>('/channels/accounts')
            .then((r) => r.data)
            .catch(() => [] as WhatsAppAccount[]),
        api<MetaConnection>('/channels/meta-connection')
            .then((r) => r.data)
            .catch(() => null),
        can(me, 'extensions.manage')
            ? api<Schemas['Extension'][]>(
                  `/extensions?lang=${await getLocale()}`,
              )
                  .then((r) =>
                      r.data.filter((e) =>
                          e.categories.includes(AUTOMATION_RECIPES),
                      ),
                  )
                  .catch(() => [] as Schemas['Extension'][])
            : Promise.resolve([] as Schemas['Extension'][]),
    ]);
    // "Connect with Meta" only while the platform offers it.
    const techProvider = connection?.tech_provider_enabled
        ? await api<TechProvider>('/channels/tech-provider', {
              locale: await getLocale(),
          })
              .then((r) => r.data)
              .catch(() => null)
        : null;
    return (
        <Wizard
            settings={settings}
            smtp={smtp}
            accounts={accounts}
            ownerEmail={me.user.email}
            customSmtp={customSmtp}
            techProvider={techProvider}
            ownApp={connection?.own_app_enabled ?? false}
            packs={packs}
        />
    );
}
