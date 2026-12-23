import type { Metadata } from 'next';
import { ShieldCheck, ShieldOff, UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getLocale, getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import { baseDomain } from '@/lib/server/auth-context';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { AdminPasskeys } from './admin-passkeys';
import { AppearanceCard } from './appearance-card';
import { SessionEnd } from './session-end';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('signin.admin.accountTitle') };
}

/** The platform admin's own page: details, appearance and passkeys. */
export default async function PlatformAccountPage() {
    const [t, locale, me, passkeys, caps] = await Promise.all([
        getT(),
        getLocale(),
        requirePlatformMe(),
        papi<Schemas['Passkey'][]>('/platform/me/passkeys').then((r) => r.data),
        papi<Schemas['PlatformAuthCapabilities']>(
            '/platform/auth/capabilities',
        ).then((r) => r.data),
    ]);
    const mfa = me.admin.mfa_enabled;
    const facts: [string, React.ReactNode][] = [
        [t('signin.admin.accountName'), me.admin.name || '—'],
        [t('signin.admin.accountEmail'), me.admin.email],
        [
            t('signin.admin.accountMfa'),
            <Badge key="mfa" variant={mfa ? 'outline' : 'destructive'}>
                {mfa ? <ShieldCheck /> : <ShieldOff />}
                {mfa ? t('common.on') : t('common.off')}
            </Badge>,
        ],
        [
            t('signin.admin.accountSessionEnds'),
            <SessionEnd key="ends" at={me.session.expires_at} />,
        ],
    ];
    return (
        <>
            <Heading
                icon={<UserRound />}
                title={t('signin.admin.accountTitle')}
                description={t('signin.admin.accountDescription')}
            />
            <div className="grid items-start gap-6 xl:grid-cols-2">
                <Card data-testid="account-profile">
                    <CardHeader>
                        <CardTitle>
                            {t('signin.admin.accountProfile')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <dl className="grid gap-4 sm:grid-cols-2">
                            {facts.map(([label, value]) => (
                                <div key={label} className="min-w-0">
                                    <dt className="text-xs text-muted-foreground">
                                        {label}
                                    </dt>
                                    <dd className="mt-0.5 break-words">
                                        {value}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </CardContent>
                </Card>
                <AppearanceCard locale={locale} />
                <div className="xl:col-span-2">
                    <AdminPasskeys
                        passkeys={passkeys}
                        available={caps.passkeys ?? false}
                        base={baseDomain()}
                    />
                </div>
            </div>
        </>
    );
}
