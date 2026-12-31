import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarClock, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import { planCatalog } from '@/lib/server/plan-catalog';
import { planHas } from '@/lib/feature-gates';
import type { Schemas } from '@/lib/types';
import { FeatureLockedPage } from '@/components/feature-intro';
import { AssistantChat } from '@/components/assistant/assistant-chat';
import { OraLogo } from '@/components/ora/ora-icon';
import { PageHeading } from '../panel-header';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('assistant.title') };
}

/**
 * Ora as a page: the member's chats beside
 * the conversation. Without the assistant in the plan the feature intro
 * shows, unless earlier chats exist (they stay readable and deletable).
 */
export default async function AssistantPage() {
    const me = await requireMe();
    const t = await getT();
    if (!planHas(me, 'ai_assistant')) {
        const threads = await api<Schemas['AssistantThread'][]>(
            '/assistant/threads?limit=1',
        )
            .then((r) => r.data)
            .catch(() => []);
        if (threads.length === 0) {
            return (
                <FeatureLockedPage
                    feature="ai_assistant"
                    plans={await planCatalog()}
                    states={me.tenant?.plan?.extensions}
                />
            );
        }
    }
    return (
        <div className="flex h-[calc(100dvh-var(--topbar-h)-2rem)] min-h-[28rem] flex-col md:h-[calc(100dvh-var(--topbar-h)-3rem)]">
            <PageHeading
                icon={<OraLogo />}
                title={t('assistant.titleExperimental')}
                description={t('assistant.subtitle')}
                actions={
                    <>
                        <Button asChild variant="outline" size="sm">
                            <Link href="/assistant/routines">
                                <CalendarClock /> {t('routines.link')}
                            </Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                            <Link href="/assistant/settings">
                                <Settings2 /> {t('routines.settingsLink')}
                            </Link>
                        </Button>
                    </>
                }
            />
            <AssistantChat userName={me.user.name} />
        </div>
    );
}
