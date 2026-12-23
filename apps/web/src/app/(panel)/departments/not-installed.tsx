import Link from 'next/link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getT } from '@/i18n/server';

/** Shown on department pages while the extension is not active. */
export async function NotInstalled() {
    const t = await getT();
    return (
        <Alert>
            <AlertDescription>
                {t('departments.notInstalled')}{' '}
                <Link className="underline" href="/market">
                    {t('departments.openMarket')}
                </Link>
            </AlertDescription>
        </Alert>
    );
}
