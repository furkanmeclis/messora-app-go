'use client';

import * as React from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useMoney } from '@/components/billing';
import { notify } from '@/components/notify';
import { Markdown } from '@/components/support/markdown';
import { Button } from '@/components/ui/button';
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
import { useLocale, useT } from '@/i18n/client';
import { fromMinor, taxLabel, toMinor } from '@/lib/billing';
import type { Schemas } from '@/lib/types';
import {
    prepareOrderAction,
    type OrderToConfirm,
} from './order-consent-actions';

type Request = Schemas['BillingOrderPreviewRequest'];
/** What the order sends: the consent, or nothing when it was given already. */
export type OrderConsent = { consent?: Schemas['ContractConsent'] };
type Doc = 'pre_information' | 'distance_sales';

const OrderConsentContext = React.createContext<
    ((orders: Request[]) => Promise<OrderConsent | null>) | null
>(null);

/**
 * The last step of every order (docs/BILLING.md "Contract consent"): what
 * is ordered, the pre-information form and the distance sales agreement,
 * and the box that accepts them, never ticked beforehand. The order button
 * works only once it is ticked.
 */
export function OrderConsentProvider({
    children,
}: {
    children: React.ReactNode;
}) {
    const [state, setState] = React.useState<{
        id: number;
        order: OrderToConfirm;
        contracts: Schemas['BillingContracts'];
        resolve: (c: OrderConsent | null) => void;
    } | null>(null);
    const count = React.useRef(0);
    const ask = React.useCallback(async (orders: Request[]) => {
        const r = await prepareOrderAction(orders);
        if (!r.ok) {
            notify(r);
            return null;
        }
        const { contracts } = r.data;
        if (!contracts) return {};
        return new Promise<OrderConsent | null>((resolve) => {
            // In its own task, like the confirm dialog: asked inside
            // startTransition the dialog would wait for its own answer.
            setTimeout(() =>
                setState({
                    id: ++count.current,
                    order: r.data,
                    contracts,
                    resolve,
                }),
            );
        });
    }, []);
    const close = (c: OrderConsent | null) => {
        state?.resolve(c);
        setState(null);
    };
    return (
        <OrderConsentContext.Provider value={ask}>
            {children}
            <Dialog open={!!state} onOpenChange={(o) => !o && close(null)}>
                {state && (
                    <ConsentForm
                        key={state.id}
                        orders={state.order.orders}
                        contracts={state.contracts}
                        onDone={close}
                    />
                )}
            </Dialog>
        </OrderConsentContext.Provider>
    );
}

/**
 * Shows the order and asks for the consent; null when the member does not
 * order (or the order is refused: the reason was shown).
 */
export function useOrderConsent() {
    const c = React.useContext(OrderConsentContext);
    if (!c) throw new Error('useOrderConsent outside OrderConsentProvider');
    return c;
}

