import { Stack, useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { planReadOnly } from '@/features/gates/gates';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';
import { HeaderButton, searchBarOptions, hasLargeTitle } from '@/ui/kit';

import { NoTemplateSelected, TemplateDetail } from './template-detail';
import { TemplateList } from './template-list';

/** Whether this member may create templates (and copy one). */
export function useCanCreateTemplate(): boolean {
    const can = useCan();
    const me = useMe();
    return (
        can('templates.manage') &&
        can('channels.read') &&
        !planReadOnly(me.data)
    );
}

/**
 * The templates module under a large native title with a search bar and
 * the new-template action: the list (with drafts) and a template's
 * detail, side by side on wide windows.
 */
export function TemplatesScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const { split, listWidth } = useLayout();
    const { colors } = useTheme();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const [q, setQ] = useState('');
    const query = useDebounced(q, 200);
    const canCreate = useCanCreateTemplate();
    const copy = (id: string) =>
        router.push({
            pathname: '/templates/new',
            params: { from: id },
        } as never);
    const edit = (id: string) =>
        router.push({ pathname: '/templates/edit', params: { id } } as never);
    const create = () => router.push('/templates/new' as never);
    const list = (
        <TemplateList
            query={query}
            selectedId={split ? selected : undefined}
            onCreate={canCreate ? create : undefined}
            onSelect={(x) =>
                split
                    ? setSelected(x.id)
                    : router.push(`/templates/${x.id}` as never)
            }
            onOpenDraft={(d) =>
                router.push({
                    pathname: '/templates/new',
                    params: { draft: d.id },
                } as never)
            }
        />
    );
    return (
        <ModuleGate module="templates">
            <View testID="templates-screen" style={{ flex: 1 }}>
                <Stack.Screen
                    options={{
                        title: t('templates.title'),
                        headerLargeTitle: hasLargeTitle(t('templates.title')),
                        headerSearchBarOptions: searchBarOptions({
                            placeholder: t('templates.search'),
                            onChange: setQ,
                        }),
                        headerRight: canCreate
                            ? () => (
                                  <HeaderButton
                                      testID="templates-new"
                                      icon={Plus}
                                      label={t('templates.new')}
                                      onPress={create}
                                  />
                              )
                            : undefined,
                    }}
                />
                <OfflineBanner />
                {split ? (
                    <View style={{ flex: 1, flexDirection: 'row' }}>
                        <View
                            style={{
                                width: listWidth,
                                borderRightWidth: 1,
                                borderRightColor: colors.border,
                            }}
                        >
                            {list}
                        </View>
                        <View style={{ flex: 1 }}>
                            {selected ? (
                                <TemplateDetail
                                    key={selected}
                                    id={selected}
                                    onDeleted={() => setSelected(undefined)}
                                    onCopy={canCreate ? copy : undefined}
                                    onEdit={edit}
                                />
                            ) : (
                                <NoTemplateSelected />
                            )}
                        </View>
                    </View>
                ) : (
                    list
                )}
            </View>
        </ModuleGate>
    );
}
