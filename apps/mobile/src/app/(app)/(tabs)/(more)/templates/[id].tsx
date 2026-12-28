import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { useLayout } from '@/design/layout';
import { TemplateDetail } from '@/features/templates/template-detail';
import {
    TemplatesScreen,
    useCanCreateTemplate,
} from '@/features/templates/templates-screen';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';

/** A template: its own screen on phones, the split view on tablets. */
export default function TemplateRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const canCreate = useCanCreateTemplate();
    if (split) return <TemplatesScreen initialId={id} />;
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/templates');
    return (
        <ModuleGate module="templates">
            <View style={{ flex: 1 }}>
                <OfflineBanner />
                <TemplateDetail
                    id={id}
                    header
                    onDeleted={back}
                    onEdit={(x) =>
                        router.push({
                            pathname: '/templates/edit',
                            params: { id: x },
                        } as never)
                    }
                    onCopy={
                        canCreate
                            ? (from) =>
                                  router.push({
                                      pathname: '/templates/new',
                                      params: { from },
                                  } as never)
                            : undefined
                    }
                />
            </View>
        </ModuleGate>
    );
}
