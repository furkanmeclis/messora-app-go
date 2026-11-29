'use client';

import { useState } from 'react';
import { Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';

/**
 * The e-mail a message came in as (platform only, Phase 18 P15): the
 * sender, the authentication results, refused attachments and a button
 * that opens the sanitized original HTML in a sandboxed frame (srcdoc
 * without any sandbox permission: no scripts, no origin, no forms).
 */
export function EmailInfo({
    email,
    htmlHref,
}: {
    email: Schemas['SupportMessageEmail'];
    htmlHref?: string;
}) {
    const t = useT();
    const auth = email.authentication;
    return (
        <div
            className="grid gap-1 text-xs text-muted-foreground"
            data-testid="support-email-info"
        >
            <span className="flex flex-wrap items-center gap-x-2">
                <Mail className="size-3" aria-hidden />
                <span className="break-all">{email.from}</span>
                {auth && (
                    <span>
                        {t('support.admin.email.auth', {
                            spf: auth.spf ?? '—',
                            dkim: auth.dkim ?? '—',
                            dmarc: auth.dmarc ?? '—',
                        })}
                    </span>
                )}
            </span>
            {email.skipped && email.skipped.length > 0 && (
                <span className="text-amber-700 dark:text-amber-400">
                    {t('support.admin.email.skipped', {
                        files: email.skipped
                            .map((s) => `${s.filename} (${s.reason})`)
                            .join(', '),
                    })}
                </span>
            )}
            {email.has_html && htmlHref && <OriginalButton href={htmlHref} />}
        </div>
    );
}

function OriginalButton({ href }: { href: string }) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [html, setHtml] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const show = () => {
        setOpen(true);
        if (html !== null) return;
        fetch(href, { credentials: 'same-origin', cache: 'no-store' })
            .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
            .then(setHtml)
            .catch(() => setFailed(true));
    };
    return (
        <>
            <div>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7"
                    onClick={show}
                    data-testid="support-email-original"
                >
                    <Mail />
                    {t('support.admin.email.original')}
                </Button>
            </div>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>
                            {t('support.admin.email.originalTitle')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('support.admin.email.originalHint')}
                        </DialogDescription>
                    </DialogHeader>
                    {html === null && !failed ? (
                        <div className="flex h-40 items-center justify-center">
                            <Spinner />
                        </div>
                    ) : (
                        <iframe
                            title={t('support.admin.email.originalTitle')}
                            sandbox=""
                            referrerPolicy="no-referrer"
                            srcDoc={html ?? ''}
                            className="h-[60vh] w-full rounded-md border bg-white"
                            data-testid="support-email-frame"
                        />
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
