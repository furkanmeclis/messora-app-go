import type { Metadata } from 'next';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getT())('common.noAccess.title') };
}

/** Where someone lands who opens a page their role does not include. */
export default async function NoAccessPage() {
    const t = await getT();
    return (
        <Empty className="py-24" data-testid="no-access">
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <Lock />
                </EmptyMedia>
                <EmptyTitle role="heading" aria-level={1}>
                    {t('common.noAccess.title')}
                </EmptyTitle>
                <EmptyDescription>
                    {t('common.noAccess.description')}
                </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
                <Button asChild>
                    <Link href="/">{t('common.notFound.home')}</Link>
                </Button>
            </EmptyContent>
        </Empty>
    );
}