function ConsentForm({
    orders,
    contracts,
    onDone,
}: {
    orders: Schemas['BillingOrder'][];
    contracts: Schemas['BillingContracts'];
    onDone: (c: OrderConsent | null) => void;
}) {
    const t = useT();
    const [accepted, setAccepted] = React.useState(false);
    const [immediate, setImmediate] = React.useState(false);
    const [reading, setReading] = React.useState<Doc | null>(null);
    const doc = reading ? contracts[reading] : null;
    const card = orders.every((o) => o.effect === 'card_payment');
    const link = (key: Doc) => (
        <button
            type="button"
            className="font-medium text-primary underline underline-offset-2"
            onClick={() => setReading(key)}
            data-testid={`contract-${key}`}
        >
            {contracts[key].title}
        </button>
    );
    return (
        <DialogContent
            className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"
            data-testid="order-consent"
        >
            {doc && (
                <>
                    <DialogHeader>
                        <DialogTitle>{doc.title}</DialogTitle>
                        <DialogDescription>
                            {t('billing.order.version', {
                                version: doc.version,
                            })}
                        </DialogDescription>
                    </DialogHeader>
                    <div
                        className="max-h-[60dvh] overflow-y-auto rounded-lg border p-4"
                        tabIndex={0}
                        role="region"
                        aria-label={doc.title}
                        data-testid="contract-text"
                    >
                        <Markdown text={doc.body} />
                    </div>
                    <DialogFooter className="sm:justify-between">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setReading(null)}
                            data-testid="contract-back"
                        >
                            <ArrowLeft />
                            {t('billing.order.back')}
                        </Button>
                        <Button asChild variant="ghost">
                            <a href={doc.url} target="_blank" rel="noopener">
                                <ExternalLink />
                                {t('billing.order.website')}
                            </a>
                        </Button>
                    </DialogFooter>
                </>
            )}
            {!doc && (
                <>
                    <DialogHeader>
                        <DialogTitle>{t('billing.order.title')}</DialogTitle>
                        <DialogDescription>
                            {t('billing.order.description')}
                        </DialogDescription>
                    </DialogHeader>
                    <Summary orders={orders} />
                    <div className="grid gap-3">
                        <div className="flex items-start gap-3">
                            <Checkbox
                                id="order-contracts"
                                className="mt-0.5"
                                checked={accepted}
                                onCheckedChange={(v) => setAccepted(v === true)}
                                data-testid="accept-contracts"
                            />
                            <div className="grid gap-1">
                                <Label
                                    htmlFor="order-contracts"
                                    className="leading-5"
                                >
                                    {t('billing.order.accept')}
                                </Label>
                                <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                                    {link('pre_information')}
                                    {link('distance_sales')}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <Checkbox
                                id="order-immediate"
                                className="mt-0.5"
                                checked={immediate}
                                onCheckedChange={(v) =>
                                    setImmediate(v === true)
                                }
                                data-testid="accept-immediate-start"
                            />
                            <Label
                                htmlFor="order-immediate"
                                className="leading-5 font-normal text-muted-foreground"
                            >
                                {t('billing.order.immediate')}
                            </Label>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onDone(null)}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            type="button"
                            disabled={!accepted}
                            onClick={() =>
                                onDone({
                                    consent: {
                                        accepted: true,
                                        distance_sales:
                                            contracts.distance_sales.sha256,
                                        pre_information:
                                            contracts.pre_information.sha256,
                                        immediate_start: immediate,
                                    },
                                })
                            }
                            data-testid="place-order"
                        >
                            {t(
                                card
                                    ? 'billing.order.pay'
                                    : 'billing.order.place',
                            )}
                        </Button>
                    </DialogFooter>
                </>
            )}
        </DialogContent>
    );
}

function Summary({ orders }: { orders: Schemas['BillingOrder'][] }) {
    const t = useT();
    const locale = useLocale();
    const money = useMoney();
    const first = orders[0];
    if (!first) return null;
    const sum = (key: 'net' | 'tax' | 'total') =>
        money(
            fromMinor(orders.reduce((n, o) => n + (toMinor(o[key]) ?? 0), 0)),
            first.currency,
        );
    const buyer = [
        first.buyer.name,
        first.buyer.tax_number,
        first.buyer.address,
        first.buyer.city,
    ].filter((v): v is string => typeof v === 'string' && v !== '');
    return (
        <div
            className="grid gap-3 rounded-lg border p-3"
            data-testid="order-summary"
        >
            <ul className="grid gap-2">
                {orders.flatMap((o, i) =>
                    o.lines.map((l, j) => (
                        <li
                            key={`${i}-${j}`}
                            className="flex items-baseline justify-between gap-3"
                        >
                            <span>
                                {l.descriptions?.[locale] ??
                                    (locale === 'tr'
                                        ? l.description_tr
                                        : l.description_en)}
                            </span>
                            <span className="shrink-0 tabular-nums">
                                {money(l.net, o.currency)}
                            </span>
                        </li>
                    )),
                )}
            </ul>
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t pt-3 tabular-nums">
                {toMinor(first.tax) !== 0 && (
                    <>
                        <dt className="text-muted-foreground">
                            {t('billing.proforma.net')}
                        </dt>
                        <dd className="text-right">{sum('net')}</dd>
                        <dt className="text-muted-foreground">
                            {t('billing.proforma.vat', {
                                tax: taxLabel(first.tax_name, locale),
                                rate: first.tax_rate_percent,
                            })}
                        </dt>
                        <dd className="text-right">{sum('tax')}</dd>
                    </>
                )}
                <dt className="font-semibold">{t('billing.proforma.total')}</dt>
                <dd className="text-right font-semibold">{sum('total')}</dd>
            </dl>
            {(['scheduled', 'pending'] as const).map(
                (e) =>
                    orders.some((o) => o.effect === e) && (
                        <p key={e} className="text-xs text-muted-foreground">
                            {t(`billing.order.${e}`)}
                        </p>
                    ),
            )}
            {buyer.length > 0 && (
                <p className="border-t pt-3 text-xs text-muted-foreground">
                    {t('billing.order.buyer')}: {buyer.join(' · ')}
                </p>
            )}
        </div>
    );
}
