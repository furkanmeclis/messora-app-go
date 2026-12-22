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

import { useExtensions, useInstalledExtensions } from './api';
import { languageName } from './installed';
import { ExtensionIcon, OfferPill, offerPrice, offerTrial } from './parts';

/**
 * The market (extensions.manage): every extension live for the workspace,
 * then the installed ones. A tap opens the extension.
 */
export function MarketScreen() {
    const { t, intl } = useI18n();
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
                            <FormItem
                                key={e.key}
                                testID={`extension-${e.key}`}
                                title={e.name}
                                subtitle={[
                                    t(`market.kinds.${e.kind}` as MessageKey),
                                    ...(e.installed
                                        ? []
                                        : [
                                              offerPrice(e.offer, t, intl),
                                              offerTrial(e.offer, t),
                                          ]),
                                    e.summary,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                leading={<ExtensionIcon svg={e.icon_svg} />}
                                trailing={
                                    e.installed ? (
                                        <Pill
                                            label={t('market.installedBadge')}
                                            tone="success"
                                        />
                                    ) : (
                                        <OfferPill
                                            testID={`offer-${e.key}`}
                                            state={e.offer.state}
                                        />
                                    )
                                }
                                chevron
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
