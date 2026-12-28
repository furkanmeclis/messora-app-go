'use client';

import { Unplug } from 'lucide-react';
import Link from 'next/link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import { useInboxState } from './inbox-live';

/**
 * WhatsApp is disconnected for numbers of the conversations shown: replies
 * wait until someone connects it again.
 */
export function DisconnectedBanner({ canManage }: { canManage: boolean }) {
    const t = useT();
    const { rows, thread } = useInboxState();
    const conversations = thread ? [...rows, thread.conversation] : rows;
    const numbers = [
        ...new Set(
            conversations
                .filter((c) => c.phone_number.disconnected)
                .map((c) => c.phone_number.display_phone_number),
        ),
    ];
    if (numbers.length === 0) return null;
    return (
        <Alert
            variant="destructive"
            className="rounded-none border-x-0 border-t-0"
            data-testid="inbox-disconnected"
        >
            <Unplug />
            <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
                <span>{t('inbox.disconnected.title')}</span>
                {canManage && (
                    <Button size="sm" variant="outline" asChild>
                        <Link href="/settings/phone-numbers">
                            {t('inbox.disconnected.action')}
                        </Link>
                    </Button>
                )}
            </AlertTitle>
            <AlertDescription>
                {t('inbox.disconnected.body', { number: numbers.join(', ') })}
                {!canManage && <> {t('inbox.disconnected.ask')}</>}
            </AlertDescription>
        </Alert>
    );
}
