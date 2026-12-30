'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';

/** Reads the page again. */
export function ReloadButton() {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    return (
        <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => start(() => router.refresh())}
        >
            {pending ? <Spinner /> : <RefreshCw />}
            {t('market.manage.reload')}
        </Button>
    );
}
