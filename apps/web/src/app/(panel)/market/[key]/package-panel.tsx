'use client';

import { useMemo, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    CheckCircle2,
    ChevronDown,
    CreditCard,
    Download,
    Sparkles,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ExtensionIcon } from '@/components/extension-icon';
import { notify } from '@/components/notify';
import { useOrderConsent } from '@/components/order-consent';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import type { Locale } from '@/i18n/config';
import { BILLING_PAGE } from '@/lib/billing';
import {
    canBuy,
    canCancel,
    canResume,
    defaultSelection,
    money,
    subtotal,
    trialOffer,
} from '@/lib/extension-offer';
import {
    dropInstalled,
    inOrder,
    missingFor,
    partName,
    rowModes,
    toggleRow,
} from '@/lib/market-package';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    installPartsAction,
    purchaseExtensionsAction,
    setExtensionCancelAction,
    startExtensionTrialAction,
    uninstallPartsAction,
} from '../actions';
import { OfferBadges } from '../offer-badge';
import { UninstallButton } from '../uninstall-button';
import { useRightText } from './right-text';

/** One part of the package (the first row is the package's main one). */
export type PackagePart = {
    key: string;
    name: string;
    summary: string;
    icon: string;
    free: boolean;
    installed: boolean;
    offer: Schemas['ExtensionOffer'];
    /** The privacy declaration's version and its full text (null: it could
     * not be read, so the part cannot be installed now). */
    privacy: { version: number; body: ReactNode } | null;
};

/**
 * A package on one page (MCP with its tool parts): the member checks the
 * parts and installs or buys them together. The rules are the ones of
 * single extensions: only what the plan includes or the workspace has a
 * right to installs, the rest is bought at its own price, every part has
 * its own privacy acceptance, and a part never comes without what it
 * requires.
 */
