import type { Metadata } from 'next';
import {
    Fingerprint,
    Laptop,
    ShieldAlert,
    ShieldCheck,
    type LucideIcon,
} from 'lucide-react';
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
import { cn } from '@/lib/utils';
import { PageHeading } from '../../panel-header';
import { PasswordCard } from './password-form';
import { SessionList } from './session-list';
import { DeviceList } from './device-list';
import { RecognizedList } from './recognized-list';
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
    const [sessions, devices, recognized] = me.mfa_required
        ? [
              [] as SessionInfo[],
              [] as Schemas['MobileDevice'][],
              [] as Schemas['RecognizedDevice'][],
          ]
        : await Promise.all([
              api<SessionInfo[]>('/me/sessions').then((r) => r.data),
              // The mobile app's devices (docs/MOBILE.md).
              api<Schemas['MobileDevice'][]>('/me/devices').then((r) => r.data),
              // Where the password alone signs in (docs/SIGN_IN.md).
              api<Schemas['RecognizedDevice'][]>('/me/recognized-devices').then(
                  (r) => r.data,
              ),
          ]);
    const browsers = sessions.filter((s) => !s.device);
    // Passkeys and linked GitHub/Google accounts.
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
            <div className="grid max-w-4xl gap-6">
                {!me.mfa_required && (
                    <Overview
                        items={[
                            {
                                href: '#two-factor',
                                icon: ShieldCheck,
                                label: t('account.twoFactor.title'),
                                value: me.user.mfa_enabled
                                    ? t('account.twoFactor.on')
                                    : t('account.twoFactor.off'),
                                warn: !me.user.mfa_enabled,
                            },
                            {
                                href: '#passkeys',
                                icon: Fingerprint,
                                label: t('signin.passkeys.title'),
                                value: String(passkeys.length),
                            },
                            {
                                href: '#sessions',
                                icon: Laptop,
                                label: t('account.security.signedIn'),
                                value: String(browsers.length + devices.length),
                            },
                        ]}
                    />
                )}
                <TwoFactorCard
                    enabled={me.user.mfa_enabled}
                    required={me.mfa_required}
                />
                {!me.mfa_required && (
                    <>
                        <WorkspacePasskeys
                            passkeys={passkeys}
                            available={caps?.passkeys ?? false}
                            base={baseDomain()}
                        />
                        <PasswordCard />
                        <LinkedAccountsCard
                            providers={providers}
                            identities={identities}
                            linked={linked}
                        />
                    </>
                )}
                {!me.mfa_required && (
                    <Card id="sessions">
                        <span id="devices" className="block" />
                        <CardHeader className="flex flex-row items-start gap-4">
                            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                                <Laptop className="size-5" />
                            </span>
                            <div className="space-y-1.5">
                                <CardTitle role="heading" aria-level={2}>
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
                            {recognized.length > 0 && !me.user.mfa_enabled && (
                                <section id="recognized" className="grid gap-3">
                                    <div className="space-y-1">
                                        <h3 className="text-sm font-medium text-muted-foreground">
                                            {t('account.recognized.title')}
                                        </h3>
                                        <p className="text-sm text-muted-foreground">
                                            {t(
                                                'account.recognized.description',
                                            )}
                                        </p>
                                    </div>
                                    <RecognizedList devices={recognized} />
                                </section>
                            )}
                        </CardContent>
                    </Card>
                )}
            </div>
        </>
    );
}

/** The state of the account's protection at a glance, as links to it. */
function Overview({
    items,
}: {
    items: {
        href: string;
        icon: LucideIcon;
        label: string;
        value: string;
        warn?: boolean;
    }[];
}) {
    return (
        <ul className="grid divide-y rounded-2xl border bg-card shadow-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {items.map(({ href, icon: Icon, label, value, warn }) => (
                <li key={href}>
                    <a
                        href={href}
                        className="flex items-center gap-3 rounded-2xl p-4 transition-colors hover:bg-accent/50"
                    >
                        <Icon
                            className={cn(
                                'size-5 shrink-0 text-muted-foreground',
                                warn && 'text-warning',
                            )}
                        />
                        <span className="min-w-0">
                            <span className="block text-xs text-muted-foreground">
                                {label}
                            </span>
                            <span
                                className={cn(
                                    'block text-sm font-semibold',
                                    warn && 'text-warning',
                                )}
                            >
                                {value}
                            </span>
                        </span>
                    </a>
                </li>
            ))}
        </ul>
    );
}
