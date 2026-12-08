import { RNHostView } from '@expo/ui';
import { Download, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Form,
    FormItem,
    FormNotice,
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
    useExtension,
    useInstallExtension,
    useUninstallExtension,
    type ExtensionDetail,
    type UninstallResult,
} from './api';
import { useExtensionConnections } from './connections';
import { ExtensionIcon } from './parts';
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

function keptText(
    r: UninstallResult,
    t: ReturnType<typeof useI18n>['t'],
): string {
    if (r.kept.length === 0) return '';
    return [
        t('market.uninstall.keptTitle'),
        ...r.kept.map(
            (k) =>
                `• ${k.item.name}: ${t(`market.uninstall.reasons.${k.reason}` as MessageKey)}`,
        ),
    ].join('\n');
}

function Loaded({ ext }: { ext: ExtensionDetail }) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const toast = useToast();
    const install = useInstallExtension();
    const uninstall = useUninstallExtension();
    const [accepted, setAccepted] = useState(false);
    const p = ext.privacy;
    const inst = ext.installation;
    const spec = inst && ext.connection ? ext.connection : undefined;
    const connections = useExtensionConnections({
        extensionKey: ext.key,
        name: ext.name,
        spec,
    });

    const doInstall = () =>
        install.mutate(
            { key: ext.key, privacyVersion: p.version },
            {
                onSuccess: () =>
                    toast.show(
                        t('market.install.done', { name: ext.name }),
                        'success',
                    ),
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    const doUninstall = () =>
        Alert.alert(
            t('market.uninstall.title', { name: ext.name }),
            t('market.uninstall.description'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('market.uninstall.confirm'),
                    style: 'destructive',
                    onPress: () =>
                        uninstall.mutate(ext.key, {
                            onSuccess: (r) => {
                                setAccepted(false);
                                const kept = keptText(r, t);
                                if (kept)
                                    Alert.alert(
                                        t('market.uninstall.done', {
                                            name: ext.name,
                                        }),
                                        kept,
                                    );
                                else
                                    toast.show(
                                        t('market.uninstall.done', {
                                            name: ext.name,
                                        }),
                                        'success',
                                    );
                            },
                            onError: (err) =>
                                toast.show(errorMessage(t, err), 'error'),
                        }),
                },
            ],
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
                        {byKind(inst.items).map(([kind, list]) => (
                            <FormSection
                                key={kind}
                                title={t(`market.items.${kind}` as MessageKey)}
                            >
                                {list.map((it) => (
                                    <FormItem
                                        key={it.key}
                                        title={it.name}
                                        subtitle={
                                            !it.exists
                                                ? t('market.install.missing')
                                                : !it.created
                                                  ? t('market.install.reused')
                                                  : undefined
                                        }
                                    />
                                ))}
                            </FormSection>
                        ))}
                        <FormSection>
                            <FormItem
                                testID="extension-uninstall"
                                title={t('market.uninstall.button')}
                                leading={
                                    <Trash2 color={colors.danger} size={20} />
                                }
                                tone="destructive"
                                onPress={
                                    uninstall.isPending
                                        ? undefined
                                        : doUninstall
                                }
                            />
                        </FormSection>
                    </>
                ) : (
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
                )}

                <FormSection title={t('market.detail.privacy')}>
                    <FormItem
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
