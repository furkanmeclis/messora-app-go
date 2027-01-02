import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import { planCatalog } from '@/lib/server/plan-catalog';
import { planHas } from '@/lib/feature-gates';
import type { Schemas } from '@/lib/types';
import { FeatureLockedPage } from '@/components/feature-intro';
import { AssistantChat } from '@/components/assistant/assistant-chat';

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
        // Edge to edge below the top bar: no frame, no gap to the menu.
        <div className="-m-4 flex h-[calc(100dvh-var(--topbar-h))] min-h-[28rem] flex-col md:-m-6 xl:-mx-8">
            <AssistantChat userName={me.user.name} />
        </div>
    );
}
