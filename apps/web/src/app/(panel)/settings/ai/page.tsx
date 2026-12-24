import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { AISettingsEditors } from './editors';
import { AISettingsForm } from './settings-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ai.title') };
}

export default async function AISettingsPage() {
    const me = await requirePermission('ai.read');
    const [settings, editors] = await Promise.all([
        api<Schemas['AISettings']>('/ai/settings').then((r) => r.data),
        api<Schemas['AISettingsEditor'][]>('/ai/settings/editors').then(
            (r) => r.data,
        ),
    ]);
    const isOwner = editors.some((e) => e.owner && e.user_id === me.user.id);
    return (
        <>
            <SettingsHeading page="ai" />
            <div className="max-w-3xl space-y-6">
                <AISettingsForm
                    settings={settings}
                    readOnly={!settings.can_edit}
                />
                <AISettingsEditors editors={editors} canChoose={isOwner} />
            </div>
        </>
    );
}
