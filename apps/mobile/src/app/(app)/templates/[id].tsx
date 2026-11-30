import { useLocalSearchParams, useRouter } from 'expo-router';

import { useCan, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { planReadOnly } from '@/features/gates/gates';
import { TemplateDetail } from '@/features/templates/template-detail';
import { TemplatesScreen } from '@/features/templates/templates-screen';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner, Screen } from '@/ui';

/** A template: its own screen on phones, the split view on tablets. */
export default function TemplateRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const can = useCan();
    const me = useMe();
    const t = useT();
    if (split) return <TemplatesScreen initialId={id} />;
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/templates');
    const canCreate =
        can('templates.manage') &&
        can('channels.read') &&
        !planReadOnly(me.data);
    return (
        <ModuleGate module="templates">
            <Screen title={t('templates.title')} onBack={back} scroll={false}>
                <OfflineBanner />
                <TemplateDetail
                    id={id}
                    onDeleted={back}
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
            </Screen>
        </ModuleGate>
    );
}
