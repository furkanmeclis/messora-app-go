import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { AutoReplies } from '@/lib/auto-replies';
import type { PhoneNumber, Schemas } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { AutoRepliesForm } from './auto-replies-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.auto-replies.title') };
}

/** Settings → Automatic replies: how customers' automatic messages are
 * recognised and what they do not do; ?number= for one number's own. */
export default async function AutoRepliesPage({
    searchParams,
}: {
    searchParams: Promise<{ number?: string }>;
}) {
    const me = await requirePermission('settings.read');
    const seesTags = can(me, 'contacts.read');
    const [{ number: asked }, numbers, tags] = await Promise.all([
        searchParams,
        can(me, 'channels.read')
            ? api<PhoneNumber[]>('/channels/phone-numbers').then((r) => r.data)
            : [],
        seesTags ? api<Schemas['Tag'][]>('/tags').then((r) => r.data) : null,
    ]);
    const number = numbers.find((n) => n.id === asked)?.id ?? null;
    const settings = (
        await api<AutoReplies>(
            `/settings/auto-replies${number ? `?phone_number_id=${number}` : ''}`,
        )
    ).data;
    return (
        <>
            <SettingsHeading page="auto-replies" />
            <div className="max-w-3xl">
                <AutoRepliesForm
                    key={`${number}:${settings.overridden}`}
                    settings={settings}
                    number={number}
                    numbers={numbers.map((n) => ({
                        id: n.id,
                        label: [n.verified_name, n.display_phone_number]
                            .filter(Boolean)
                            .join(' · '),
                    }))}
                    tags={tags}
                    readOnly={!can(me, 'settings.update')}
                />
            </div>
        </>
    );
}
