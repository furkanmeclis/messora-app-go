import type { ReactNode } from 'react';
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
export async function NotFoundPage({
    text = 'notFound',
    icon = <SearchX />,
}: {
    text?: 'notFound' | 'noAccess';
    icon?: ReactNode;
}) {
    const t = await getT();
    return (
        <Empty
            className="py-24"
            data-testid={text === 'noAccess' ? 'no-access' : 'not-found'}
        >
            <EmptyHeader>
                <EmptyMedia variant="icon">{icon}</EmptyMedia>
                <EmptyTitle role="heading" aria-level={1}>
                    {t(`common.${text}.title`)}
                </EmptyTitle>
                <EmptyDescription>
                    {t(`common.${text}.description`)}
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
