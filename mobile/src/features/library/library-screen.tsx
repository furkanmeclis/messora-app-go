import { useRouter } from 'expo-router';
import { Settings2, Upload } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { IconButton, OfflineBanner, Screen, SplitView } from '@/ui';

import { AssetDetail, NoAssetSelected } from './asset-detail';
import { LibraryGrid } from './library-grid';
import { UploadSheet } from './upload-sheet';

/**
 * The media library. Phones show the grid and push a file's screen;
 * wide windows keep the grid and the selected file side by side.
 */
export function LibraryScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { split } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const [uploading, setUploading] = useState(false);
    return (
        <ModuleGate module="library">
            <Screen
                testID="library-screen"
                title={t('library.title')}
                scroll={false}
                actions={
                    <View style={{ flexDirection: 'row' }}>
                        {can('library.upload') ? (
                            <IconButton
                                testID="library-upload-open"
                                icon={Upload}
                                label={t('library.upload')}
                                tone="primary"
                                onPress={() => setUploading(true)}
                            />
                        ) : null}
                        <IconButton
                            testID="library-settings-open"
                            icon={Settings2}
                            label={t('library.settings')}
                            onPress={() =>
                                router.push('/library/settings' as never)
                            }
                        />
                    </View>
                }
            >
                <OfflineBanner />
                <View style={{ flex: 1 }}>
                    <SplitView
                        list={
                            <LibraryGrid
                                selectedId={split ? selected : undefined}
                                onSelect={(a) =>
                                    split
                                        ? setSelected(a.id)
                                        : router.push(
                                              `/library/${a.id}` as never,
                                          )
                                }
                            />
                        }
                        detail={
                            selected ? (
                                <AssetDetail
                                    key={selected}
                                    id={selected}
                                    onDeleted={() => setSelected(undefined)}
                                />
                            ) : (
                                <NoAssetSelected />
                            )
                        }
                    />
                </View>
                <UploadSheet
                    visible={uploading}
                    onClose={() => setUploading(false)}
                    onUploaded={(a) => {
                        if (split) setSelected(a.id);
                    }}
                />
            </Screen>
        </ModuleGate>
    );
}
