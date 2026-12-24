import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { getDisplayPrefs } from '@/lib/server/display';
import { PageHeading } from '../../panel-header';
import { ProfileHero } from '../profile-hero';
import { DeleteAccountSection } from './delete-account';
import { ProfileForm } from './profile-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('account.profile.title') };
}

export default async function ProfilePage() {
    const [me, t, prefs, deletion] = await Promise.all([
        requireMe(),
        getT(),
        getDisplayPrefs(),
        // Support sessions and other non-personal sign-ins are refused:
        // the section is then left out.
        api<Schemas['AccountDeletionOverview']>('/me/account-deletion')
            .then((r) => r.data)
            .catch(() => null),
    ]);
    return (
        <>
            <PageHeading
                title={t('account.profile.title')}
                description={t('account.profile.description')}
            />
            <div className="grid max-w-4xl gap-6">
                <ProfileHero user={me.user} prefs={prefs} />
                <ProfileForm user={me.user} />
                {deletion && <DeleteAccountSection overview={deletion} />}
            </div>
        </>
    );
}
