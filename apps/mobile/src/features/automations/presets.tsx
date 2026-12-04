import { Library } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { useI18n } from '@/i18n/i18n';
import {
    GroupBox,
    NativeButton,
    ScrollBody,
    SheetIcon,
    StateView,
    useToast,
} from '@/ui/kit';

import { useInstallPreset, usePresets, type Automation } from './api';
import { triggerLabel } from './format';
import { triggerIcon } from './look';
import { Line, Pill } from './parts';
import { contentLocale } from '@/i18n/config';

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
    const { spacing } = useTheme();
    const toast = useToast();
    const me = useMe();
    const presets = usePresets();
    const install = useInstallPreset();
    const [done, setDone] = useState<Set<string>>(new Set());
    const lang = contentLocale(locale);
    if (presets.isPending) return <StateView kind="loading" />;
    if (presets.isError)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, presets.error)}
                onRetry={() => void presets.refetch()}
            />
        );
    if (presets.data.length === 0)
        return (
            <StateView
                kind="empty"
                icon={Library}
                title={t('automations.presets.empty')}
            />
        );
    const readOnly = planReadOnly(me.data);
    return (
        <ScrollBody
            testID="automation-presets"
            grouped
            refreshing={presets.isRefetching}
            onRefresh={() => void presets.refetch()}
        >
            <Line role="subhead" muted>
                {t('automations.presets.body')}
            </Line>
            {presets.data.map((p) => {
                const installed = done.has(p.key);
                return (
                    <GroupBox key={p.key} testID={`preset-${p.key}`}>
                        <View style={{ gap: spacing.sm }}>
                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: spacing.md,
                                }}
                            >
                                <SheetIcon
                                    icon={triggerIcon(p.trigger_type)}
                                    tone={p.requires_ai ? 'ai' : 'primary'}
                                />
                                <View style={{ flex: 1, gap: 2 }}>
                                    <Line role="headline">{p.title[lang]}</Line>
                                    <Line role="footnote" muted>
                                        {triggerLabel(t, p.trigger_type)}
                                    </Line>
                                </View>
                            </View>
                            <Line role="subhead" muted>
                                {p.description[lang]}
                            </Line>
                            {p.requires_ai || p.setup.length > 0 ? (
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        flexWrap: 'wrap',
                                        gap: spacing.xs,
                                    }}
                                >
                                    {p.requires_ai ? (
                                        <Pill
                                            tone="ai"
                                            label={t(
                                                'automations.presets.needsAi',
                                            )}
                                        />
                                    ) : null}
                                    {p.setup.length > 0 ? (
                                        <Pill
                                            tone="warning"
                                            label={t(
                                                'automations.presets.needsSetup',
                                            )}
                                        />
                                    ) : null}
                                </View>
                            ) : null}
                            {p.guidance ? (
                                <Line role="footnote" muted>
                                    {p.guidance[lang]}
                                </Line>
                            ) : null}
                            <NativeButton
                                testID={`preset-install-${p.key}`}
                                variant={installed ? 'text' : 'outlined'}
                                label={
                                    installed
                                        ? t(
                                              'automations.presets.installedShort',
                                          )
                                        : t('automations.presets.install')
                                }
                                disabled={installed || readOnly}
                                loading={
                                    install.isPending &&
                                    install.variables?.key === p.key
                                }
                                style={{ alignSelf: 'flex-start' }}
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
                                                        { name: a.name },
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
                    </GroupBox>
                );
            })}
        </ScrollBody>
    );
}
