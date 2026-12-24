import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { getT } from '@/i18n/server';
import { getPlatformMfaToken } from '@/lib/server/session';
import { safeNext, withNext } from '@/lib/safe-next';
import { AuthCard } from '@/app/(auth)/_components/shell';
import { isActionRender } from '../../action-render';
import { PlatformVerifyForm } from '../../forms';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.login.verifyTitle') };
}

export default async function PlatformVerifyPage({
    searchParams,
}: {
    searchParams: Promise<{ next?: string | string[] }>;
}) {
    const raw = (await searchParams).next;
    const next = safeNext(Array.isArray(raw) ? raw[0] : raw);
    if (!(await getPlatformMfaToken()) && !(await isActionRender()))
        redirect(withNext('/login', next));
    const t = await getT();
    return (
        <AuthCard
            icon={ShieldCheck}
            title={t('platform.login.verifyTitle')}
            description={t('platform.login.verifyDescription')}
        >
            <PlatformVerifyForm next={next} />
        </AuthCard>
    );
}
