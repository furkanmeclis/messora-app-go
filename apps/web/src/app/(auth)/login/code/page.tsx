import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { MailCheck } from 'lucide-react';
import { getT } from '@/i18n/server';
import { secondsUntil } from '@/lib/auth/otp';
import { safeNext } from '@/lib/server/actions';
import { getPendingEmailCode } from '@/lib/server/session';
import { AuthCard, AuthLink } from '../../_components/shell';
import { EmailCodeForm } from '../../forms';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('auth.emailCode.title') };
}

/** The code sent by e-mail: a password sign-in on a new device. */
export default async function EmailCodePage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const pending = await getPendingEmailCode();
    if (!pending) redirect('/login');
    const [sp, t] = await Promise.all([searchParams, getT()]);
    return (
        <AuthCard
            icon={MailCheck}
            title={t('auth.emailCode.title')}
            footer={
                <AuthLink href="/login">{t('auth.emailCode.back')}</AuthLink>
            }
        >
            <EmailCodeForm
                next={safeNext(sp.next)}
                email={pending.email}
                sent={pending.sent}
                cooldown={secondsUntil(pending.resendAt, now())}
            />
        </AuthCard>
    );
}

const now = () => Date.now();
