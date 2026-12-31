import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { OraLogo } from '@/components/ora/ora-icon';
import { PersonalClient } from '@/components/routines/personal-client';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('routines.personal.title') };
}

/** Ora's memory of the member and the greeting: theirs alone. */
export default async function OraSettingsPage() {
    await requireMe();
    const [t, personal] = await Promise.all([
        getT(),
        api<Schemas['AssistantPersonal']>('/assistant/personal'),
    ]);
    return (
        <>
            <PageHeading
                icon={<OraLogo />}
                title={t('routines.personal.title')}
                description={t('routines.personal.subtitle')}
                actions={
                    <Button asChild variant="outline">
                        <Link href="/assistant">
                            <ArrowLeft /> {t('routines.back')}
                        </Link>
                    </Button>
                }
            />
            <PersonalClient personal={personal.data} />
        </>
    );
}
