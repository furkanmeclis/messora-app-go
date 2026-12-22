'use client';

import Link from 'next/link';
import { useFormatDate } from '@/components/display-preferences';
import { ExtensionIcon } from '@/components/extension-icon';
import { useLocale, useT } from '@/i18n/client';
import { money, rightSource } from '@/lib/extension-offer';
import type { Schemas } from '@/lib/types';
import { Section } from '../section';

export type InstalledRow = {
    key: string;
    name: string;
    icon_svg: string;
    free: boolean;
    /** The catalogue's offer (absent: the extension left the catalogue). */
    offer?: Schemas['ExtensionOffer'];
};

/**
 * The installed extensions on the plan page: where each comes from (the
 * plan, a purchase, a trial, a code…), what it costs per renewal in the
 * workspace's currency, and when it renews or ends.
 */
export function ExtensionsSection({ rows }: { rows: InstalledRow[] }) {
    const t = useT();
    const locale = useLocale();
    const formatDate = useFormatDate();
    return (
        <Section
            title={t('market.offer.plan.title')}
            description={t('market.offer.plan.description')}
        >
            {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('market.offer.plan.empty')}
                </p>
            ) : (
                <div className="-mx-5 overflow-x-auto px-5">
                    <table
                        className="w-full min-w-[34rem] text-sm"
                        data-testid="plan-extensions"
                    >
                        <thead>
                            <tr className="border-b text-left text-muted-foreground">
                                <th className="py-2 pr-3 font-medium">
                                    {t('market.offer.plan.name')}
                                </th>
                                <th className="px-3 py-2 font-medium">
                                    {t('market.offer.plan.source')}
                                </th>
                                <th className="px-3 py-2 font-medium">
                                    {t('market.offer.plan.cost')}
                                </th>
                                <th className="py-2 pl-3 font-medium">
                                    {t('market.offer.plan.renewal')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => {
                                const r = row.offer?.right;
                                const source = rightSource(row.offer);
                                const cost =
                                    r?.price && r.currency
                                        ? money(r.price, r.currency, locale)
                                        : null;
                                let renewal = '—';
                                if (r?.state === 'pending')
                                    renewal = t('market.offer.pending');
                                else if (r && !r.ends_at)
                                    renewal = t('market.offer.permanent');
                                else if (r?.ends_at)
                                    renewal = t(
                                        r.source === 'purchase' &&
                                            r.model === 'subscription' &&
                                            !r.cancel_at_period_end
                                            ? 'market.offer.renews'
                                            : 'market.offer.ends',
                                        { date: formatDate(r.ends_at) },
                                    );
                                return (
                                    <tr
                                        key={row.key}
                                        className="border-b last:border-0"
                                        data-testid="plan-extension"
                                        data-extension-key={row.key}
                                        data-source={source}
                                    >
                                        <td className="py-2.5 pr-3">
                                            <Link
                                                href={`/market/${row.key}`}
                                                className="inline-flex items-center gap-2 font-medium hover:underline"
                                            >
                                                <ExtensionIcon
                                                    svg={row.icon_svg}
                                                    className="size-6 rounded-md"
                                                />
                                                {row.name}
                                            </Link>
                                        </td>
                                        <td className="px-3 py-2.5">
                                            {t(
                                                `market.offer.sources.${source}`,
                                            )}
                                        </td>
                                        <td className="px-3 py-2.5 tabular-nums">
                                            {cost ??
                                                (source === 'purchase'
                                                    ? '—'
                                                    : t(
                                                          'market.offer.plan.free',
                                                      ))}
                                        </td>
                                        <td className="py-2.5 pl-3 text-muted-foreground">
                                            {renewal}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
            <p className="mt-3 text-sm">
                <Link
                    href="/market?tab=installed"
                    className="text-primary hover:underline"
                >
                    {t('market.offer.plan.manage')}
                </Link>
            </p>
        </Section>
    );
}
