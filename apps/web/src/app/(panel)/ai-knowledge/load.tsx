import Link from 'next/link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { PageHeading } from '../panel-header';

/** Whether the API refused because the extension is not active. */
export const notActive = (err: unknown) =>
    err instanceof ApiError && err.code === 'EXTENSION_NOT_ACTIVE';

/** The page while the extension is not installed. */
export async function NotInstalled() {
    const t = await getT();
    return (
        <>
            <PageHeading
                title={t('knowledge.title')}
                description={t('knowledge.description')}
            />
            <Alert>
                <AlertDescription>
                    {t('knowledge.notInstalled')}{' '}
                    <Link className="underline" href="/market/ai-knowledge">
                        {t('departments.openMarket')}
                    </Link>
                </AlertDescription>
            </Alert>
        </>
    );
}
