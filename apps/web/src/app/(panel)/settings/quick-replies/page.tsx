import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { QuickReply } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { QuickRepliesManager } from './quick-replies-manager';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.quick-replies.title') };
}

/** Settings → Quick replies: the answers the team types "/" for. */
export default async function QuickRepliesPage() {
    const me = await requirePermission('quick_replies.read');
    const replies = (await api<QuickReply[]>('/quick-replies')).data;
    return (
        <>
            <SettingsHeading page="quick-replies" />
            <div className="max-w-3xl">
                <QuickRepliesManager
                    replies={replies}
                    canManage={can(me, 'quick_replies.manage')}
                />
            </div>
        </>
    );
}
