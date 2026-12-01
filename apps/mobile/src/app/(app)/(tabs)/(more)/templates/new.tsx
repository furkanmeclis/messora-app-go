import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { TemplateBuilder } from '@/features/templates/builder';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The builder: ?draft=<id> opens a draft, ?from=<id> copies a template. */
export default function NewTemplateRoute() {
    const { draft, from } = useLocalSearchParams<{
        draft?: string;
        from?: string;
    }>();
    const router = useRouter();
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/templates');
    return (
        <ModuleGate module="templates">
            <View style={{ flex: 1 }}>
                <OfflineBanner />
                <TemplateBuilder
                    draftId={draft && UUID.test(draft) ? draft : undefined}
                    fromTemplateId={from && UUID.test(from) ? from : undefined}
                    onDone={(id) =>
                        id
                            ? router.replace(`/templates/${id}` as never)
                            : back()
                    }
                />
            </View>
        </ModuleGate>
    );
}
