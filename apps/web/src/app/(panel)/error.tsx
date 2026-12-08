'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { reportClientError } from '@/components/error-reporter';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import { isStaleBuild } from '@/lib/client-error';

/** Shown instead of a blank page when a panel page fails to render. */
export default function PanelError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    const t = useT();
    // A render error caught here never reaches window.onerror.
    useEffect(() => reportClientError('boundary', error), [error]);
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
                    onClick={stale ? () => window.location.reload() : reset}
                >
                    {t(stale ? 'common.updated.reload' : 'common.retry')}
                </Button>
            </AlertDescription>
        </Alert>
    );
}
