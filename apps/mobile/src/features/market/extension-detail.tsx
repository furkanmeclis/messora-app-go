import { RNHostView } from '@expo/ui';
import { Download, Languages, RotateCcw, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { isLocale, localeNames, locales, type Locale } from '@/i18n/config';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Form,
    FormItem,
    FormNotice,
    FormPicker,
    FormSection,
    FormSwitch,
    MAX_FONT_SCALE,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';
import { MarkdownView } from '@/ui/markdown';

import {
    byKind,
    needsRestore,
    useExtension,
    useInstallExtension,
    usePackageMembers,
    type ExtensionDetail,
} from './api';
import { useExtensionConnections } from './connections';
import {
    InstalledItems,
    languageName,
    useRestore,
    useUninstall,
} from './installed';
import { ExtensionIcon, OfferPill, PriceBadges, canInstall } from './parts';
import { ExtensionPreviews } from './previews';

/** One extension: what it is, its guide and privacy, install or remove. */
export function ExtensionDetailScreen({
    extensionKey,
}: {
    extensionKey: string | undefined;
}) {
    const { t } = useI18n();
    const q = useExtension(extensionKey);
    if (q.isPending) return <StateView kind="loading" />;
    if (!q.data)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, q.error)}
                onRetry={() => void q.refetch()}
            />
        );
    return <Loaded ext={q.data} />;
}

function Loaded({ ext }: { ext: ExtensionDetail }) {
    const { t, locale } = useI18n();
    const { colors } = useTheme();
    const toast = useToast();
    const install = useInstallExtension();
    const [accepted, setAccepted] = useState(false);
    const [contentLanguage, setContentLanguage] = useState<Locale>(
        isLocale(ext.workspace_language) ? ext.workspace_language : locale,
    );
    const p = ext.privacy;
    const members = usePackageMembers(ext.key);
    const inst = ext.installation;
    const uninstall = useUninstall({
        extensionKey: ext.key,
        name: ext.name,
        items: inst?.items ?? [],
        onRemoved: () => setAccepted(false),
    });
    const restore = useRestore(ext.key, inst?.language ?? contentLanguage);
    const stale = needsRestore(inst?.items ?? []);
    const spec = inst && ext.connection ? ext.connection : undefined;
    const connections = useExtensionConnections({
        extensionKey: ext.key,
        name: ext.name,
        spec,
    });

    const doInstall = () =>
        install.mutate(
            {
                key: ext.key,
                privacyVersion: p.version,
                ...(ext.items.length > 0 ? { contentLanguage } : {}),
            },
            {
                onSuccess: () =>
                    toast.show(
                        t('market.install.done', { name: ext.name }),
                        'success',
                    ),
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    return (
        <View style={{ flex: 1 }}>
            <Form testID="extension-detail">
                <FormSection>
                    <RNHostView matchContents={{ vertical: true }}>
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 14,
                                paddingVertical: 8,
                            }}
                        >
                            <ExtensionIcon svg={ext.icon_svg} size={64} />
                            <View style={{ flex: 1, gap: 4 }}>
                                <Text
                                    role="heading"
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.title,
                                        { color: colors.text },
                                    ]}
                                >
                                    {ext.name}
                                </Text>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {`${t(`market.kinds.${ext.kind}` as MessageKey)} · ${t('market.version', { version: ext.version })}${ext.free ? ` · ${t('market.free')}` : ''}`}
                                </Text>
                                {inst ? null : (
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            flexWrap: 'wrap',
                                            gap: 6,
                                        }}
                                    >
                                        <OfferPill
                                            testID="extension-offer"
                                            state={ext.offer.state}
                                        />
                                        <PriceBadges offer={ext.offer} />
                                    </View>
                                )}
                            </View>
                        </View>
                    </RNHostView>
                </FormSection>

                {inst ? (
                    <>
                        {inst.items.some(
                            (i) =>
                                i.kind === 'template_draft' ||
                                i.kind === 'automation',
                        ) ? (
                            <FormNotice
                                title={t('market.install.afterTitle')}
                                body={t('market.install.afterTemplates')}
                                tone="info"
                            />
                        ) : null}
                        {connections.sections}
                        <InstalledItems
                            extensionKey={ext.key}
                            items={inst.items}
                            language={inst.language}
                        />
                        <FormSection>
                            {inst.items.length > 0 ? (
                                <FormItem
                                    testID="extension-language"
                                    title={languageName(inst.language)}
                                    subtitle={t('market.install.language')}
                                    leading={
                                        <Languages
                                            color={colors.textMuted}
                                            size={20}
                                        />
                                    }
                                />
                            ) : null}
                            {stale.length > 0 ? (
                                <FormItem
                                    testID="extension-restore-all"
                                    title={t('market.restore.all')}
                                    leading={
                                        <RotateCcw
                                            color={colors.primary}
                                            size={20}
                                        />
                                    }
                                    tone="accent"
                                    onPress={
                                        restore.pending
                                            ? undefined
                                            : () => restore.confirm(stale, true)
                                    }
                                />
                            ) : null}
                            <FormItem
                                testID="extension-uninstall"
                                title={t('market.uninstall.button')}
                                leading={
                                    <Trash2 color={colors.danger} size={20} />
                                }
                                tone="destructive"
                                onPress={
                                    uninstall.pending
                                        ? undefined
                                        : uninstall.confirm
                                }
                            />
                        </FormSection>
                    </>
                ) : !canInstall(ext.offer.state) ? (
                    // Buying is a web-panel matter: plain text, no link or button.
                    <FormNotice
                        testID="extension-web-only"
                        title={
                            ext.offer.state === 'purchasable'
                                ? t('market.offer.webOnly')
                                : t('market.offer.hidden')
                        }
                        tone="info"
                    />
                ) : (
                    <>
                        {ext.items.length > 0 ? (
                            <FormSection
                                title={t('market.install.language')}
                                footer={t('market.install.languageHint')}
                            >
                                <FormPicker<Locale>
                                    testID="extension-content-language"
                                    label={t('market.install.language')}
                                    value={contentLanguage}
                                    options={locales.map((l) => ({
                                        value: l,
                                        label: localeNames[l],
                                    }))}
                                    onChange={setContentLanguage}
                                />
                            </FormSection>
                        ) : null}
                        <FormSection
                            title={t('market.install.button')}
                            footer={t('market.install.intro')}
                        >
                            <FormSwitch
                                testID="extension-accept-privacy"
                                label={t('market.install.accept', {
                                    version: p.version,
                                })}
                                value={accepted}
                                onValueChange={setAccepted}
                            />
                            <FormItem
                                testID="extension-install"
                                title={t('market.install.confirm')}
                                leading={
                                    <Download
                                        color={
                                            accepted
                                                ? colors.primary
                                                : colors.textMuted
                                        }
                                        size={20}
                                    />
                                }
                                tone={accepted ? 'accent' : 'default'}
                                onPress={
                                    accepted && !install.isPending
                                        ? doInstall
                                        : undefined
                                }
                            />
                        </FormSection>
                    </>
                )}

                <PrivacySection
                    title={t('market.detail.privacy')}
                    privacy={p}
                    name={ext.name}
                />
                {members.map((m) =>
                    m.privacy ? (
                        <PrivacySection
                            key={m.key}
                            testID={`member-privacy-${m.key}`}
                            title={t('market.detail.memberPrivacy', {
                                name: m.name,
                            })}
                            privacy={m.privacy}
                            name={m.name}
                        />
                    ) : null,
                )}

                {ext.items.length > 0 ? (
                    <FormSection
                        title={t('market.detail.adds')}
                        footer={t('market.detail.addsHint')}
                    >
                        {byKind(ext.items).map(([kind, list]) => (
                            <FormItem
                                key={kind}
                                title={list.map((i) => i.name).join(', ')}
                                subtitle={`${t(`market.items.${kind}` as MessageKey)} (${list.length})`}
                            />
                        ))}
                    </FormSection>
                ) : null}

                {ext.previews ? (
                    <ExtensionPreviews previews={ext.previews} />
                ) : null}

                <FormSection title={t('market.detail.guide')}>
                    <RNHostView matchContents={{ vertical: true }}>
                        <View style={{ paddingVertical: 4 }}>
                            <MarkdownView
                                source={ext.guide}
                                testID="extension-guide"
                            />
                        </View>
                    </RNHostView>
                </FormSection>
            </Form>
            {connections.sheets}
        </View>
    );
}

