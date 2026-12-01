import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { useLayout } from '@/design/layout';
import { useLibraryAsset } from '@/features/library/api';
import { AssetDetail } from '@/features/library/asset-detail';
import { LibraryScreen } from '@/features/library/library-screen';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';

/** A library file: its own screen on phones, the split view on tablets. */
export default function LibraryAssetRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    const asset = useLibraryAsset(split ? undefined : id);
    if (split) return <LibraryScreen initialId={id} />;
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/library');
    return (
        <ModuleGate module="library">
            <Stack.Screen
                options={{ title: asset.data?.name ?? t('library.title') }}
            />
            <AssetDetail id={id} onDeleted={back} />
        </ModuleGate>
    );
}
