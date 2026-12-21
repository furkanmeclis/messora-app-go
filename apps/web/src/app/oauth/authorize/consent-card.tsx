'use client';

import { useState, useTransition } from 'react';
import {
    ArrowLeftRight,
    BadgeCheck,
    Building2,
    ChevronDown,
    Globe,
    Lock,
    ShieldAlert,
    ShieldCheck,
} from 'lucide-react';
import {
    McpClientLogo,
    mcpClientName,
    MCP_BRANDS,
} from '@/components/mcp-client-logo';
import { MessoraMark } from '@/components/messora-logo';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { notify } from '@/components/notify';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { decideConsentAction } from './actions';

type Consent = Schemas['OAuthConsent'];
type Category = Schemas['MCPCategory'];

/**
 * The consent card: who asks (recognised logo or an unverified warning),
 * for which workspace, which tool packs (each can be left out), and where
 * the browser goes afterwards.
 */
export function ConsentCard({
    consent,
    request,
    support,
    logoUrl,
    others,
    workspaceName,
}: {
    consent: Consent;
    request: Schemas['OAuthAuthorizationRequest'];
    support: boolean;
    logoUrl: string | null;
    others: { id: string; name: string; href: string }[];
    /** The organisation name the panel shows (workspace settings). */
    workspaceName: string;
}) {
    const t = useT();
    const usable = consent.categories.filter((c) => c.in_plan && c.tools > 0);
    const [chosen, setChosen] = useState<Set<Category>>(
        () => new Set(usable.map((c) => c.key)),
    );
    const [pending, start] = useTransition();
    const [leaving, setLeaving] = useState<'approve' | 'deny' | null>(null);
    const client = consent.client;
    const name = mcpClientName(client.brand, client.name);
    const claims = client.claims
        ? (MCP_BRANDS[client.claims]?.name ?? client.claims)
        : null;
    const blocked = support || !consent.mcp_in_plan;
    // A tool whose answer holds other packs' data comes only with them.
    const toolsOf = (c: Schemas['MCPCategoryInfo']) =>
        c.tools -
        (c.together ?? [])
            .filter((g) => !g.needs.every((k) => chosen.has(k)))
            .reduce((n, g) => n + g.tools, 0);

    const decide = (approve: boolean) =>
        start(async () => {
            setLeaving(approve ? 'approve' : 'deny');
            const r = await decideConsentAction({
                ...request,
                approve,
                categories: approve ? [...chosen] : undefined,
            });
            if (!r.ok) {
                setLeaving(null);
                notify(r);
                return;
            }
            window.location.assign(r.data.redirect_url);
        });

    return (
        <div className="flex flex-col gap-5" data-testid="consent-card">
            <section
                aria-labelledby="consent-title"
                className="rounded-2xl border border-black/5 bg-card p-6 shadow-[0_1px_2px_rgb(11_18_32/0.04),0_12px_32px_-12px_rgb(11_18_32/0.12)] sm:p-8 dark:border-white/8 dark:shadow-none"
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
                        {logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- same-origin workspace logo
                            <img
                                src={logoUrl}
                                alt=""
                                className="size-10 object-contain"
                            />
                        ) : (
                            <MessoraMark className="size-9" />
                        )}
                    </span>
                </div>
                <h1
                    id="consent-title"
                    className="text-center font-display text-xl leading-tight font-bold tracking-tight text-balance"
                >
                    {t('mcp.consent.title', { client: name })}
                </h1>
                <p className="mt-2 text-center text-sm text-muted-foreground">
                    {t('mcp.consent.subtitle')}
                </p>
                <div className="mt-3 flex justify-center">
                    {client.verified ? (
                        <Badge
                            variant="secondary"
                            className="gap-1"
                            data-testid="consent-verified"
                        >
                            <BadgeCheck className="size-3.5 text-emerald-600" />
                            {t('mcp.consent.verified')}
                        </Badge>
                    ) : (
                        <Badge
                            variant="outline"
                            className="gap-1 border-amber-300 text-amber-700 dark:text-amber-300"
                            data-testid="consent-unverified"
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

                <dl className="mt-5 grid gap-3 rounded-xl border bg-muted/40 p-4 text-sm">
                    <div className="flex items-start justify-between gap-3">
                        <dt className="flex items-center gap-2 text-muted-foreground">
                            <Building2 className="size-4" aria-hidden />
                            {t('mcp.consent.workspace')}
                        </dt>
                        <dd
                            className="text-right font-medium"
                            data-testid="consent-workspace"
                        >
                            {workspaceName}
                            {others.length > 0 && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button
                                            type="button"
                                            className="mt-1 flex items-center gap-1 text-xs font-normal text-primary underline-offset-4 hover:underline"
                                        >
                                            <ArrowLeftRight className="size-3" />
                                            {t('mcp.consent.switch')}
                                            <ChevronDown className="size-3" />
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        {others.map((o) => (
                                            <DropdownMenuItem
                                                key={o.id}
                                                asChild
                                            >
                                                <a href={o.href}>{o.name}</a>
                                            </DropdownMenuItem>
                                        ))}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </dd>
                    </div>
                    {client.metadata_host && (
                        <div className="flex items-start justify-between gap-3">
                            <dt className="flex items-center gap-2 text-muted-foreground">
                                <Globe className="size-4" aria-hidden />
                                {t('mcp.consent.metadataHost')}
                            </dt>
                            <dd
                                className="text-right font-medium break-all"
                                data-testid="consent-metadata-host"
                            >
                                {client.metadata_host}
                            </dd>
                        </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                        {t('mcp.consent.signedInAs', {
                            name: consent.user.name,
                            email: consent.user.email,
                        })}
                    </p>
                </dl>

                {support && (
                    <Alert variant="destructive" className="mt-5">
                        <Lock />
                        <AlertDescription>
                            {t('mcp.consent.support')}
                        </AlertDescription>
                    </Alert>
                )}
                {!consent.mcp_in_plan && (
                    <Alert className="mt-5" data-testid="consent-plan">
                        <Lock />
                        <AlertTitle>{t('mcp.consent.planTitle')}</AlertTitle>
                        <AlertDescription>
                            {t('mcp.consent.planBody')}
                        </AlertDescription>
                    </Alert>
                )}

                {!blocked && (
                    <fieldset className="mt-6">
                        <legend className="mb-1 text-sm font-semibold">
                            {t('mcp.consent.accessTitle')}
                        </legend>
                        <p className="mb-3 text-xs text-muted-foreground">
                            {t('mcp.consent.accessHint')}
                        </p>
                        <ul
                            className="grid gap-2"
                            data-testid="consent-categories"
                        >
                            {consent.categories.map((c) => {
                                const off = !c.in_plan || c.tools === 0;
                                const id = `cat-${c.key}`;
                                return (
                                    <li
                                        key={c.key}
                                        className={cn(
                                            'flex items-start gap-3 rounded-lg border p-3 transition-colors',
                                            off
                                                ? 'opacity-60'
                                                : 'has-[:checked]:border-primary/40 has-[:checked]:bg-primary/5',
                                        )}
                                    >
                                        <Checkbox
                                            id={id}
                                            className="mt-0.5"
                                            disabled={off || pending}
                                            checked={!off && chosen.has(c.key)}
                                            onCheckedChange={(v) =>
                                                setChosen((s) => {
                                                    const n = new Set(s);
                                                    if (v) n.add(c.key);
                                                    else n.delete(c.key);
                                                    return n;
                                                })
                                            }
                                            data-testid={`consent-category-${c.key}`}
                                        />
                                        <label
                                            htmlFor={id}
                                            className="grid flex-1 gap-0.5"
                                        >
                                            <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                                                {t(
                                                    `mcp.categories.${c.key}.name` as MessageKey,
                                                )}
                                                {!c.in_plan ? (
                                                    <Badge
                                                        variant="outline"
                                                        className="text-[11px]"
                                                    >
                                                        {t(
                                                            'mcp.consent.notInPlan',
                                                        )}
                                                    </Badge>
                                                ) : c.tools === 0 ? (
                                                    <Badge
                                                        variant="outline"
                                                        className="text-[11px]"
                                                    >
                                                        {t(
                                                            'mcp.consent.noneForRole',
                                                        )}
                                                    </Badge>
                                                ) : (
                                                    <>
                                                        <span className="text-xs font-normal text-muted-foreground">
                                                            {t(
                                                                'mcp.consent.tools',
                                                                {
                                                                    count: toolsOf(
                                                                        c,
                                                                    ),
                                                                },
                                                            )}
                                                        </span>
                                                        {c.read_only && (
                                                            <Badge
                                                                variant="secondary"
                                                                className="text-[11px]"
                                                            >
                                                                {t(
                                                                    'mcp.consent.readOnly',
                                                                )}
                                                            </Badge>
                                                        )}
                                                    </>
                                                )}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {t(
                                                    `mcp.categories.${c.key}.desc` as MessageKey,
                                                )}
                                            </span>
                                        </label>
                                    </li>
                                );
                            })}
                        </ul>
                    </fieldset>
                )}

                {consent.existing && !blocked && (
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
                        disabled={pending || blocked || chosen.size === 0}
                        onClick={() => decide(true)}
                        data-testid="consent-approve"
                    >
                        {leaving === 'approve' ? <Spinner /> : <ShieldCheck />}
                        {leaving === 'approve'
                            ? t('mcp.consent.approving')
                            : t('mcp.consent.approve')}
                    </Button>
                </div>
                <p
                    className="mt-4 text-center text-xs text-muted-foreground"
                    data-testid="consent-redirect"
                >
                    {t('mcp.consent.redirect', { host: client.redirect_host })}
                </p>
            </section>
        </div>
    );
}
