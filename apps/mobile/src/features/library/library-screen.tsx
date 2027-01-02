import { Stack, useRouter } from 'expo-router';
import { Settings2, Upload } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import {
    ActionMenu,
    HeaderButton,
    searchBarOptions,
    hasLargeTitle,
} from '@/ui/kit';

import type { LocalFile } from './api';
import { AssetDetail, NoAssetSelected } from './asset-detail';
import { LibraryGrid } from './library-grid';
import type { FileSource } from './pick-file';
import { UploadSheet, usePickFile } from './upload-sheet';

/**
 * The media library: a native large title with a search bar, "add a file"
 * (a menu of camera, photos and files, then the upload sheet) and the
 * settings. Phones push a file's screen; wide windows keep the grid and
 * the selected file side by side.
 */
export function LibraryScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { colors } = useTheme();
    const { split, listWidth } = useLayout();
    const pickFile = usePickFile();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const [uploading, setUploading] = useState(false);
    const [file, setFile] = useState<LocalFile | null>(null);
    const [q, setQ] = useState('');
    const query = useDebounced(q, 350);

    const startUpload = async (source: FileSource) => {
        const f = await pickFile(source);
        if (!f) return;
        setFile(f);
        setUploading(true);
    };

    const grid = (
        <LibraryGrid
            selectedId={split ? selected : undefined}
            query={query}
            onUpload={
                can('library.upload') ? () => setUploading(true) : undefined
            }
            onSelect={(a) =>
                split
                    ? setSelected(a.id)
                    : router.push(`/library/${a.id}` as never)
            }
        />
    );

    return (
        <ModuleGate module="library">
            <View testID="library-screen" style={{ flex: 1 }}>
                <Stack.Screen
                    options={{
                        title: t('library.title'),
                        headerLargeTitle: hasLargeTitle(t('library.title')),
                        headerSearchBarOptions: searchBarOptions({
                            placeholder: t('library.searchPlaceholder'),
                            onChange: setQ,
                        }),
                        headerRight: () => (
                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 4,
                                }}
                            >
                                {can('library.upload') ? (
                                    <ActionMenu
                                        testID="library-upload-open"
                                        label={t('library.upload')}
                                        title={t('library.uploadFrom')}
                                        items={[
                                            {
                                                id: 'camera',
                                                title: t('library.fromCamera'),
                                                icon: 'camera',
                                            },
                                            {
                                                id: 'photos',
                                                title: t('library.fromPhotos'),
                                                icon: 'photo.on.rectangle',
                                            },
                                            {
                                                id: 'files',
                                                title: t('library.fromFiles'),
                                                icon: 'folder',
                                            },
                                        ]}
                                        onSelect={(id) =>
                                            void startUpload(id as FileSource)
                                        }
                                    >
                                        <Upload
                                            color={colors.primary}
                                            size={22}
                                        />
                                    </ActionMenu>
                                ) : null}
                                <HeaderButton
                                    testID="library-settings-open"
                                    icon={Settings2}
                                    label={t('library.settings')}
                                    onPress={() =>
                                        router.push(
                                            '/library/settings' as never,
                                        )
                                    }
                                />
                            </View>
                        ),
                    }}
                />
                {split ? (
                    <View style={{ flex: 1, flexDirection: 'row' }}>
                        <View
                            testID="split-list"
                            style={{
                                width: listWidth,
                                borderRightWidth: 1,
                                borderRightColor: colors.border,
                            }}
                        >
                            {grid}
                        </View>
                        <View testID="split-detail" style={{ flex: 1 }}>
                            {selected ? (
                                <AssetDetail
                                    key={selected}
                                    id={selected}
                                    onDeleted={() => setSelected(undefined)}
                                />
                            ) : (
                                <NoAssetSelected />
                            )}
                        </View>
                    </View>
                ) : (
                    grid
                )}
                <UploadSheet
                    visible={uploading}
                    initialFile={file}
                    onClose={() => {
                        setUploading(false);
                        setFile(null);
                    }}
                    onUploaded={(a) => {
                        if (split) setSelected(a.id);
                    }}
                />
            </View>
        </ModuleGate>
    );
}
