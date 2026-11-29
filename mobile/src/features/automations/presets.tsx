import { Library } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { useI18n } from '@/i18n/i18n';
import {
    Badge,
    Button,
    EmptyState,
    ErrorState,
    LoadingState,
    Text,
    useToast,
} from '@/ui';

import { useInstallPreset, usePresets, type Automation } from './api';
import { triggerLabel } from './format';

/**
 * The automation library: ready-made automations, installed turned off.
 * Presets that need values (a template, an agent) are set up on the web.
 */
export function PresetList({
    onInstalled,
}: {
    onInstalled?: (a: Automation) => void;
}) {
    const { t, locale } = useI18n();
    const { colors, spacing, radius } = useTheme();
    const toast = useToast();
    const me = useMe();
    const presets = usePresets();
    const install = useInstallPreset();
    const [done, setDone] = useState<Set<string>>(new Set());
    const lang = locale === 'tr' ? 'tr' : 'en';
    if (presets.isPending) return <LoadingState />;
    if (presets.isError)
        return (
            <ErrorState
                body={errorMessage(t, presets.error)}
                onRetry={() => void presets.refetch()}
            />
        );
    if (presets.data.length === 0)
        return (
            <EmptyState icon={Library} title={t('automations.presets.empty')} />
        );
    const readOnly = planReadOnly(me.data);
    return (
        <View testID="automation-presets" style={{ gap: spacing.md }}>
            <Text color="textMuted">{t('automations.presets.body')}</Text>
            {presets.data.map((p) => {
                const title = p.title[lang];
                const installed = done.has(p.key);
                return (
                    <View
                        key={p.key}
                        testID={`preset-${p.key}`}
                        style={{
                            padding: spacing.md,
                            gap: spacing.xs,
                            borderRadius: radius.xl,
                            borderWidth: 1,
                            borderColor: colors.border,
                            backgroundColor: colors.surface,
                        }}
                    >
                        <Text variant="bodyStrong">{title}</Text>
                        <Text color="textMuted">{p.description[lang]}</Text>
                        <View
                            style={{
                                flexDirection: 'row',
                                flexWrap: 'wrap',
                                gap: spacing.xs,
                            }}
                        >
                            <Badge
                                tone="neutral"
                                label={triggerLabel(t, p.trigger_type)}
                            />
                            {p.requires_ai ? (
                                <Badge
                                    tone="ai"
                                    label={t('automations.presets.needsAi')}
                                />
                            ) : null}
                            {p.setup.length > 0 ? (
                                <Badge
                                    tone="warning"
                                    label={t('automations.presets.needsSetup')}
                                />
                            ) : null}
                        </View>
                        {p.guidance ? (
                            <Text variant="caption" color="textMuted">
                                {p.guidance[lang]}
                            </Text>
                        ) : null}
                        <Button
                            testID={`preset-install-${p.key}`}
                            variant={installed ? 'ghost' : 'secondary'}
                            label={
                                installed
                                    ? t('automations.presets.installedShort')
                                    : t('automations.presets.install')
                            }
                            disabled={installed || readOnly}
                            loading={
                                install.isPending &&
                                install.variables?.key === p.key
                            }
                            onPress={() =>
                                install.mutate(
                                    { key: p.key, lang },
                                    {
                                        onSuccess: (a) => {
                                            setDone((s) =>
                                                new Set(s).add(p.key),
                                            );
                                            toast.show(
                                                t(
                                                    'automations.presets.installed',
                                                    {
                                                        name: a.name,
                                                    },
                                                ),
                                                'success',
                                            );
                                            onInstalled?.(a);
                                        },
                                        onError: (err) =>
                                            toast.show(
                                                errorMessage(t, err),
                                                'error',
                                            ),
                                    },
                                )
                            }
                        />
                    </View>
                );
            })}
        </View>
    );
}
