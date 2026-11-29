import type { Metadata } from 'next';
import { LogIn } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { SignInSettingsForm } from './sign-in-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('signin.admin.title') };
}

export default async function SignInSettingsPage() {
    const [t, settings] = await Promise.all([
        getT(),
        papi<Schemas['PlatformSignInSettings']>(
            '/platform/settings/sign-in',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<LogIn />}
                title={t('signin.admin.title')}
                description={t('signin.admin.description')}
            />
            <SignInSettingsForm settings={settings} />
        </>
    );
}
