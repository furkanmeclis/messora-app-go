'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    CheckCircle2,
    ChevronDown,
    Clock,
    Globe,
    Plus,
    SlidersHorizontal,
    Star,
    Trash2,
    TriangleAlert,
} from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import {
    useDisplayPrefs,
    useFormatDateTime,
} from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import { utcToZoned, zonedToUtc } from '@/lib/timezone';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    addDomainAction,
    domainAction,
    setSubdomainAction,
    updateTenantAction,
} from '../../../actions';
import { PurgeDialog } from '../../purge-dialog';
import { SettingsSection } from '../../settings-section';
import { DomainDns } from './domain-dns';
import { TenantAnswerReviews } from './tenant-answer-reviews';
import { TenantIys } from './tenant-iys';

type Tenant = Schemas['PlatformTenantDetail'];
type Domain = Schemas['PlatformDomain'];

const SUBSCRIPTIONS = [
    'trial',
    'active',
    'past_due',
    'read_only',
    'canceled',
] as const;

/** Name, trial and subscription, addresses, İYS, deletion. */
export function TenantSettings({
    tenant,
    reviews,
}: {
    tenant: Tenant;
    reviews: Schemas['PlatformTenantAnswerReviews'] | null;
}) {
    const t = useT();
    return (
        <div className="grid gap-8">
            <General
                // The saved values again after a change made elsewhere.
                key={`${tenant.name}|${tenant.trial_ends_at}|${tenant.subscription_status}`}
                tenant={tenant}
            />
            <Addresses tenant={tenant} />
            {tenant.iys && <TenantIys tenantId={tenant.id} iys={tenant.iys} />}
            {reviews && (
                <TenantAnswerReviews tenantId={tenant.id} state={reviews} />
            )}
            <SettingsSection
                danger
                icon={<TriangleAlert />}
                title={t('platform.purge.section')}
                description={t('platform.purge.sectionHint')}
                data-testid="company-purge"
            >
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                    <p className="min-w-0 flex-1 basis-64 text-muted-foreground">
                        {tenant.status === 'active'
                            ? t('platform.purge.suspendFirst')
                            : t('platform.purge.companyBody')}
                    </p>
                    {tenant.status !== 'active' && (
                        <PurgeDialog
                            kind="company"
                            targetId={tenant.id}
                            name={tenant.name}
                            back="/tenants"
                        />
                    )}
                </div>
            </SettingsSection>
        </div>
    );
}

