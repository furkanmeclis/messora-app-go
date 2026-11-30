'use client';

import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useT } from '@/i18n/client';
import { isApex, relativeHost, zoneOf } from '@/lib/dns-records';
import type { Schemas } from '@/lib/types';
import { CopyField } from '../../copy-field';

type Domain = Schemas['PlatformDomain'];
type Rec = { type: string; name: string; value: string };

/**
 * The DNS records a custom domain needs, as a registrar's panel asks for
 * them: routing (CNAME to custom.<base>) and the ownership TXT, each with
 * the short host to type, the value, and copy buttons.
 */
export function DomainDns({
    domain,
    when,
}: {
    domain: Domain;
    when: (iso: string) => string;
}) {
    const t = useT();
    const zone = zoneOf(domain.hostname);
    const routing = domain.routing as Rec | null | undefined;
    const verification = domain.verification as Rec | null | undefined;
    return (
        <div className="grid gap-5 text-sm" data-testid="domain-dns">
            <p className="text-muted-foreground">
                {t('platform.tenant.dns.intro')}
            </p>
            {routing ? (
                <Step
                    title={t('platform.tenant.dns.routing')}
                    hint={t('platform.tenant.dns.routingHint')}
                    rec={routing}
                    testId="dns-routing"
                >
                    {isApex(domain.hostname) && (
                        <Note>{t('platform.tenant.dns.apex')}</Note>
                    )}
                </Step>
            ) : null}
            {verification && !domain.verified_at ? (
                <Step
                    title={t('platform.tenant.dns.verification')}
                    hint={t('platform.tenant.dns.verificationHint')}
                    rec={verification}
                    testId="dns-verification"
                >
                    {domain.last_check_error && (
                        <p className="text-xs text-destructive">
                            {t('platform.tenant.dns.lastCheck', {
                                time: domain.last_checked_at
                                    ? when(domain.last_checked_at)
                                    : '',
                                error: domain.last_check_error,
                            })}
                        </p>
                    )}
                </Step>
            ) : (
                <p className="flex items-start gap-2 text-muted-foreground">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                    {t('platform.tenant.dns.verified')}
                </p>
            )}
            <Note>{t('platform.tenant.dns.hostWarning', { zone })}</Note>
        </div>
    );
}

function Step({
    title,
    hint,
    rec,
    testId,
    children,
}: {
    title: string;
    hint: string;
    rec: Rec;
    testId: string;
    children?: React.ReactNode;
}) {
    const t = useT();
    return (
        <section className="grid gap-2" data-testid={testId}>
            <div>
                <h3 className="font-medium">{title}</h3>
                <p className="text-xs text-muted-foreground">{hint}</p>
            </div>
            <dl className="grid gap-2 rounded-lg border p-3">
                <div className="grid grid-cols-[6rem_1fr] items-center gap-2">
                    <dt className="text-xs text-muted-foreground">
                        {t('platform.tenant.dns.type')}
                    </dt>
                    <dd className="font-mono text-xs font-semibold">
                        {rec.type}
                    </dd>
                </div>
                <div className="grid grid-cols-[6rem_1fr] items-center gap-2">
                    <dt className="text-xs text-muted-foreground">
                        {t('platform.tenant.dns.host')}
                    </dt>
                    <dd className="grid gap-1">
                        <CopyField
                            value={relativeHost(rec.name)}
                            testId={`${testId}-host`}
                        />
                        <span className="text-[11px] text-muted-foreground">
                            {t('platform.tenant.dns.fullName', {
                                name: rec.name,
                            })}
                        </span>
                    </dd>
                </div>
                <div className="grid grid-cols-[6rem_1fr] items-center gap-2">
                    <dt className="text-xs text-muted-foreground">
                        {t('platform.tenant.dns.value')}
                    </dt>
                    <dd>
                        <CopyField
                            value={rec.value}
                            testId={`${testId}-value`}
                        />
                    </dd>
                </div>
            </dl>
            {children}
        </section>
    );
}

function Note({ children }: { children: React.ReactNode }) {
    return (
        <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
            {children}
        </p>
    );
}
