import type { Metadata } from 'next';
import { KeyRound, Laptop, ShieldAlert } from 'lucide-react';
import { SecurityScore } from './security-score';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import type { SessionInfo } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { PasswordForm } from './password-form';
import { SessionList } from './session-list';
import { DeviceList } from './device-list';
import { TwoFactorCard } from './two-factor';
import { LinkedAccountsCard, WorkspacePasskeys } from './sign-in-methods';
import { baseDomain, getCapabilities } from '@/lib/server/auth-context';
import { isProvider } from '@/lib/auth/providers';
import type { Schemas } from '@/lib/types';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('account.security.title') };
}

export default async function SecurityPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const [me, t, sp] = await Promise.all([
        requireMe({ allowMfaPending: true }),
        getT(),
        searchParams,
    ]);
    // Sessions are hidden while a mandatory second factor is pending (the API
    // restricts the session to enrolment).
    const [sessions, devices] = me.mfa_required
        ? [[] as SessionInfo[], [] as Schemas['MobileDevice'][]]
        : await Promise.all([
              api<SessionInfo[]>('/me/sessions').then((r) => r.data),
              // The mobile app's devices (docs/MOBILE.md).
              api<Schemas['MobileDevice'][]>('/me/devices').then((r) => r.data),
          ]);
    const browsers = sessions.filter((s) => !s.device);
    // Passkeys and linked GitHub/Google accounts (Phase 18 P7).
    const [caps, passkeys, identities] = me.mfa_required
        ? [null, [], []]
        : await Promise.all([
              getCapabilities(),
              api<Schemas['Passkey'][]>('/me/passkeys').then((r) => r.data),
              api<Schemas['LinkedIdentity'][]>('/me/identities').then(
                  (r) => r.data,
              ),
          ]);
    const providers = (caps?.oauth_providers ?? []).filter(isProvider);
    const linked = sp.linked && isProvider(sp.linked) ? sp.linked : undefined;

    return (
        <>
            <PageHeading
                title={t('account.security.title')}
                description={t('account.security.description')}
            />
            {me.mfa_required && (
                <Alert className="mb-6">
                    <ShieldAlert />
                    <AlertTitle>
                        {t('account.security.mfaRequiredTitle')}
                    </AlertTitle>
                    <AlertDescription>
                        {t('account.security.mfaRequiredBody')}
                    </AlertDescription>
                </Alert>
            )}
            {!me.mfa_required && (
                <SecurityScore
                    mfa={me.user.mfa_enabled}
                    sessions={sessions.length}
                    title={t('account.security.score')}
                    levels={{
                        strong: t('account.security.scoreLevels.strong'),
                        fair: t('account.security.scoreLevels.fair'),
                        weak: t('account.security.scoreLevels.weak'),
                    }}
                    checks={[
                        {
                            ok: me.user.mfa_enabled,
                            label: me.user.mfa_enabled
                                ? t('account.security.checks.twoFactor')
                                : t('account.security.checks.twoFactorOff'),
                            href: '#two-factor',
                        },
                        {
                            ok: sessions.length <= 1,
                            label:
                                sessions.length <= 1
                                    ? t('account.security.checks.sessions')
                                    : t(
                                          'account.security.checks.sessionsMany',
                                          {
                                              count: sessions.length,
                                          },
                                      ),
                            href: '#sessions',
                        },
                    ]}
                />
            )}
            <div className="grid items-start gap-6 xl:grid-cols-2">
                <TwoFactorCard
                    enabled={me.user.mfa_enabled}
                    required={me.mfa_required}
                />
                {!me.mfa_required && (
                    <WorkspacePasskeys
                        passkeys={passkeys}
                        available={caps?.passkeys ?? false}
                        base={baseDomain()}
                    />
                )}
                {!me.mfa_required && (
                    <LinkedAccountsCard
                        providers={providers}
                        identities={identities}
                        linked={linked}
                    />
                )}
                {!me.mfa_required && (
                    <Card id="password" className="scroll-mt-20">
                        <CardHeader className="flex flex-row items-start gap-4">
                            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                                <KeyRound className="size-5" />
                            </span>
                            <div className="space-y-1.5">
                                <CardTitle>
                                    {t('account.password.title')}
                                </CardTitle>
                                <CardDescription>
                                    {t('account.password.description')}
                                </CardDescription>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <PasswordForm />
                        </CardContent>
                    </Card>
                )}
                {!me.mfa_required && (
                    <Card id="sessions" className="scroll-mt-20 xl:col-span-2">
                        <span id="devices" className="block scroll-mt-20" />
                        <CardHeader className="flex flex-row items-start gap-4">
                            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                                <Laptop className="size-5" />
                            </span>
                            <div className="space-y-1.5">
                                <CardTitle>
                                    {t('account.sessions.title')}
                                </CardTitle>
                                <CardDescription>
                                    {t('account.sessions.description')}
                                </CardDescription>
                            </div>
                        </CardHeader>
                        <CardContent className="grid gap-6">
                            {devices.length > 0 && (
                                <section className="grid gap-3">
                                    <h3 className="text-sm font-medium text-muted-foreground">
                                        {t('account.devices.title')}
                                    </h3>
                                    <DeviceList devices={devices} />
                                </section>
                            )}
                            <section className="grid gap-3">
                                {devices.length > 0 && (
                                    <h3 className="text-sm font-medium text-muted-foreground">
                                        {t('account.sessions.browsers')}
                                    </h3>
                                )}
                                <SessionList sessions={browsers} />
                            </section>
                        </CardContent>
                    </Card>
                )}
            </div>
        </>
    );
}
