import Link from 'next/link';
import { SearchX } from 'lucide-react';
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

/** What a wrong address, or the address of a deleted record, shows. */
export async function NotFoundPage() {
    const t = await getT();
    return (
        <Empty className="py-24">
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <SearchX />
                </EmptyMedia>
                <EmptyTitle role="heading" aria-level={1}>
                    {t('common.notFound.title')}
                </EmptyTitle>
                <EmptyDescription>
                    {t('common.notFound.description')}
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
