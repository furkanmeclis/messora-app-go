import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatBytes } from '@/features/inbox/media';
import { useI18n, useT } from '@/i18n/i18n';
import {
    ErrorState,
    Kpi,
    KpiGrid,
    LoadingState,
    Section,
    StackedBar,
    SwitchRow,
    Text,
    useToast,
} from '@/ui';

import { useLibrary, useUpdateLibrarySettings } from './api';

/** The share of the plan's storage in use (0–1), or null when unlimited. */
export function storageShare(used: number, limit: number | null | undefined) {
    if (!limit || limit <= 0) return null;
    return Math.min(1, Math.max(0, used / limit));
}

/**
 * What the library stores and the workspace's storage against the plan
 * (numbers only, no upgrade), and the sharing default for new uploads.
 */
export function LibrarySettingsView() {
    const t = useT();
    const { intl } = useI18n();
    const toast = useToast();
    const can = useCan();
    const { spacing } = useTheme();
    const q = useLibrary();
    const update = useUpdateLibrarySettings();
    if (q.isPending) return <LoadingState />;
    if (q.isError || !q.data)
        return (
            <ErrorState
                body={errorMessage(t, q.error)}
                onRetry={() => void q.refetch()}
            />
        );
    const s = q.data;
    const share = storageShare(s.storage_used, s.storage_limit);
    return (
        <View testID="library-settings" style={{ paddingBottom: spacing.xl }}>
            <View style={{ padding: spacing.lg, gap: spacing.md }}>
                <KpiGrid>
                    <Kpi
                        label={t('library.files')}
                        value={new Intl.NumberFormat(intl).format(s.assets)}
                    />
                    <Kpi
                        label={t('library.libraryBytes')}
                        value={formatBytes(s.library_bytes, intl) || '0 B'}
                    />
                    <Kpi
                        label={t('library.storageUsed')}
                        value={formatBytes(s.storage_used, intl) || '0 B'}
                        hint={
                            s.storage_limit
                                ? t('library.storageOf', {
                                      limit: formatBytes(s.storage_limit, intl),
                                  })
                                : t('library.unlimited')
                        }
                        tone={
                            share !== null && share >= 0.9 ? 'danger' : 'text'
                        }
                    />
                </KpiGrid>
                {share !== null ? (
                    <StackedBar
                        label={t('library.storageUsed')}
                        total={s.storage_limit ?? undefined}
                        segments={[
                            {
                                label: t('library.storageUsed'),
                                value: s.storage_used,
                                tone: share >= 0.9 ? 'danger' : 'primary',
                            },
                        ]}
                    />
                ) : null}
                {share !== null && share >= 0.9 ? (
                    <Text variant="caption" color="textMuted">
                        {t('library.storageNearlyFull')}
                    </Text>
                ) : null}
            </View>
            <Section title={t('library.settings')}>
                <SwitchRow
                    testID="library-share-default"
                    title={t('library.shareByDefault')}
                    subtitle={
                        can('library.manage')
                            ? t('library.shareByDefaultHint')
                            : t('library.manageOnly')
                    }
                    value={s.settings.share_by_default}
                    disabled={!can('library.manage') || update.isPending}
                    onValueChange={(v) =>
                        update.mutate(
                            { share_by_default: v },
                            {
                                onSuccess: () =>
                                    toast.show(t('common.saved'), 'success'),
                                onError: (err) =>
                                    toast.show(errorMessage(t, err), 'error'),
                            },
                        )
                    }
                />
            </Section>
        </View>
    );
}
