import { useLocalSearchParams, useRouter } from 'expo-router';

import { useLayout } from '@/design/layout';
import { AssetDetail } from '@/features/library/asset-detail';
import { LibraryScreen } from '@/features/library/library-screen';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner, Screen } from '@/ui';

/** A library file: its own screen on phones, the split view on tablets. */
export default function LibraryAssetRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    if (split) return <LibraryScreen initialId={id} />;
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/library');
    return (
        <ModuleGate module="library">
            <Screen title={t('library.title')} onBack={back} scroll={false}>
                <OfflineBanner />
                <AssetDetail id={id} onDeleted={back} />
            </Screen>
        </ModuleGate>
    );
}
