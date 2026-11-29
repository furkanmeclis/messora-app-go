import { getT } from '@/i18n/server';
import { requireMe } from '@/lib/server/auth';
import { PageHeading } from '../panel-header';
import { SettingsTabs } from './settings-tabs';

export default async function SettingsLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const [me, t] = await Promise.all([requireMe(), getT()]);
    const has = (p: string) => me.permissions.includes(p);
    const tabs = [
        has('settings.read') && {
            href: '/settings',
            label: t('settings.tabs.general'),
            icon: 'general',
        },
        has('settings.read') && {
            href: '/settings/plan',
            label: t('plans.tab'),
            icon: 'plan',
        },
        has('settings.read') && {
            href: '/settings/billing',
            label: t('billing.tab'),
            icon: 'billing',
        },
        has('settings.read') && {
            href: '/settings/email',
            label: t('settings.tabs.email'),
            icon: 'email',
        },
        has('settings.read') && {
            href: '/settings/notifications',
            label: t('notifications.workspace.tab'),
            icon: 'notifications',
        },
        has('settings.read') && {
            href: '/settings/consent',
            label: t('consent.settings.tab'),
            icon: 'consent',
        },
        has('settings.read') && {
            href: '/settings/campaign-protection',
            label: t('analytics.settings.title'),
            icon: 'protection',
        },
        has('settings.read') && {
            href: '/settings/security',
            label: t('settings.tabs.security'),
            icon: 'security',
        },
        has('settings.read') && {
            href: '/settings/meta-rates',
            label: t('settings.tabs.metaRates'),
            icon: 'metaRates',
        },
        has('channels.manage') && {
            href: '/settings/meta',
            label: t('channels.meta.tab'),
            icon: 'meta',
        },
        has('ai.read') && {
            href: '/settings/ai',
            label: t('ai.tab'),
            icon: 'ai',
        },
        has('webhooks.manage') && {
            href: '/settings/webhooks',
            label: t('settings.tabs.webhooks'),
            icon: 'webhooks',
        },
    ].filter(Boolean) as { href: string; label: string; icon: string }[];
    return (
        <>
            <PageHeading
                title={t('settings.title')}
                description={t('settings.description')}
            />
            <SettingsTabs tabs={tabs} />
            <div className="mt-6">{children}</div>
        </>
    );
}
