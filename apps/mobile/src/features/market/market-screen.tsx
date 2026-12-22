import { Stack, useRouter } from 'expo-router';

import { errorMessage } from '@/api/error-message';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Form,
    FormItem,
    FormSection,
    Pill,
    StateView,
    hasLargeTitle,
} from '@/ui/kit';

import {
    shelfOf,
    useExtensions,
    useInstalledExtensions,
    type Extension,
} from './api';
import { languageName } from './installed';
import { ExtensionIcon, OfferPill, offerPrice, offerTrial } from './parts';

/**
 * The market (extensions.manage): every extension live for the workspace,
 * then the installed ones. A tap opens the extension.
 */
export function MarketScreen() {
    const { t } = useI18n();
    const router = useRouter();
    const list = useExtensions();
    const installed = useInstalledExtensions();
    const open = (key: string) =>
        router.push({ pathname: '/market/[key]', params: { key } } as never);

    let body;
    if (list.isPending) body = <StateView kind="loading" />;
    else if (!list.data)
        body = (
            <StateView
                kind="error"
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        );
    else
        body = (
            <Form testID="market-screen">
                <FormSection
                    title={t('market.tabs.catalogue')}
                    footer={t('market.description')}
                >
                    {list.data.length === 0 ? (
                        <FormItem title={t('market.empty')} />
                    ) : (
                        list.data.map((e) => (
                            <CatalogueItem
                                key={e.key}
                                e={e}
                                onPress={() => open(e.key)}
                            />
                        ))
                    )}
                </FormSection>
                <FormSection title={t('market.tabs.installed')}>
                    {(installed.data ?? []).length === 0 ? (
                        <FormItem title={t('market.installedEmpty')} />
                    ) : (
                        installed.data!.map((i) => (
                            <FormItem
                                key={i.key}
                                testID={`installed-${i.key}`}
                                title={i.name}
                                subtitle={
                                    i.items.length > 0
                                        ? `${t('market.version', { version: i.version })} · ${languageName(i.language)}`
                                        : t('market.version', {
                                              version: i.version,
                                          })
                                }
                                leading={<ExtensionIcon svg={i.icon_svg} />}
                                chevron
                                onPress={() => open(i.key)}
                            />
                        ))
                    )}
                </FormSection>
            </Form>
        );

    return (
        <>
            <Stack.Screen
                options={{
                    title: t('market.title'),
                    headerLargeTitle: hasLargeTitle(t('market.title')),
                }}
            />
            {body}
        </>
    );
}

/** One extension of the catalogue: name, kind, offer and summary. */
function CatalogueItem({ e, onPress }: { e: Extension; onPress: () => void }) {
    const { t, intl } = useI18n();
    return (
        <FormItem
            testID={`extension-${e.key}`}
            title={e.name}
            subtitle={[
                t(`market.kinds.${e.kind}` as MessageKey),
                ...(e.installed
                    ? []
                    : [offerPrice(e.offer, t, intl), offerTrial(e.offer, t)]),
                e.summary,
            ]
                .filter(Boolean)
                .join(' · ')}
            leading={<ExtensionIcon svg={e.icon_svg} />}
            trailing={
                e.installed ? (
                    <Pill label={t('market.installedBadge')} tone="success" />
                ) : (
                    <OfferPill
                        testID={`offer-${e.key}`}
                        state={e.offer.state}
                    />
                )
            }
            chevron
            onPress={onPress}
        />
    );
}

/**
 * A shelf of the Market: the extensions of one category (e.g. the ready
 * automations), each opening its Market page, where it is installed as in
 * the Market (privacy declaration, content language).
 */
export function MarketShelf({
    category,
    footer,
    empty,
    testID,
}: {
    category: string;
    footer?: string;
    empty: string;
    testID?: string;
}) {
    const { t } = useI18n();
    const router = useRouter();
    const list = useExtensions();
    if (list.isPending) return <StateView kind="loading" />;
    if (!list.data)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        );
    const shelf = shelfOf(list.data, category);
    return (
        <Form testID={testID}>
            <FormSection footer={footer}>
                {shelf.length === 0 ? (
                    <FormItem testID="shelf-empty" title={empty} />
                ) : (
                    shelf.map((e) => (
                        <CatalogueItem
                            key={e.key}
                            e={e}
                            onPress={() =>
                                router.push({
                                    pathname: '/market/[key]',
                                    params: { key: e.key },
                                } as never)
                            }
                        />
                    ))
                )}
            </FormSection>
        </Form>
    );
}
