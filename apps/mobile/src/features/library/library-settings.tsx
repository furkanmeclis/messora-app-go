import { RNHostView } from '@expo/ui';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { formatBytes } from '@/features/inbox/media';
import { useI18n, useT } from '@/i18n/i18n';
import { StackedBar } from '@/ui/charts';
import {
    Form,
    FormItem,
    FormSection,
    FormSwitch,
    StateView,
    useToast,
} from '@/ui/kit';

import { useLibrary, useUpdateLibrarySettings } from './api';

/** The share of the plan's storage in use (0–1), or null when unlimited. */
export function storageShare(used: number, limit: number | null | undefined) {
    if (!limit || limit <= 0) return null;
    return Math.min(1, Math.max(0, used / limit));
}

/**
 * What the library stores and the workspace's storage against the plan
 * (numbers only, no upgrade), and the sharing default for new uploads,
 * as a native grouped list.
 */
export function LibrarySettingsView() {
    const t = useT();
    const { intl } = useI18n();
    const toast = useToast();
    const can = useCan();
    const q = useLibrary();
    const update = useUpdateLibrarySettings();
    if (q.isPending) return <StateView kind="loading" />;
    if (q.isError || !q.data)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, q.error)}
                onRetry={() => void q.refetch()}
            />
        );
    const s = q.data;
    const share = storageShare(s.storage_used, s.storage_limit);
    const full = share !== null && share >= 0.9;
    return (
        <Form testID="library-settings">
            <FormSection
                title={t('library.storage')}
                footer={full ? t('library.storageNearlyFull') : undefined}
            >
                <FormItem
                    title={t('library.files')}
                    trailing={new Intl.NumberFormat(intl).format(s.assets)}
                />
                <FormItem
                    title={t('library.libraryBytes')}
                    trailing={formatBytes(s.library_bytes, intl) || '0 B'}
                />
                <FormItem
                    testID="library-storage-used"
                    title={t('library.storageUsed')}
                    subtitle={
                        s.storage_limit
                            ? t('library.storageOf', {
                                  limit: formatBytes(s.storage_limit, intl),
                              })
                            : t('library.unlimited')
                    }
                    trailing={formatBytes(s.storage_used, intl) || '0 B'}
                    tone={full ? 'destructive' : 'default'}
                />
                {share !== null ? (
                    <RNHostView matchContents>
                        <View style={{ paddingVertical: 8 }}>
                            <StackedBar
                                label={t('library.storageUsed')}
                                total={s.storage_limit ?? undefined}
                                segments={[
                                    {
                                        label: t('library.storageUsed'),
                                        value: s.storage_used,
                                        tone: full ? 'danger' : 'primary',
                                    },
                                ]}
                            />
                        </View>
                    </RNHostView>
                ) : null}
            </FormSection>
            <FormSection
                title={t('library.settings')}
                footer={
                    can('library.manage')
                        ? t('library.shareByDefaultHint')
                        : t('library.manageOnly')
                }
            >
                <FormSwitch
                    testID="library-share-default"
                    label={t('library.shareByDefault')}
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
            </FormSection>
        </Form>
    );
}
