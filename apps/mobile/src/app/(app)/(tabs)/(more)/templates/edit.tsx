import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { TemplateBuilder } from '@/features/templates/builder';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';

/** The builder on a submitted template: ?id=<template>. */
export default function EditTemplateRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    // Back to the template it was opened from.
    const back = () =>
        router.canGoBack()
            ? router.back()
            : router.replace(`/templates/${id}` as never);
    return (
        <ModuleGate module="templates">
            <View style={{ flex: 1 }}>
                <OfflineBanner />
                <TemplateBuilder editId={id} onDone={back} />
            </View>
        </ModuleGate>
    );
}
