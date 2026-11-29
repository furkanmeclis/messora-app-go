import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { planReadOnly } from '@/features/gates/gates';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { IconButton, OfflineBanner, Screen, SplitView } from '@/ui';

import { NoTemplateSelected, TemplateDetail } from './template-detail';
import { TemplateList } from './template-list';

/**
 * The templates module: the list (with drafts) and a template's detail,
 * side by side on wide windows.
 */
export function TemplatesScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const me = useMe();
    const { split } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const canCreate =
        can('templates.manage') &&
        can('channels.read') &&
        !planReadOnly(me.data);
    const copy = (id: string) =>
        router.push({
            pathname: '/templates/new',
            params: { from: id },
        } as never);
    return (
        <ModuleGate module="templates">
            <Screen
                testID="templates-screen"
                title={t('templates.title')}
                subtitle={t('templates.subtitle')}
                scroll={false}
                actions={
                    canCreate ? (
                        <IconButton
                            testID="templates-new"
                            icon={Plus}
                            label={t('templates.new')}
                            tone="primary"
                            onPress={() =>
                                router.push('/templates/new' as never)
                            }
                        />
                    ) : null
                }
            >
                <OfflineBanner />
                <View style={{ flex: 1 }}>
                    <SplitView
                        list={
                            <TemplateList
                                selectedId={split ? selected : undefined}
                                onSelect={(x) =>
                                    split
                                        ? setSelected(x.id)
                                        : router.push(
                                              `/templates/${x.id}` as never,
                                          )
                                }
                                onOpenDraft={(d) =>
                                    router.push({
                                        pathname: '/templates/new',
                                        params: { draft: d.id },
                                    } as never)
                                }
                            />
                        }
                        detail={
                            selected ? (
                                <TemplateDetail
                                    key={selected}
                                    id={selected}
                                    onDeleted={() => setSelected(undefined)}
                                    onCopy={canCreate ? copy : undefined}
                                />
                            ) : (
                                <NoTemplateSelected />
                            )
                        }
                    />
                </View>
            </Screen>
        </ModuleGate>
    );
}
