'use client';

import { useState, useTransition } from 'react';
import { BadgeCheck, Mail, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
    McpClientLogo,
    mcpClientName,
    MCP_BRANDS,
} from '@/components/mcp-client-logo';
import { MessoraMark } from '@/components/messora-logo';
import { notify } from '@/components/notify';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { AdminToolGroups } from '../../../(console)/admin-mcp/tool-groups';
import { decideAdminConsentAction } from './actions';

/**
 * The admin gate's consent card: who asks (recognised or not), as which
 * admin, which admin tools, and where the browser goes afterwards.
 */
export function AdminConsentCard({
    consent,
    request,
}: {
    consent: Schemas['PlatformOAuthConsent'];
    request: Schemas['OAuthAuthorizationRequest'];
}) {
    const t = useT();
    const [pending, start] = useTransition();
    const [leaving, setLeaving] = useState<'approve' | 'deny' | null>(null);
    const client = consent.client;
    const name = mcpClientName(client.brand, client.name);
    const claims = client.claims
        ? (MCP_BRANDS[client.claims]?.name ?? client.claims)
        : null;

    const decide = (approve: boolean) =>
        start(async () => {
            setLeaving(approve ? 'approve' : 'deny');
            const r = await decideAdminConsentAction({ ...request, approve });
            if (!r.ok) {
                setLeaving(null);
                notify(r);
                return;
            }
            window.location.assign(r.data.redirect_url);
        });

    return (
        <section
            aria-labelledby="consent-title"
            className="rounded-2xl border border-black/5 bg-card p-6 shadow-[0_1px_2px_rgb(11_18_32/0.04),0_12px_32px_-12px_rgb(11_18_32/0.12)] sm:p-8 dark:border-white/8 dark:shadow-none"
            data-testid="admin-consent-card"
        >
            <div className="mb-6 flex items-center justify-center gap-3">
                <McpClientLogo
                    brand={client.brand}
                    warn={!client.verified}
                    size="lg"
                />
                <span
                    aria-hidden
                    className="flex items-center gap-1 text-muted-foreground"
                >
                    <span className="size-1.5 rounded-full bg-current opacity-40" />
                    <span className="size-1.5 rounded-full bg-current opacity-60" />
                    <span className="size-1.5 rounded-full bg-current" />
                </span>
                <span className="flex size-16 items-center justify-center rounded-2xl border bg-background shadow-sm">
                    <MessoraMark className="size-9" />
                </span>
            </div>
            <h1
                id="consent-title"
                className="text-center font-display text-xl leading-tight font-bold tracking-tight text-balance"
            >
                {t('mcp.gate.consent.title', { client: name })}
            </h1>
            <p className="mt-2 text-center text-sm text-muted-foreground">
                {t('mcp.gate.consent.subtitle')}
            </p>
            <div className="mt-3 flex justify-center">
                {client.verified ? (
                    <Badge variant="secondary" className="gap-1">
                        <BadgeCheck className="size-3.5 text-emerald-600" />
                        {t('mcp.consent.verified')}
                    </Badge>
                ) : (
                    <Badge
                        variant="outline"
                        className="gap-1 border-amber-300 text-amber-700 dark:text-amber-300"
                    >
                        <ShieldAlert className="size-3.5" />
                        {t('mcp.consent.unverified')}
                    </Badge>
                )}
            </div>
            {!client.verified && (
                <Alert className="mt-5 border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                    <ShieldAlert />
                    <AlertTitle>{t('mcp.consent.unverified')}</AlertTitle>
                    <AlertDescription className="text-amber-900/90 dark:text-amber-200/90">
                        {claims && client.metadata_host
                            ? t('mcp.consent.claimsMetadata', {
                                  brand: claims,
                                  host: client.metadata_host,
                                  redirect: client.redirect_host,
                              })
                            : claims
                              ? t('mcp.consent.claims', {
                                    brand: claims,
                                    host: client.redirect_host,
                                })
                              : t('mcp.consent.unverifiedBody')}
                    </AlertDescription>
                </Alert>
            )}
            <p className="mt-5 rounded-xl border bg-muted/40 p-4 text-xs text-muted-foreground">
                {t('mcp.consent.signedInAs', {
                    name: consent.admin.name,
                    email: consent.admin.email,
                })}
            </p>
            <div className="mt-6">
                <p className="mb-1 text-sm font-semibold">
                    {t('mcp.gate.consent.accessTitle')}
                </p>
                <p className="mb-3 text-xs text-muted-foreground">
                    {t('mcp.gate.consent.accessHint')}
                </p>
                <AdminToolGroups tools={consent.tools} compact />
            </div>
            <Alert className="mt-5">
                <Mail />
                <AlertDescription>
                    {t('mcp.gate.consent.reply')}
                </AlertDescription>
            </Alert>
            {consent.existing && (
                <p className="mt-4 text-xs text-muted-foreground">
                    {t('mcp.consent.existing')}
                </p>
            )}
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
                <Button
                    variant="outline"
                    size="lg"
                    disabled={pending}
                    onClick={() => decide(false)}
                    data-testid="consent-deny"
                >
                    {leaving === 'deny' && <Spinner />}
                    {t('mcp.consent.deny')}
                </Button>
                <Button
                    size="lg"
                    disabled={pending}
                    onClick={() => decide(true)}
                    data-testid="consent-approve"
                >
                    {leaving === 'approve' ? <Spinner /> : <ShieldCheck />}
                    {leaving === 'approve'
                        ? t('mcp.consent.approving')
                        : t('mcp.consent.approve')}
                </Button>
            </div>
            <p className="mt-4 text-center text-xs text-muted-foreground">
                {t('mcp.consent.redirect', { host: client.redirect_host })}
            </p>
        </section>
    );
}
