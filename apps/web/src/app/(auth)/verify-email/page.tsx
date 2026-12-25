import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getT } from '@/i18n/server';
import { signupEmail } from '@/lib/server/auth-context';
import { VerifyEmail } from '../forms';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('auth.verifyEmail.metaTitle') };
}

export default async function VerifyEmailPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const token = (await searchParams).token;
    if (!token) redirect('/verify-email/sent');
    return <VerifyEmail token={token} email={await signupEmail()} />;
}
