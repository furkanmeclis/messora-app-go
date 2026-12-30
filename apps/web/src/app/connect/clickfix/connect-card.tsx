'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
    ArrowLeftRight,
    Building2,
    Check,
    ChevronDown,
    Headset,
    Lock,
    Puzzle,
    ShieldCheck,
} from 'lucide-react';
import { ClickfixMark } from '@/components/clickfix-logo';
import { ClickfixNumbers } from '@/components/clickfix-numbers';
import { MessoraMark } from '@/components/messora-logo';
import { notify } from '@/components/notify';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import {
    choicesOf,
    toggle,
    toRequest,
    type NumberChoice,
} from '@/lib/clickfix';
import type { Schemas } from '@/lib/types';
import { decideClickfixAction } from './actions';

/** Who asks, for which workspace, what it may do and on which numbers. */
export function ConnectCard({
    consent,
    request,
    others,
}: {
    consent: Schemas['ClickfixConsent'];
    request: Schemas['ClickfixConnectRequest'];
    others: { id: string; name: string; href: string }[];
}) {
    const t = useT();
    const free = consent.numbers.filter((n) => !n.in_use);
    const [numbers, setNumbers] = useState<NumberChoice[]>(() =>
        consent.current
            ? choicesOf(consent.current)
            : // One number: nothing to choose from.
              free.length === 1
              ? toggle([], free[0]!.id, true)
              : [],
    );
    const [pending, start] = useTransition();
    const [leaving, setLeaving] = useState<'approve' | 'deny' | null>(null);
    const ready =
        consent.installed && consent.in_plan && consent.numbers.length > 0;

    const decide = (approve: boolean) =>
        start(async () => {
            setLeaving(approve ? 'approve' : 'deny');
            const r = await decideClickfixAction({
                request,
                approve,
                numbers: approve ? toRequest(numbers) : undefined,
            });
            if (!r.ok) {
                setLeaving(null);
                notify(r);
                return;
            }
            window.location.assign(r.data.redirect_url);
        });

    return (
        <section
            aria-labelledby="clickfix-title"
            className="rounded-2xl border border-black/5 bg-card p-6 shadow-[0_1px_2px_rgb(11_18_32/0.04),0_12px_32px_-12px_rgb(11_18_32/0.12)] sm:p-8 dark:border-white/8 dark:shadow-none"
            data-testid="clickfix-connect"
        >
            <div className="mb-6 flex items-center justify-center gap-3">
                <ClickfixMark className="size-14" />
                <ArrowLeftRight
                    aria-hidden
                    className="size-5 text-muted-foreground"
                />
                <MessoraMark className="size-14" />
            </div>
            <h1
                id="clickfix-title"
                className="text-center font-display text-xl leading-tight font-bold tracking-tight text-balance"
            >
                {t('clickfix.connect.title')}
            </h1>
            <p className="mt-2 text-center text-sm text-muted-foreground">
                {t('clickfix.connect.about')}
            </p>

            <dl className="mt-5 grid gap-3 rounded-xl border bg-muted/40 p-4 text-sm">
                <div className="flex items-start justify-between gap-3">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                        <Headset className="size-4" aria-hidden />
                        {t('clickfix.connect.organization')}
                    </dt>
                    <dd
                        className="text-right font-medium break-words"
                        data-testid="clickfix-organization"
                    >
                        {consent.organization_name}
                        {consent.test && (
                            <Badge variant="outline" className="ml-1.5">
                                {t('clickfix.connect.test')}
                            </Badge>
                        )}
                    </dd>
                </div>
                <p className="text-xs text-muted-foreground">
                    {t('clickfix.connect.organizationHint')}
                </p>
                <div className="flex items-start justify-between gap-3">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                        <Building2 className="size-4" aria-hidden />
                        {t('clickfix.connect.workspace')}
                    </dt>
                    <dd className="text-right font-medium">
                        {consent.workspace.name}
                        {others.length > 0 && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        className="mt-1 ml-auto flex items-center gap-1 text-xs font-normal text-primary underline-offset-4 hover:underline"
                                    >
                                        <ArrowLeftRight className="size-3" />
                                        {t('clickfix.connect.switch')}
                                        <ChevronDown className="size-3" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    {others.map((o) => (
                                        <DropdownMenuItem key={o.id} asChild>
                                            <a href={o.href}>{o.name}</a>
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </dd>
                </div>
            </dl>

            {!consent.in_plan ? (
                <Alert className="mt-5" data-testid="clickfix-plan">
                    <Lock />
                    <AlertTitle>{t('clickfix.connect.planTitle')}</AlertTitle>
                    <AlertDescription>
                        <p>{t('clickfix.connect.planBody')}</p>
                        <Button size="sm" className="mt-2" asChild>
                            <Link href="/settings/plan">
                                {t('clickfix.connect.planButton')}
                            </Link>
                        </Button>
                    </AlertDescription>
                </Alert>
            ) : !consent.installed ? (
                <Alert className="mt-5" data-testid="clickfix-install">
                    <Puzzle />
                    <AlertTitle>
                        {t('clickfix.connect.installTitle')}
                    </AlertTitle>
                    <AlertDescription>
                        <p>{t('clickfix.connect.installBody')}</p>
                        <Button size="sm" className="mt-2" asChild>
                            <Link href="/market/clickfix">
                                {t('clickfix.connect.installButton')}
                            </Link>
                        </Button>
                    </AlertDescription>
                </Alert>
            ) : consent.numbers.length === 0 ? (
                <Alert className="mt-5" data-testid="clickfix-no-numbers">
                    <AlertDescription>
                        {t('clickfix.connect.noNumbers')}
                    </AlertDescription>
                </Alert>
            ) : (
                <>
                    <div className="mt-6">
                        <h2 className="mb-2 text-sm font-semibold">
                            {t('clickfix.connect.accessTitle')}
                        </h2>
                        <ul className="grid gap-1.5 text-sm">
                            {(['read', 'write', 'close'] as const).map((k) => (
                                <li key={k} className="flex gap-2">
                                    <Check
                                        className="mt-0.5 size-4 shrink-0 text-primary"
                                        aria-hidden
                                    />
                                    {t(`clickfix.connect.access.${k}`)}
                                </li>
                            ))}
                        </ul>
                        <p className="mt-2 text-xs text-muted-foreground">
                            {t('clickfix.connect.access.never')}
                        </p>
                    </div>
                    <div className="mt-6">
                        <ClickfixNumbers
                            numbers={consent.numbers}
                            value={numbers}
                            onChange={setNumbers}
                            disabled={pending}
                        />
                    </div>
                    {consent.replaces && (
                        <p
                            className="mt-4 text-xs text-muted-foreground"
                            data-testid="clickfix-replaces"
                        >
                            {t('clickfix.connect.replaces')}
                        </p>
                    )}
                </>
            )}

            <div className="mt-6 grid gap-2 sm:grid-cols-2">
                <Button
                    variant="outline"
                    size="lg"
                    disabled={pending}
                    onClick={() => decide(false)}
                    data-testid="clickfix-deny"
                >
                    {leaving === 'deny' && <Spinner />}
                    {t('clickfix.connect.deny')}
                </Button>
                <Button
                    size="lg"
                    disabled={pending || !ready || numbers.length === 0}
                    onClick={() => decide(true)}
                    data-testid="clickfix-approve"
                >
                    {leaving === 'approve' ? <Spinner /> : <ShieldCheck />}
                    {leaving === 'approve'
                        ? t('clickfix.connect.approving')
                        : t('clickfix.connect.approve')}
                </Button>
            </div>
            <p className="mt-4 text-center text-xs text-muted-foreground">
                {t('clickfix.connect.redirect')}
            </p>
        </section>
    );
}