export function PackagePanel({
    main,
    parts,
    lang,
    installedKeys,
    names,
    canPurchase,
}: {
    main: PackagePart;
    parts: PackagePart[];
    lang: Locale;
    /** Every extension installed in the workspace. */
    installedKeys: string[];
    /** The names of the extensions outside the package a part requires. */
    names: Record<string, string>;
    /** The member may buy (settings.update). */
    canPurchase: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const rightText = useRightText();
    const [pending, start] = useTransition();
    const askConsent = useOrderConsent();
    const [asking, setAsking] = useState(false);
    const [accepted, setAccepted] = useState(false);

    const all = useMemo(() => [main, ...parts], [main, parts]);
    const rows = useMemo(
        () => dropInstalled(all, new Set(installedKeys)),
        [all, installedKeys],
    );
    const modes = useMemo(() => {
        const m = rowModes(rows);
        for (const [key, mode] of m)
            if (mode === 'buy' && !canPurchase) m.set(key, null);
        return m;
    }, [rows, canPurchase]);
    const selectable = rows.filter((r) => modes.get(r.key));
    const [picked, setPicked] = useState<Set<string>>(() =>
        defaultSelection(main.key, selectable),
    );
    // What was installed or bought meanwhile is no longer selected.
    const selected = new Set([...picked].filter((k) => modes.get(k)));
    const order = inOrder(rows, selected);
    const toInstall = order.filter((k) => modes.get(k) === 'install');
    const toBuy = order.filter((k) => modes.get(k) === 'buy');
    const row = (key: string) => all.find((r) => r.key === key);
    const label = (key: string) => {
        const r = row(key);
        return r && r.key !== main.key
            ? partName(r.name, locale)
            : (r?.name ?? names[key] ?? key);
    };
    const labels = (keys: string[]) => keys.map(label).join(', ');
    const installed = all.filter((r) => r.installed);
    const sum = subtotal(toBuy.map((k) => row(k)?.offer.price));
    const unread = toInstall.some((k) => !row(k)?.privacy);

    /** Shows a refusal that came after some parts were done. */
    const partly = (done: string[], failed: { key: string; message: string }) =>
        toast.warning(
            t('market.package.partly', {
                done: labels(done),
                failed: label(failed.key),
                error: failed.message,
            }),
        );

    const install = () =>
        start(async () => {
            const r = await installPartsAction(
                toInstall.map((key) => ({
                    key,
                    privacyVersion: row(key)!.privacy!.version,
                })),
                lang,
            );
            if (!notify(r)) return;
            if (r.data.failed) partly(r.data.done, r.data.failed);
            else
                toast.success(
                    t('market.package.done', { list: labels(r.data.done) }),
                );
            setAsking(false);
            router.refresh();
        });
    const buy = (keys: string[]) =>
        start(async () => {
            const consent = await askConsent(
                keys.map((extension, i) => ({
                    extension,
                    ...(i > 0 ? { with: keys.slice(0, i) } : {}),
                })),
            );
            if (!consent) return;
            const r = await purchaseExtensionsAction(keys, consent);
            if (r.ok && r.data.failed) partly(r.data.bought, r.data.failed);
            else notify(r);
            router.refresh();
        });
    const tryIt = (key: string) =>
        start(async () => {
            notify(await startExtensionTrialAction(key));
            router.refresh();
        });
    const setCancel = (key: string, cancel: boolean) =>
        start(async () => {
            notify(await setExtensionCancelAction(key, cancel));
            router.refresh();
        });
    const removeAll = () =>
        start(async () => {
            const keys = inOrder(all, new Set(installed.map((r) => r.key)));
            const r = await uninstallPartsAction(keys.reverse());
            if (!notify(r)) return;
            if (r.data.failed) partly(r.data.done, r.data.failed);
            else
                toast.success(t('market.package.removed', { name: main.name }));
            router.refresh();
        });

    return (
        <Card data-testid="package-panel">
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                    <CardTitle>{t('market.offer.members')}</CardTitle>
                    <CardDescription>
                        {t('market.package.hint')}
                    </CardDescription>
                </div>
                <Badge variant="secondary" data-testid="package-installed">
                    {t('market.package.installed', {
                        installed: installed.length,
                        total: all.length,
                    })}
                </Badge>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
                {selectable.length > 1 && (
                    <div className="flex gap-1">
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                                setPicked(new Set(selectable.map((r) => r.key)))
                            }
                            data-testid="package-select-all"
                        >
                            {t('market.package.all')}
                        </Button>
                        {selected.size > 0 && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setPicked(new Set())}
                            >
                                {t('market.package.none')}
                            </Button>
                        )}
                    </div>
                )}
                <ul className="divide-y rounded-lg border">
                    {all.map((r) => {
                        const mode = modes.get(r.key) ?? null;
                        const id = `part-${r.key}`;
                        const missing = missingFor(
                            rows.find((x) => x.key === r.key)!,
                            rows,
                        );
                        const trial = trialOffer(r.offer);
                        const status = rightText(r.offer);
                        // A trial or a grant that ends can be bought before.
                        const buyNow =
                            canPurchase &&
                            r.offer.state === 'owned' &&
                            canBuy(r.offer);
                        return (
                            <li
                                key={r.key}
                                className={cn(
                                    'flex items-start gap-3 p-3 transition-colors',
                                    selected.has(r.key) && 'bg-primary/5',
                                )}
                                data-testid="package-part"
                                data-extension-key={r.key}
                                data-installed={r.installed}
                            >
                                <span className="flex size-9 shrink-0 items-center justify-center">
                                    {mode ? (
                                        <Checkbox
                                            id={id}
                                            checked={selected.has(r.key)}
                                            disabled={pending}
                                            onCheckedChange={(v) =>
                                                setPicked(
                                                    toggleRow(
                                                        rows,
                                                        modes,
                                                        selected,
                                                        r.key,
                                                        v === true,
                                                    ),
                                                )
                                            }
                                        />
                                    ) : r.installed ? (
                                        <CheckCircle2
                                            className="size-5 text-emerald-600 dark:text-emerald-400"
                                            aria-label={t(
                                                'market.installedBadge',
                                            )}
                                        />
                                    ) : null}
                                </span>
                                <ExtensionIcon
                                    svg={r.icon}
                                    className="hidden size-9 rounded-lg border bg-background sm:flex"
                                />
                                <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <Label
                                            htmlFor={mode ? id : undefined}
                                            className="leading-5 font-medium"
                                        >
                                            {label(r.key)}
                                        </Label>
                                        {r.key === main.key && (
                                            <Badge variant="outline">
                                                {t('market.package.required')}
                                            </Badge>
                                        )}
                                        <OfferBadges
                                            free={r.free}
                                            offer={r.offer}
                                            withUpgrade
                                        />
                                    </div>
                                    <p className="text-pretty text-muted-foreground">
                                        {r.summary}
                                    </p>
                                    {status && (
                                        <p className="text-xs text-muted-foreground">
                                            {status}
                                        </p>
                                    )}
                                    {missing.length > 0 && (
                                        <p
                                            className="text-xs text-amber-800 dark:text-amber-300"
                                            data-testid="package-missing"
                                        >
                                            {t('market.package.needs', {
                                                list: missing
                                                    .map((k) => names[k] ?? k)
                                                    .join(', '),
                                            })}
                                        </p>
                                    )}
                                    <details className="group">
                                        <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                                            {t('market.package.details')}
                                            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                                        </summary>
                                        <div
                                            className="mt-2 space-y-4 rounded-lg bg-muted/40 p-3"
                                            data-testid="package-privacy"
                                        >
                                            {r.privacy?.body ??
                                                t('market.package.missing')}
                                        </div>
                                    </details>
                                    {(trial !== null ||
                                        buyNow ||
                                        canCancel(r.offer) ||
                                        canResume(r.offer)) &&
                                        canPurchase && (
                                            <div className="flex flex-wrap gap-2 pt-1">
                                                {trial !== null && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={pending}
                                                        onClick={() =>
                                                            tryIt(r.key)
                                                        }
                                                        data-testid="offer-trial"
                                                    >
                                                        <Sparkles />
                                                        {t(
                                                            'market.offer.startTrial',
                                                            { days: trial },
                                                        )}
                                                    </Button>
                                                )}
                                                {buyNow && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={pending}
                                                        onClick={() =>
                                                            buy([r.key])
                                                        }
                                                    >
                                                        <CreditCard />
                                                        {t('market.offer.buy')}
                                                    </Button>
                                                )}
                                                {(canCancel(r.offer) ||
                                                    canResume(r.offer)) && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        disabled={pending}
                                                        onClick={() =>
                                                            setCancel(
                                                                r.key,
                                                                canCancel(
                                                                    r.offer,
                                                                ),
                                                            )
                                                        }
                                                        data-testid={
                                                            canCancel(r.offer)
                                                                ? 'offer-cancel'
                                                                : 'offer-resume'
                                                        }
                                                    >
                                                        {t(
                                                            canCancel(r.offer)
                                                                ? 'market.offer.cancel'
                                                                : 'market.offer.resume',
                                                        )}
                                                    </Button>
                                                )}
                                            </div>
                                        )}
                                </div>
                                {r.installed && r.key !== main.key && (
                                    <UninstallButton
                                        extensionKey={r.key}
                                        name={r.name}
                                        compact
                                        onRemoved={() => router.refresh()}
                                    />
                                )}
                            </li>
                        );
                    })}
                </ul>
                <div
                    data-bottom-bar={selected.size > 0 || undefined}
                    className={cn(
                        'flex flex-wrap items-center gap-2',
                        // The list is long: the actions stay in sight.
                        selected.size > 0 &&
                            'sticky bottom-0 z-10 -mx-(--card-spacing) border-t bg-card px-(--card-spacing) py-3',
                    )}
                >
                    {toInstall.length > 0 && (
                        <Button
                            type="button"
                            disabled={pending || unread}
                            onClick={() => {
                                setAccepted(false);
                                setAsking(true);
                            }}
                            data-testid="package-install"
                        >
                            <Download />
                            {t('market.package.install', {
                                count: toInstall.length,
                            })}
                        </Button>
                    )}
                    {toBuy.length > 0 && (
                        <>
                            <Button
                                type="button"
                                variant={
                                    toInstall.length > 0 ? 'outline' : 'default'
                                }
                                disabled={pending}
                                onClick={() => buy(toBuy)}
                                data-testid="offer-buy"
                            >
                                {pending ? <Spinner /> : <CreditCard />}
                                {t('market.package.buy', {
                                    count: toBuy.length,
                                })}
                            </Button>
                            <span
                                className="font-semibold tabular-nums"
                                data-testid="offer-subtotal"
                            >
                                {[
                                    sum.month !== null &&
                                        t('market.offer.perMonth', {
                                            price:
                                                money(
                                                    sum.month,
                                                    sum.currency,
                                                    locale,
                                                ) ?? '',
                                        }),
                                    sum.once !== null &&
                                        t('market.offer.once', {
                                            price:
                                                money(
                                                    sum.once,
                                                    sum.currency,
                                                    locale,
                                                ) ?? '',
                                        }),
                                ]
                                    .filter(Boolean)
                                    .join(' + ')}
                            </span>
                        </>
                    )}
                    {installed.length > 0 && (
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="ml-auto"
                                    disabled={pending}
                                    data-testid="package-remove"
                                >
                                    <Trash2 />
                                    {t('market.package.remove')}
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>
                                        {t('market.package.removeTitle', {
                                            name: main.name,
                                        })}
                                    </AlertDialogTitle>
                                    <AlertDialogDescription>
                                        {t('market.package.removeHint')}
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <p className="text-sm font-medium">
                                    {labels(installed.map((r) => r.key))}
                                </p>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>
                                        {t('common.cancel')}
                                    </AlertDialogCancel>
                                    <AlertDialogAction
                                        variant="destructive"
                                        onClick={removeAll}
                                        data-testid="package-remove-confirm"
                                    >
                                        {t('market.uninstall.confirm')}
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                </div>
                {toBuy.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                        {t('market.offer.buyHint')}{' '}
                        <Link
                            href={BILLING_PAGE}
                            className="text-primary hover:underline"
                        >
                            {t('market.offer.billing')}
                        </Link>
                    </p>
                )}
            </CardContent>
            <Dialog open={asking} onOpenChange={setAsking}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('market.package.title')}</DialogTitle>
                        <DialogDescription>
                            {t('market.package.intro')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="max-h-[50vh] space-y-2 overflow-y-auto">
                        {toInstall.map((key) => (
                            <details
                                key={key}
                                className="rounded-lg border px-3 py-2 text-sm"
                            >
                                <summary className="cursor-pointer font-medium">
                                    {label(key)}
                                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                                        {t('market.detail.privacyVersion', {
                                            version:
                                                row(key)?.privacy?.version ??
                                                '',
                                        })}
                                    </span>
                                </summary>
                                <div className="mt-3 space-y-4">
                                    {row(key)?.privacy?.body}
                                </div>
                            </details>
                        ))}
                    </div>
                    <div className="flex items-start gap-3 rounded-lg border p-3">
                        <Checkbox
                            id="package-accept"
                            checked={accepted}
                            onCheckedChange={(v) => setAccepted(v === true)}
                            data-testid="package-accept"
                        />
                        <Label
                            htmlFor="package-accept"
                            className="text-sm leading-5 font-normal"
                        >
                            {t('market.package.accept')}
                        </Label>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setAsking(false)}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            onClick={install}
                            disabled={!accepted || pending}
                            data-testid="package-install-confirm"
                        >
                            {pending && <Spinner />}
                            {t('market.install.confirm')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card>
    );
}