function General({ tenant }: { tenant: Tenant }) {
    const t = useT();
    const router = useRouter();
    const { timeZone } = useDisplayPrefs();
    const savedTrial =
        // The panel's time zone, so server and browser render the same text.
        tenant.trial_ends_at ? utcToZoned(tenant.trial_ends_at, timeZone) : '';
    const [name, setName] = useState(tenant.name);
    const [trial, setTrial] = useState(savedTrial);
    const [sub, setSub] = useState(tenant.subscription_status);
    const [pending, start] = useTransition();
    // Only what changed is sent (and written to the audit log).
    const body: Schemas['UpdatePlatformTenantRequest'] = {};
    if (name.trim() !== tenant.name) body.name = name.trim();
    if (trial !== savedTrial)
        body.trial_ends_at = trial
            ? zonedToUtc(trial, timeZone)?.toISOString()
            : null;
    if (sub !== tenant.subscription_status) body.subscription_status = sub;
    return (
        <SettingsSection
            icon={<SlidersHorizontal />}
            title={t('platform.tenant.details')}
            description={t('platform.tenant.detailsHint')}
        >
            <form
                className="grid gap-5"
                onSubmit={(e) => {
                    e.preventDefault();
                    start(async () => {
                        if (notify(await updateTenantAction(tenant.id, body)))
                            router.refresh();
                    });
                }}
            >
                <div className="grid gap-2">
                    <Label htmlFor="tenant-name">
                        {t('platform.tenants.name')}
                    </Label>
                    <Input
                        id="tenant-name"
                        value={name}
                        maxLength={120}
                        className="max-w-xl"
                        onChange={(e) => setName(e.target.value)}
                    />
                </div>
                <div className="grid gap-5 md:grid-cols-2">
                    <div className="grid h-fit gap-2">
                        <Label htmlFor="tenant-sub">
                            {t('platform.tenant.subscription')}
                        </Label>
                        <Select
                            value={sub}
                            onValueChange={(v) =>
                                setSub(v as Schemas['SubscriptionStatus'])
                            }
                        >
                            <SelectTrigger id="tenant-sub" className="w-full">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {SUBSCRIPTIONS.map((s) => (
                                    <SelectItem key={s} value={s}>
                                        {t(
                                            `platform.tenants.subscription.${s}`,
                                        )}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid h-fit gap-2">
                        <Label htmlFor="tenant-trial">
                            {t('platform.tenant.trialEnd')}
                        </Label>
                        <div className="flex gap-2">
                            <DateTimePicker
                                id="tenant-trial"
                                value={trial}
                                onValueChange={setTrial}
                            />
                            {trial && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => setTrial('')}
                                >
                                    {t('platform.tenant.clearTrial')}
                                </Button>
                            )}
                        </div>
                        {!trial && (
                            <p className="text-xs text-muted-foreground">
                                {t('platform.tenant.noTrial')}
                            </p>
                        )}
                    </div>
                </div>
                <Button
                    type="submit"
                    className="w-fit"
                    disabled={
                        pending ||
                        !name.trim() ||
                        Object.keys(body).length === 0
                    }
                >
                    {t('platform.tenant.save')}
                </Button>
            </form>
        </SettingsSection>
    );
}

/**
 * Where the company is used: every company at the shared app host, a
 * Kurumsal one also at its own sub-domain and custom domains, which the
 * platform turns on here. After a downgrade they are kept but stop
 * answering until the plan includes them again.
 */
function Addresses({ tenant }: { tenant: Tenant }) {
    const t = useT();
    const h = tenant.hosting;
    return (
        <SettingsSection
            icon={<Globe />}
            title={t('platform.tenant.hosting')}
            description={
                h.own_hosts
                    ? t('platform.tenant.addressesHint')
                    : h.subdomain
                      ? t('platform.tenant.ownHostsPaused')
                      : t('platform.tenant.ownHostsKurumsal')
            }
            data-testid="hosting"
        >
            <div className="grid gap-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <p>
                        <span className="text-muted-foreground">
                            {t('platform.tenant.linksUrl')}
                        </span>{' '}
                        <span
                            className="font-mono break-all"
                            data-testid="links-url"
                        >
                            {h.links_url}
                        </span>
                    </p>
                    <Badge variant="outline" data-testid="hosting-mode">
                        {h.own_hosts
                            ? t('platform.tenant.ownHosts')
                            : t('platform.tenant.sharedOnly')}
                    </Badge>
                </div>
                <ul className="divide-y rounded-xl border">
                    <li className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                        <span className="font-mono break-all">
                            {hostOf(h.shared_url)}
                        </span>
                        <Badge variant="outline">
                            {t('platform.tenant.sharedUrl')}
                        </Badge>
                        <span className="ml-auto text-xs text-muted-foreground">
                            {t('platform.tenant.sharedHint')}
                        </span>
                    </li>
                    {tenant.domains.map((d) => (
                        <Address key={d.id} domain={d} />
                    ))}
                </ul>
                <AddAddress tenant={tenant} />
            </div>
        </SettingsSection>
    );
}

const hostOf = (url: string) => (url.split('//')[1] ?? url).split('/')[0] ?? '';

/** One address with its state and everything to do with it. */
function Address({ domain: d }: { domain: Domain }) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const fmt = useFormatDateTime();
    const [dns, setDns] = useState(false);
    const [pending, start] = useTransition();
    const run = (op: 'verify' | 'primary' | 'delete') =>
        start(async () => {
            if (notify(await domainAction(d.id, op))) router.refresh();
        });
    const remove = async () => {
        const ok = await ask({
            title: t('platform.tenant.removeTitle', { domain: d.hostname }),
            description: `${t('platform.tenant.removeBody')}${
                d.is_primary ? ` ${t('platform.tenant.removeMain')}` : ''
            }`,
            confirmLabel: t('platform.tenant.removeAddress'),
            destructive: true,
        });
        if (ok) run('delete');
    };
    const records = Boolean(d.routing || d.verification);
    return (
        <li className="grid gap-3 px-4 py-3" data-testid="domain-row">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="grid min-w-0 flex-1 basis-64 gap-1">
                    <span className="font-mono text-sm break-all">
                        {d.hostname}
                    </span>
                    <span className="flex flex-wrap gap-1">
                        <Badge variant="outline">
                            {d.kind === 'subdomain'
                                ? t('platform.tenant.subdomain')
                                : t('platform.tenant.custom')}
                        </Badge>
                        {d.is_primary && (
                            <Badge>{t('platform.tenant.primary')}</Badge>
                        )}
                        {d.verified_at ? (
                            <Badge
                                variant="outline"
                                className="border-success/40 bg-success/10 text-success"
                            >
                                <CheckCircle2 /> {t('platform.tenant.verified')}
                            </Badge>
                        ) : (
                            <Badge
                                variant="outline"
                                className="border-warning/40 bg-warning/10 text-warning"
                            >
                                <Clock /> {t('platform.tenant.pending')}
                            </Badge>
                        )}
                        {d.verified_at && !d.serving && (
                            <Badge
                                variant="outline"
                                data-testid="domain-not-serving"
                            >
                                {t('platform.tenant.notServing')}
                            </Badge>
                        )}
                    </span>
                    {d.last_check_error && (
                        <span className="text-xs text-destructive">
                            {t('platform.tenant.dns.lastCheck', {
                                time: d.last_checked_at
                                    ? fmt(d.last_checked_at)
                                    : '',
                                error: d.last_check_error,
                            })}
                        </span>
                    )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {!d.verified_at && (
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() => run('verify')}
                        >
                            {t('platform.tenant.verify')}
                        </Button>
                    )}
                    {d.verified_at && !d.is_primary && (
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() => run('primary')}
                        >
                            <Star /> {t('platform.tenant.makePrimary')}
                        </Button>
                    )}
                    {records && (
                        <Button
                            size="sm"
                            variant="ghost"
                            aria-expanded={dns}
                            onClick={() => setDns((v) => !v)}
                        >
                            {t('platform.tenant.dnsRecords')}
                            <ChevronDown
                                className={cn(
                                    'transition-transform',
                                    dns && 'rotate-180',
                                )}
                            />
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        disabled={pending}
                        onClick={() => void remove()}
                        data-testid="remove-address"
                    >
                        <Trash2 /> {t('platform.tenant.removeAddress')}
                    </Button>
                </div>
            </div>
            {dns && records && <DomainDns domain={d} when={fmt} />}
        </li>
    );
}

/** The company's own sub-domain (Kurumsal) and a custom domain. */
function AddAddress({ tenant }: { tenant: Tenant }) {
    const t = useT();
    const router = useRouter();
    const h = tenant.hosting;
    const [slug, setSlug] = useState(tenant.slug);
    const [host, setHost] = useState('');
    const [pending, start] = useTransition();
    const base = hostOf(h.shared_url)
        .replace(/^app\./, '')
        .replace(/:\d+$/, '');
    return (
        <div className="grid gap-5 md:grid-cols-2">
            {h.own_hosts && (
                <form
                    className="grid h-fit gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        start(async () => {
                            const r = await setSubdomainAction(
                                tenant.id,
                                slug.trim().toLowerCase(),
                            );
                            if (notify(r)) router.refresh();
                        });
                    }}
                >
                    <Label htmlFor="tenant-subdomain">
                        {t('platform.tenant.subdomainSlug')}
                    </Label>
                    <div className="flex items-center gap-2">
                        <Input
                            id="tenant-subdomain"
                            value={slug}
                            onChange={(e) => setSlug(e.target.value)}
                            className="min-w-24 font-mono"
                            maxLength={30}
                        />
                        <span className="font-mono text-sm text-muted-foreground">
                            .{base}
                        </span>
                    </div>
                    <Button
                        type="submit"
                        variant="outline"
                        className="w-fit"
                        disabled={pending || !slug.trim()}
                    >
                        {h.subdomain
                            ? t('platform.tenant.subdomainRename')
                            : t('platform.tenant.subdomainEnable')}
                    </Button>
                </form>
            )}
            <form
                className="grid h-fit gap-2"
                onSubmit={(e) => {
                    e.preventDefault();
                    start(async () => {
                        const r = await addDomainAction(tenant.id, host.trim());
                        if (notify(r)) {
                            setHost('');
                            router.refresh();
                        }
                    });
                }}
            >
                <Label htmlFor="tenant-domain">
                    {t('platform.tenant.domainName')}
                </Label>
                <Input
                    id="tenant-domain"
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    placeholder={t('platform.tenant.domainHint')}
                    className="font-mono"
                />
                <Button
                    type="submit"
                    variant="outline"
                    className="w-fit"
                    disabled={pending || !host.trim()}
                >
                    <Plus /> {t('platform.tenant.addDomain')}
                </Button>
            </form>
        </div>
    );
}
