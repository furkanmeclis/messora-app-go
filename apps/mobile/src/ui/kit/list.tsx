import {
    FlashList,
    type FlashListProps,
    type ListRenderItem,
} from '@shopify/flash-list';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactElement, ReactNode } from 'react';
import {
    Platform,
    ScrollView,
    Text,
    View,
    type ScrollViewProps,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';

import { useBrandRefresh } from './brand-refresh';
import { CellSeparator } from './cell';
import { BackdropProvider } from './page';
import { GROUPED_BACKGROUND, useGroupedHeader } from './form';
import { RevealProvider, useRevealRoot } from './reveal';
import { StateView } from './states';
import { MAX_FONT_SCALE, systemType } from './type';

/** The parts of a TanStack query (plain or infinite) a list reads. */
export type ListQuery = {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    data?: unknown;
    isRefetching?: boolean;
    refetch: () => unknown;
    hasNextPage?: boolean;
    isFetchingNextPage?: boolean;
    fetchNextPage?: () => unknown;
};

/**
 * Room under a list or scroll view's last row: the floating tab bar on
 * iOS 26 and the home indicator. `contentInsetAdjustmentBehavior` covers
 * the bar itself on iOS; this adds a little air, and the safe area on
 * Android's edge-to-edge screens without tabs.
 */
export function useBottomSpace(extra = 24): number {
    const insets = useSafeAreaInsets();
    return insets.bottom + extra;
}

/**
 * A native-feeling list screen body on FlashList: the native header's
 * insets (large titles, search bars, the floating tab bar), pull to
 * refresh, the next page near the end, and the loading, error and empty
 * states (`StateView`). Rows are usually `Cell`s.
 *
 * ```tsx
 * <NativeList
 *   query={list}
 *   data={items}
 *   renderItem={({ item }) => <Cell title={item.name} … />}
 *   keyExtractor={(x) => x.id}
 *   empty={{ icon: Users, title: t('contacts.empty') }}
 * />
 * ```
 */
export function NativeList<T>({
    query,
    data,
    renderItem,
    keyExtractor,
    empty,
    header,
    separatorInset,
    extraData,
    testID,
    getItemType,
    numColumns,
    bottomExtra = 0,
    onScroll,
    ...rest
}: {
    query: ListQuery;
    data: readonly T[];
    renderItem: ListRenderItem<T>;
    keyExtractor: (item: T, index: number) => string;
    /** The empty state (with nothing loaded and no error). */
    empty: {
        icon?: LucideIcon;
        title: string;
        body?: string;
        action?: { label: string; icon?: LucideIcon; onPress: () => void };
    };
    /** Filters, banners and summaries above the rows. */
    header?: ReactElement | null;
    /** The separator's leading inset; `null` for none (grids). */
    separatorInset?: number | null;
    extraData?: unknown;
    testID?: string;
    getItemType?: FlashListProps<T>['getItemType'];
    numColumns?: number;
    /** Room under the last row for something floating (`FloatingBar`). */
    bottomExtra?: number;
} & Pick<
    FlashListProps<T>,
    'keyboardDismissMode' | 'onScroll' | 'stickyHeaderIndices'
>) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const bottom = useBottomSpace() + bottomExtra;
    const Separator =
        separatorInset === null
            ? undefined
            : () => <CellSeparator inset={separatorInset ?? spacing.lg} />;
    const refresh = useBrandRefresh({
        refreshing: Boolean(query.isRefetching && !query.isFetchingNextPage),
        onRefresh: () => void query.refetch(),
        onScroll,
    });
    return (
        <FlashList
            testID={testID}
            data={data}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            extraData={extraData}
            getItemType={getItemType}
            numColumns={numColumns}
            ListHeaderComponent={
                refresh.indicator ? (
                    <View>
                        {refresh.indicator}
                        {header}
                    </View>
                ) : (
                    header
                )
            }
            ItemSeparatorComponent={Separator}
            contentInsetAdjustmentBehavior="automatic"
            ListEmptyComponent={
                query.isError && !query.data ? (
                    <StateView
                        kind="error"
                        body={errorMessage(t, query.error)}
                        onRetry={() => void query.refetch()}
                    />
                ) : query.isPending ? (
                    <StateView kind="loading" />
                ) : (
                    <StateView kind="empty" {...empty} />
                )
            }
            ListFooterComponent={
                query.isFetchingNextPage ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            {
                                color: colors.textMuted,
                                textAlign: 'center',
                                padding: spacing.lg,
                            },
                        ]}
                    >
                        {t('states.loadMore')}
                    </Text>
                ) : (
                    <View style={{ height: bottom }} />
                )
            }
            onEndReachedThreshold={0.5}
            onEndReached={() => {
                if (query.hasNextPage && !query.isFetchingNextPage)
                    void query.fetchNextPage?.();
            }}
            refreshControl={refresh.refreshControl}
            {...refresh.scrollProps}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            {...rest}
        />
    );
}

/** Content wider than this is centred (tablets, iPad sidebars). */
export const READABLE_WIDTH = 820;

/**
 * A scrolling screen body for custom content (dashboards, charts, chat
 * transcripts drawn in React Native) under a native header: the header's
 * and tab bar's insets, room at the bottom, optional pull to refresh.
 */
export function ScrollBody({
    children,
    onRefresh,
    refreshing = false,
    padded = true,
    keyboard = false,
    grouped = false,
    contentContainerStyle,
    testID,
    onScroll,
    ...rest
}: {
    children: ReactNode;
    onRefresh?: () => void;
    refreshing?: boolean;
    /** Side and top padding (default on). */
    padded?: boolean;
    /** The page has text fields: the focused one stays over the keyboard. */
    keyboard?: boolean;
    /** iOS: cards on the grouped grey of a `Form`, bar included. */
    grouped?: boolean;
    testID?: string;
} & Pick<
    ScrollViewProps,
    'contentContainerStyle' | 'keyboardDismissMode' | 'onScroll'
>) {
    const { colors, spacing, scheme } = useTheme();
    const bottom = useBottomSpace();
    useGroupedHeader(grouped);
    const { scrollRef, innerRef, reveal } = useRevealRoot();
    const refresh = useBrandRefresh({ refreshing, onRefresh, onScroll });
    // The keyboard controller's view takes a scroll view's props and ref.
    const Scroll = (
        keyboard ? KeyboardAwareScrollView : ScrollView
    ) as typeof ScrollView;
    return (
        <Scroll
            ref={scrollRef}
            testID={testID}
            style={{
                flex: 1,
                backgroundColor:
                    grouped && Platform.OS === 'ios'
                        ? GROUPED_BACKGROUND[scheme]
                        : colors.background,
            }}
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
                padded
                    ? {
                          paddingHorizontal: spacing.lg,
                          paddingTop: spacing.md,
                      }
                    : null,
                { paddingBottom: bottom, flexGrow: 1 },
                contentContainerStyle,
            ]}
            refreshControl={refresh.refreshControl}
            {...refresh.scrollProps}
            {...rest}
        >
            {refresh.indicator}
            <BackdropProvider
                value={grouped && Platform.OS === 'ios' ? 'grouped' : 'plain'}
            >
                {padded ? (
                    <View
                        ref={innerRef}
                        collapsable={false}
                        style={{
                            width: '100%',
                            maxWidth: READABLE_WIDTH,
                            alignSelf: 'center',
                            gap: spacing.lg,
                        }}
                    >
                        <RevealProvider reveal={reveal}>
                            {children}
                        </RevealProvider>
                    </View>
                ) : (
                    children
                )}
            </BackdropProvider>
        </Scroll>
    );
}
