import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { hasFeature } from '@/lib/plan';
import { FeatureLockedPage } from '@/components/feature-intro';
import { UpgradeHint } from '@/components/plan-hint';
import { planCatalog } from '@/lib/server/plan-catalog';
import { TeamQuestionSummary } from '@/components/team-questions/summary';
import { PageHeading } from '../panel-header';
import { ProfilesTable } from './profiles-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ai.profiles.title') };
}

export default async function AIProfilesPage() {
    const me = await requirePermission('ai.read');
    const [profiles, settings, t] = await Promise.all([
        api<Schemas['AIProfile'][]>('/ai/profiles'),
        api<Schemas['AISettings']>('/ai/settings'),
        getT(),
    ]);
    const included = hasFeature(me, 'ai_agents');
    // Locked and nothing to clean up: the feature intro, full page.
    if (!included && profiles.data.length === 0) {
        return (
            <FeatureLockedPage
                feature="ai_agents"
                plans={await planCatalog()}
                states={me.tenant?.plan?.extensions}
            />
        );
    }
    const canManage = can(me, 'ai.manage') && included;
    return (
        <>
            <PageHeading
                title={t('ai.profiles.title')}
                description={t('ai.profiles.description')}
                actions={
                    canManage && (
                        <>
                            <Button asChild variant="outline">
                                <Link href="/ai-profiles/suggestions">
                                    {t('routines.suggestions.link')}
                                </Link>
                            </Button>
                            <Button asChild>
                                <Link href="/ai-profiles/new">
                                    <Plus /> {t('ai.profiles.new')}
                                </Link>
                            </Button>
                        </>
                    )
                }
            />
            {!included && (
                <div className="mb-4">
                    <UpgradeHint
                        testId="ai-agents-locked"
                        feature="ai_agents"
                        states={me.tenant?.plan?.extensions}
                    >
                        {t('ai.profiles.locked')}
                    </UpgradeHint>
                </div>
            )}
            {included && !settings.data.enabled && (
                <Alert className="mb-4">
                    <AlertDescription>
                        {t('ai.profiles.aiOff')}{' '}
                        <Link href="/settings/ai">
                            {t('ai.profiles.openSettings')}
                        </Link>
                    </AlertDescription>
                </Alert>
            )}
            {included &&
                settings.data.enabled &&
                !settings.data.system_ai_available && (
                    <Alert className="mb-4">
                        <AlertDescription>
                            {t('ai.system.unavailable')}
                        </AlertDescription>
                    </Alert>
                )}
            <ProfilesTable
                profiles={profiles.data}
                canManage={canManage}
                working={
                    included &&
                    settings.data.enabled &&
                    settings.data.system_ai_available
                }
            />
            {profiles.data.some(
                (p) => p.handoff_options?.ask_team?.enabled,
            ) && <TeamQuestionSummary />}
        </>
    );
}
