import { fold } from '@/i18n/text';
import { Gift, Plus, SearchX, Trash2 } from 'lucide-react-native';
import { useMemo } from 'react';

import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { useTimeZone } from '@/ui/date';
import {
    Cell,
    ContextMenu,
    NativeList,
    SwipeCell,
    type MenuItem,
    type SwipeAction,
} from '@/ui/kit';

import { useOfferList } from './api';
import type { Offer } from './form';
import { canEnd, useOfferActions } from './offer-detail';
import { formatPeriod, OfferImage, OfferStatusBadge } from './parts';

export type OfferStatusFilter = Offer['status'] | 'all';

/** Whether an offer matches the search text and the status filter. */
export function matchesOffer(
    o: Offer,
    q: string,
    status: OfferStatusFilter,
): boolean {
    if (status !== 'all' && o.status !== status) return false;
    const needle = fold(q.trim());
    if (!needle) return true;
    return fold(
        [o.title, o.discount_text, o.product, o.coupon_code ?? ''].join(' '),
    ).includes(needle);
}

const CELL_INSET_OFFER = 16 + 52 + 12;

/**
 * Every offer, latest end first, with its status and period: pull to
 * refresh, a search and status filter from the screen, a long-press menu
 * and a swipe to delete.
 */
export function OfferList({
    selectedId,
    onSelect,
    query = '',
    status = 'all',
    header,
    onCreate,
}: {
    selectedId?: string;
    onSelect: (o: Offer) => void;
    query?: string;
    status?: OfferStatusFilter;
    header?: React.ReactElement | null;
    /** A new offer, when the role may. */
    onCreate?: () => void;
}) {
    const { t, intl } = useI18n();
    const tz = useTimeZone();
    const { colors } = useTheme();
    const can = useCan();
    const manage = can('templates.manage');
    const actions = useOfferActions();
    const list = useOfferList();
    const items = useMemo(
        () => (list.data ?? []).filter((o) => matchesOffer(o, query, status)),
        [list.data, query, status],
    );
    const filtered = Boolean(query.trim()) || status !== 'all';
    const create = onCreate && {
        label: t('offers.new'),
        icon: Plus,
        onPress: onCreate,
    };

    return (
        <NativeList
            testID="offers-list"
            query={list}
            data={items}
            extraData={selectedId}
            keyExtractor={(o) => o.id}
            header={header}
            separatorInset={CELL_INSET_OFFER}
            empty={
                filtered
                    ? { icon: SearchX, title: t('offers.noResults') }
                    : {
                          icon: Gift,
                          title: t('offers.empty'),
                          body: t('offers.emptyHint'),
                          action: create,
                      }
            }
            renderItem={({ item }) => {
                const period = t(
                    'offers.period',
                    formatPeriod(item, intl, tz.zone),
                );
                const menu: MenuItem[] = [
                    { id: 'open', title: t('common.open'), icon: 'gift' },
                    {
                        id: 'edit',
                        title: t('offers.edit'),
                        icon: 'pencil',
                        hidden: !manage,
                    },
                    {
                        id: 'end',
                        title: t('offers.end'),
                        icon: 'stop.circle',
                        hidden: !manage || !canEnd(item),
                        destructive: true,
                    },
                    {
                        id: 'delete',
                        title: t('offers.delete'),
                        icon: 'trash',
                        hidden: !manage,
                        destructive: true,
                    },
                ];
                const trailing: SwipeAction[] = manage
                    ? [
                          {
                              key: 'delete',
                              label: t('offers.delete'),
                              icon: Trash2,
                              color: colors.danger,
                              onPress: () => void actions.remove(item),
                          },
                      ]
                    : [];
                const run = (id: string) => {
                    if (id === 'open') onSelect(item);
                    else if (id === 'edit') actions.edit(item);
                    else if (id === 'end') void actions.end(item);
                    else if (id === 'delete') void actions.remove(item);
                };
                return (
                    <SwipeCell trailing={trailing}>
                        <ContextMenu
                            items={menu}
                            onSelect={run}
                            title={item.title}
                        >
                            {({ onLongPress }) => (
                                <Cell
                                    testID={`offer-row-${item.id}`}
                                    leading={
                                        <OfferImage
                                            assetId={item.image_asset_id}
                                            url={item.image_url}
                                            size={52}
                                        />
                                    }
                                    title={item.title}
                                    subtitle={[item.discount_text, period]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    accessories={
                                        <OfferStatusBadge
                                            status={item.status}
                                        />
                                    }
                                    selected={item.id === selectedId}
                                    onPress={() => onSelect(item)}
                                    onLongPress={onLongPress}
                                    accessibilityLabel={[
                                        item.title,
                                        item.discount_text,
                                        t(`offers.statuses.${item.status}`),
                                        period,
                                    ]
                                        .filter(Boolean)
                                        .join(', ')}
                                    accessibilityActions={trailing.map((x) => ({
                                        name: x.key,
                                        label: x.label,
                                    }))}
                                    onAccessibilityAction={(e) =>
                                        trailing
                                            .find(
                                                (x) =>
                                                    x.key ===
                                                    e.nativeEvent.actionName,
                                            )
                                            ?.onPress()
                                    }
                                />
                            )}
                        </ContextMenu>
                    </SwipeCell>
                );
            }}
        />
    );
}
