'use client';

import { useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { notify } from '@/components/notify';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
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
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import { uninstallExtensionAction } from './actions';

/**
 * Removes an installation after a confirmation, then lists what was
 * removed and what stayed in the workspace (with the reason).
 */
export function UninstallButton({
    extensionKey,
    name,
    onRemoved,
}: {
    extensionKey: string;
    name: string;
    /** Called when the result is closed (the installation is gone). */
    onRemoved?: () => void;
}) {
    const t = useT();
    const [pending, start] = useTransition();
    const [result, setResult] = useState<
        Schemas['UninstallExtensionResult'] | null
    >(null);

    const run = () =>
        start(async () => {
            const r = await uninstallExtensionAction(extensionKey, name);
            if (notify(r) && r.ok) setResult(r.data);
        });

    return (
        <>
            <AlertDialog>
                <AlertDialogTrigger asChild>
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        data-testid="extension-uninstall"
                    >
                        {pending ? <Spinner /> : <Trash2 />}
                        {t('market.uninstall.button')}
                    </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {t('market.uninstall.title', { name })}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {t('market.uninstall.description')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>
                            {t('common.cancel')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            variant="destructive"
                            onClick={run}
                            data-testid="extension-uninstall-confirm"
                        >
                            {t('market.uninstall.confirm')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <Dialog
                open={result !== null}
                onOpenChange={(o) => {
                    if (o) return;
                    setResult(null);
                    onRemoved?.();
                }}
            >
                <DialogContent data-testid="extension-uninstall-result">
                    <DialogHeader>
                        <DialogTitle>
                            {t('market.uninstall.done', { name })}
                        </DialogTitle>
                        <DialogDescription>
                            {result && result.removed.length === 0
                                ? t('market.uninstall.nothingRemoved')
                                : t('market.uninstall.removedTitle')}
                        </DialogDescription>
                    </DialogHeader>
                    {result && result.removed.length > 0 && (
                        <ul className="list-disc space-y-0.5 pl-5 text-sm">
                            {result.removed.map((it) => (
                                <li key={`${it.kind}-${it.key}`}>{it.name}</li>
                            ))}
                        </ul>
                    )}
                    {result && result.kept.length > 0 && (
                        <div className="space-y-1">
                            <p className="text-sm font-medium">
                                {t('market.uninstall.keptTitle')}
                            </p>
                            <ul className="list-disc space-y-0.5 pl-5 text-sm">
                                {result.kept.map((k) => (
                                    <li key={`${k.item.kind}-${k.item.key}`}>
                                        {k.item.name}{' '}
                                        <span className="text-muted-foreground">
                                            —{' '}
                                            {t(
                                                `market.uninstall.reasons.${k.reason}` as MessageKey,
                                            )}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
