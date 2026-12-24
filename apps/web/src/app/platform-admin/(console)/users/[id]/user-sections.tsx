'use client';

import Link from 'next/link';
import {
    Building2,
    CheckCircle2,
    CircleAlert,
    Clock,
    Fingerprint,
    LifeBuoy,
    LogIn,
    MonitorSmartphone,
    ScrollText,
    ShieldCheck,
    ShieldOff,
    Smartphone,
} from 'lucide-react';
import { AuditAction } from '@/components/audit-action';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useLocale, useT } from '@/i18n/client';
import { roleLabel } from '@/i18n/roles';
import { PROVIDER_LABELS, type Provider } from '@/lib/auth/providers';
import { countryName } from '@/lib/countries';
import { describeUserAgent } from '@/lib/format';
import { adminStatus, statusVariant } from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { EmptyState, Facts } from '../../admin-table';
import { TenantStatusBadge } from '../../badges';
import { FactsCard } from '../../detail-page';
import { useNum } from '../../google/google-ui';
import { CopyId } from '../../tenants/[id]/company-ui';

type Detail = Schemas['PlatformUserDetail'];

/** What to know at a glance: companies, last use, second factor, sessions. */
export function UserTiles({ detail }: { detail: Detail }) {
    const t = useT();
    const num = useNum();
    const when = useFormatDateTime();
    const u = detail.user;
    const tiles = [
        {
            icon: Building2,
            label: t('platform.user.companies'),
            value: num(detail.memberships.length),
        },
        {
            icon: LogIn,
            label: t('platform.users.columns.lastLogin'),
            value: u.last_login_at
                ? when(u.last_login_at)
                : t('platform.users.never'),
            small: true,
        },
        {
            icon: u.mfa_enabled ? ShieldCheck : ShieldOff,
            label: t('platform.user.twoFactor'),
            value: u.mfa_enabled
                ? t('company.people.on')
                : t('company.people.off'),
            tone: u.mfa_enabled ? 'text-success' : 'text-warning',
        },
        {
            icon: MonitorSmartphone,
            label: t('platform.user.sessions'),
            value: num(detail.sessions.length),
        },
    ];
    return (
        <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {tiles.map((x) => (
                <div
                    key={x.label}
                    className="grid content-start gap-1.5 rounded-2xl border bg-card p-4 shadow-xs"
                >
                    <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <x.icon
                            className={cn('size-4 shrink-0', x.tone)}
                            aria-hidden
                        />
                        {x.label}
                    </dt>
                    <dd
                        className={cn(
                            'font-semibold tabular-nums',
                            x.small ? 'text-base' : 'text-2xl',
                        )}
                        suppressHydrationWarning
                    >
                        {x.value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function Section({
    title,
    hint,
    empty,
    icon,
    count,
    testId,
    children,
}: {
    title: string;
    hint?: string;
    empty: string;
    icon: React.ReactNode;
    count: number;
    testId: string;
    children: React.ReactNode;
}) {
    return (
        <Card data-testid={testId}>
            <CardHeader>
                <CardTitle className="text-base">{title}</CardTitle>
                {hint && <CardDescription>{hint}</CardDescription>}
            </CardHeader>
            <CardContent className="**:data-[testid=empty-state]:py-5">
                {count === 0 ? (
                    <EmptyState icon={icon} title={empty} />
                ) : (
                    <ul className="divide-y text-sm">{children}</ul>
                )}
            </CardContent>
        </Card>
    );
}

const ROW = 'flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3';

function RowIcon({ children }: { children: React.ReactNode }) {
    return (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-4">
            {children}
        </span>
    );
}

function CompanyLink({ tenant }: { tenant: Schemas['TenantRef'] }) {
    return (
        <Link href={`/tenants/${tenant.id}`} className="hover:underline">
            {tenant.name}
        </Link>
    );
}

export function UserCompanies({ detail }: { detail: Detail }) {
    const t = useT();
    const when = useFormatDateTime();
    return (
        <Section
            title={t('platform.user.memberships')}
            empty={t('platform.user.none')}
            icon={<Building2 />}
            count={detail.memberships.length}
            testId="user-companies"
        >
            {detail.memberships.map((m) => (
                <li key={m.tenant.id} className={ROW}>
                    <RowIcon>
                        <Building2 />
                    </RowIcon>
                    <span className="min-w-0 flex-1 basis-40">
                        <span className="block truncate font-medium">
                            <CompanyLink tenant={m.tenant} />
                        </span>
                        <span
                            className="block truncate text-xs text-muted-foreground"
                            suppressHydrationWarning
                        >
                            {t('platform.user.joined', {
                                date: when(m.created_at),
                            })}
                        </span>
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                        <Badge variant="outline">
                            {roleLabel(t, { key: m.role, name: m.role })}
                        </Badge>
                        {m.status !== 'active' && (
                            <Badge variant="secondary">
                                {t('platform.users.disabled')}
                            </Badge>
                        )}
                        {m.tenant_status !== 'active' && (
                            <TenantStatusBadge status={m.tenant_status} />
                        )}
                    </span>
                </li>
            ))}
        </Section>
    );
}

export function UserSessions({ detail }: { detail: Detail }) {
    const t = useT();
    const when = useFormatDateTime();
    const labels = {
        unknown: t('account.sessions.unknownDevice'),
        browser: t('account.sessions.browser'),
        on: (browser: string, os: string) =>
            t('account.sessions.browserOn', { browser, os }),
    };
    return (
        <Section
            title={t('platform.user.sessions')}
            hint={t('platform.user.sessionsHint')}
            empty={t('platform.user.noSessions')}
            icon={<MonitorSmartphone />}
            count={detail.sessions.length}
            testId="user-sessions"
        >
            {detail.sessions.map((s) => (
                <li key={s.id} className={ROW}>
                    <RowIcon>
                        {s.mobile ? <Smartphone /> : <MonitorSmartphone />}
                    </RowIcon>
                    <span className="min-w-0 flex-1 basis-40">
                        <span className="block font-medium">
                            {s.mobile
                                ? t('platform.user.mobileApp')
                                : describeUserAgent(s.user_agent, labels)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                            <CompanyLink tenant={s.tenant} />
                        </span>
                    </span>
                    <span
                        className="text-xs text-muted-foreground"
                        suppressHydrationWarning
                    >
                        {t('account.sessions.lastActive', {
                            ip: s.ip ?? t('account.sessions.unknownAddress'),
                            time: when(s.last_seen_at),
                        })}
                    </span>
                </li>
            ))}
        </Section>
    );
}

/** Phones with the app and support tickets: only when there are any. */
export function UserDevices({ detail }: { detail: Detail }) {
    const t = useT();
    const when = useFormatDateTime();
    if (detail.devices.length === 0) return null;
    return (
        <Section
            title={t('platform.user.devices')}
            empty=""
            icon={<Smartphone />}
            count={detail.devices.length}
            testId="user-devices"
        >
            {detail.devices.map((d) => (
                <li key={d.id} className={ROW}>
                    <RowIcon>
                        <Smartphone />
                    </RowIcon>
                    <span className="min-w-0 flex-1 basis-40">
                        <span className="block truncate font-medium">
                            {d.name || d.platform}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                            <CompanyLink tenant={d.tenant} />
                        </span>
                    </span>
                    <span
                        className="text-xs text-muted-foreground"
                        suppressHydrationWarning
                    >
                        {[
                            [d.platform, d.os_version]
                                .filter(Boolean)
                                .join(' '),
                            d.app_version && `Messora ${d.app_version}`,
                            when(d.last_seen_at),
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </span>
                </li>
            ))}
        </Section>
    );
}

export function UserTickets({ detail }: { detail: Detail }) {
    const t = useT();
    const when = useFormatDateTime();
    if (detail.tickets.length === 0) return null;
    return (
        <Section
            title={t('company.support.tickets')}
            empty=""
            icon={<LifeBuoy />}
            count={detail.tickets.length}
            testId="user-tickets"
        >
            {detail.tickets.map((x) => (
                <li key={x.id} className={ROW}>
                    <span className="min-w-0 flex-1 basis-40">
                        <Link
                            href={`/tickets/${x.id}`}
                            className="block truncate font-medium hover:underline"
                        >
                            {x.subject}
                        </Link>
                        <span
                            className="text-xs text-muted-foreground"
                            suppressHydrationWarning
                        >
                            {x.number} · {when(x.last_activity_at)}
                        </span>
                    </span>
                    <Badge variant={statusVariant(x.status as 'open')}>
                        {adminStatus(t, x.status as 'open')}
                    </Badge>
                </li>
            ))}
        </Section>
    );
}

/** What platform admins did to the account. */
export function UserHistory({
    rows,
}: {
    /** null: could not be read. */
    rows: Schemas['PlatformAuditLog'][] | null;
}) {
    const t = useT();
    const when = useFormatDateTime();
    return (
        <Section
            title={t('platform.user.history')}
            hint={t('platform.user.historyHint')}
            empty={
                rows ? t('platform.user.noHistory') : t('company.unavailable')
            }
            icon={<ScrollText />}
            count={rows?.length ?? 0}
            testId="user-history"
        >
            {rows?.map((e) => (
                <li
                    key={e.id}
                    className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3"
                >
                    <span className="min-w-0">
                        <AuditAction code={e.action} />
                    </span>
                    <span
                        className="text-xs text-muted-foreground"
                        suppressHydrationWarning
                    >
                        {e.actor_email ? `${e.actor_email} · ` : ''}
                        {when(e.occurred_at)}
                    </span>
                </li>
            ))}
        </Section>
    );
}

/** The facts column: who it is and how they sign in. */
export function UserFacts({ detail }: { detail: Detail }) {
    const t = useT();
    const locale = useLocale();
    const when = useFormatDateTime();
    const user = detail.user;
    const { passkeys, providers } = detail.sign_in;
    const state = (ok: boolean, text: string) => (
        <span className="inline-flex items-center gap-1.5">
            {ok ? (
                <CheckCircle2 className="size-4 text-success" aria-hidden />
            ) : (
                <CircleAlert className="size-4 text-warning" aria-hidden />
            )}
            {text}
        </span>
    );
    return (
        <>
            <FactsCard title={t('platform.user.account')}>
                <Facts
                    items={[
                        {
                            label: t('platform.users.columns.email'),
                            value: (
                                <span className="grid gap-1">
                                    <span className="break-all">
                                        {user.email}
                                    </span>
                                    {state(
                                        user.email_verified,
                                        user.email_verified
                                            ? t('platform.tenant.verified')
                                            : t('platform.users.unverified'),
                                    )}
                                </span>
                            ),
                        },
                        {
                            label: t('platform.users.region'),
                            value: user.country
                                ? countryName(user.country, locale)
                                : '—',
                        },
                        {
                            label: t('platform.tenants.columns.created'),
                            value: when(user.created_at),
                        },
                        {
                            label: t('platform.user.number'),
                            value: (
                                <span className="flex items-center font-mono text-xs break-all">
                                    {user.id}
                                    <CopyId id={user.id} />
                                </span>
                            ),
                        },
                    ]}
                />
            </FactsCard>
            <FactsCard
                title={t('platform.user.signIn')}
                data-testid="user-sign-in"
            >
                <Facts
                    items={[
                        {
                            label: t('platform.user.password'),
                            value: state(
                                !user.password_reset_required,
                                user.password_reset_required
                                    ? t('platform.users.resetRequired')
                                    : t('platform.user.passwordSet'),
                            ),
                        },
                        {
                            label: t('platform.user.twoFactor'),
                            value: state(
                                user.mfa_enabled,
                                user.mfa_enabled
                                    ? t('company.people.on')
                                    : t('company.people.off'),
                            ),
                        },
                        {
                            label: 'Passkey',
                            value: (
                                <span className="inline-flex items-center gap-1.5">
                                    <Fingerprint
                                        className="size-4 text-muted-foreground"
                                        aria-hidden
                                    />
                                    {passkeys}
                                </span>
                            ),
                        },
                        {
                            label: t('platform.user.linked'),
                            value: providers.length
                                ? providers
                                      .map(
                                          (p) =>
                                              PROVIDER_LABELS[
                                                  p.provider as Provider
                                              ] ?? p.provider,
                                      )
                                      .join(', ')
                                : '—',
                        },
                        ...(user.locked_until
                            ? [
                                  {
                                      label: t('platform.users.locked'),
                                      value: (
                                          <span className="inline-flex items-center gap-1.5">
                                              <Clock
                                                  className="size-4 text-warning"
                                                  aria-hidden
                                              />
                                              {when(user.locked_until)}
                                          </span>
                                      ),
                                  },
                              ]
                            : []),
                    ]}
                />
            </FactsCard>
        </>
    );
}
