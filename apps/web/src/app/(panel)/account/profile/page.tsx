import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { getDisplayPrefs } from '@/lib/server/display';
import { PageHeading } from '../../panel-header';
import { ProfileHero } from '../profile-hero';
import { DeleteAccountSection } from './delete-account';
import { AccountAside, ProfileForm } from './profile-form';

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
            <ProfileHero user={me.user} prefs={prefs} />
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
                <ProfileForm user={me.user} />
                <AccountAside
                    permissionCount={me.permissions.length}
                    mfaEnabled={me.user.mfa_enabled}
                />
            </div>
            {deletion && <DeleteAccountSection overview={deletion} />}
        </>
    );
}