/**
 * A privacy declaration in short: role, flows, what is never done,
 * responsibility, version and sub-processor; the footer says installing
 * name accepts it. A package shows its members' too (spec §3.4).
 */
function PrivacySection({
    title,
    privacy: p,
    name,
    testID,
}: {
    title: string;
    privacy: ExtensionDetail['privacy'];
    name: string;
    testID?: string;
}) {
    const { t } = useI18n();
    return (
        <FormSection
            title={title}
            footer={t('market.detail.privacyAccept', { name })}
        >
            <FormItem
                testID={testID}
                title={p.role}
                subtitle={t('market.privacy.role')}
            />
            <FormItem
                title={
                    p.flows.length === 0
                        ? t('market.privacy.noFlows')
                        : p.flows.map((f) => f.purpose).join('\n')
                }
                subtitle={t('market.privacy.flows')}
            />
            {p.not_done.length > 0 ? (
                <FormItem
                    title={p.not_done.map((n) => `• ${n}`).join('\n')}
                    subtitle={t('market.privacy.notDone')}
                />
            ) : null}
            <FormItem
                title={p.responsibility}
                subtitle={t('market.privacy.responsibility')}
            />
            <FormItem
                title={t('market.detail.privacyVersion', {
                    version: p.version,
                })}
                subtitle={
                    p.subprocessor
                        ? t('market.privacy.subprocessor')
                        : t('market.privacy.noSubprocessor')
                }
            />
        </FormSection>
    );
}
