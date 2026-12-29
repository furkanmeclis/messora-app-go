'use client';

import { useEffect, useMemo, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { BusyNotice } from '@/components/busy-notice';
import { reportClientError } from '@/components/error-reporter';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import { isStaleBuild } from '@/lib/client-error';
import { fromDigest, retryDelay } from '@/lib/rate-limit';

/**
 * Shown instead of a blank page when a panel page fails to render. One the
 * session's request limit refused comes back by itself.
 */
export default function PanelError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const busy = useMemo(() => fromDigest(error.digest), [error]);
    // A render error caught here never reaches window.onerror.
    useEffect(() => {
        if (!busy) return reportClientError('boundary', error);
        const timer = setTimeout(
            () =>
                start(() => {
                    router.refresh();
                    reset();
                }),
            retryDelay(busy),
        );
        return () => clearTimeout(timer);
    }, [busy, error, reset, router]);
    if (busy) return <BusyNotice className="min-h-72" />;
    const stale = isStaleBuild(error);
    return (
        <Alert variant={stale ? 'default' : 'destructive'} className="max-w-xl">
            <AlertTriangle />
            <AlertTitle>
                {t(stale ? 'common.updated.title' : 'overview.error.title')}
            </AlertTitle>
            <AlertDescription>
                <p>
                    {t(stale ? 'common.updated.body' : 'overview.error.body')}
                    {!stale && error.digest
                        ? ` ${t('overview.error.reference', { digest: error.digest })}`
                        : ''}
                </p>
                <Button
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    disabled={pending}
                    // The page is read from the server again: reset alone
                    // would show the same failed render.
                    onClick={
                        stale
                            ? () => window.location.reload()
                            : () =>
                                  start(() => {
                                      router.refresh();
                                      reset();
                                  })
                    }
                >
                    {pending && <Spinner />}
                    {t(stale ? 'common.updated.reload' : 'common.retry')}
                </Button>
            </AlertDescription>
        </Alert>
    );
}
