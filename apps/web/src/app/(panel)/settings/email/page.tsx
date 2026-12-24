import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas, SmtpSettings } from '@/lib/types';
import { EmailSender } from './sender';
import { SmtpForm } from './smtp-form';
import { SettingsHeading } from '../heading';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settings.tabs.email') };
}

/**
 * How the workspace's e-mails go out: Messora's sender and the company's
 * own SMTP server. Only for workspaces that may connect one.
 */
export default async function EmailSettingsPage() {
    const me = await requirePermission('settings.read');
    const email = (await api<Schemas['EmailSettings']>('/settings/email')).data;
    // Without the module the sender's settings are on the company page.
    if (!email.custom_smtp_allowed) redirect('/settings#email');
    const smtp = (await api<SmtpSettings>('/settings/smtp')).data;
    const readOnly = !can(me, 'settings.update');
    return (
        <>
            <SettingsHeading page="email" />
            <div className="grid max-w-5xl gap-6">
                <EmailSender email={email} readOnly={readOnly} />
                <SmtpForm
                    smtp={smtp}
                    readOnly={readOnly}
                    defaultTestTo={me.user.email}
                    customHint
                />
            </div>
        </>
    );
}
