import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas, Settings } from '@/lib/types';
import { CompanyRegion } from './company-region';
import { EmailSender } from './email/sender';
import { GeneralForm } from './general-form';
import { LogoUploader } from './logo-uploader';
import { Section } from './section';
import { SettingsHeading } from './heading';
import { SecurityForm } from './security-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.general.title') };
}

/**
 * Settings → Company settings: name and logo, language and time, region,
 * sign-in rules, read receipts and, without an own e-mail server, the
 * sender of the workspace's e-mails.
 */
export default async function SettingsPage() {
    const me = await requirePermission('settings.read');
    const [settings, region, email, t] = await Promise.all([
        api<Settings>('/settings').then((r) => r.data),
        api<Schemas['WorkspaceRegion']>('/settings/region').then((r) => r.data),
        api<Schemas['EmailSettings']>('/settings/email').then((r) => r.data),
        getT(),
    ]);
    const readOnly = !can(me, 'settings.update');
    return (
        <>
            <SettingsHeading page="general" />
            <div className="max-w-3xl space-y-6">
                <GeneralForm
                    settings={settings}
                    readOnly={readOnly}
                    part="organization"
                />
                <Section
                    title={t('settings.logo.title')}
                    description={t('settings.logo.hint')}
                >
                    <LogoUploader logo={settings.logo} readOnly={readOnly} />
                </Section>
                <GeneralForm
                    settings={settings}
                    readOnly={readOnly}
                    part="regional"
                />
                <CompanyRegion
                    region={region}
                    canEdit={!readOnly && !me.support}
                />
                <SecurityForm settings={settings} readOnly={readOnly} />
                <GeneralForm
                    settings={settings}
                    readOnly={readOnly}
                    part="receipts"
                />
                {!email.custom_smtp_allowed && (
                    <EmailSender email={email} readOnly={readOnly} />
                )}
            </div>
        </>
    );
}
