import type { Metadata } from 'next';
import Link from 'next/link';
import { CreditCard } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Heading } from '../../heading';
import { PaytrForm } from './paytr-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('cards.admin.paytr.title') };
}

/** PayTR merchant settings (card payments). */
export default async function PaytrPage() {
    const [t, settings] = await Promise.all([
        getT(),
        papi<Schemas['PaytrSettings']>('/platform/billing/paytr').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<CreditCard />}
                title={t('cards.admin.paytr.title')}
                description={t('cards.admin.paytr.description')}
                actions={
                    <>
                        <Button asChild variant="outline" size="sm">
                            <Link href="/paytr/callbacks">
                                {t('cards.admin.nav.callbacks')}
                            </Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                            <Link href="/card-payments">
                                {t('cards.admin.nav.cardPayments')}
                            </Link>
                        </Button>
                    </>
                }
            />
            <PaytrForm settings={settings} />
        </>
    );
}
