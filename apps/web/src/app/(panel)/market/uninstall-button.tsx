'use client';

import { useState, useTransition } from 'react';
import { TriangleAlert, Trash2 } from 'lucide-react';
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
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { metaTemplatesOf } from '@/lib/market';
import type { Schemas } from '@/lib/types';
import { uninstallExtensionAction } from './actions';

/**
 * Removes an installation after a confirmation, then lists what was
 * removed and what stayed in the workspace (with the reason). When the
 * pack's drafts were submitted, the member may also delete those
 * templates at Meta: the dialog lists them and says it is irreversible.
 */
export function UninstallButton({
    extensionKey,
    name,
    items = [],
    compact = false,
    onRemoved,
}: {
    extensionKey: string;
    name: string;
    /** The installation's items (their Meta templates). */
    items?: Schemas['InstalledExtensionItem'][];
    /** Only the icon, for a row of a list. */
    compact?: boolean;
    /** Called when the result is closed (the installation is gone). */
    onRemoved?: () => void;
}) {
    const t = useT();
    const [pending, start] = useTransition();
    const [deleteMeta, setDeleteMeta] = useState(false);
    const [result, setResult] = useState<
        Schemas['UninstallExtensionResult'] | null
    >(null);
    const meta = metaTemplatesOf(items);

    const run = () =>
        start(async () => {
            const r = await uninstallExtensionAction(
                extensionKey,
                name,
                deleteMeta && meta.length > 0,
            );
            if (notify(r) && r.ok) setResult(r.data);
        });

    return (
        <>
            <AlertDialog onOpenChange={(o) => !o && setDeleteMeta(false)}>
                <AlertDialogTrigger asChild>
                    <Button
                        variant={compact ? 'ghost' : 'outline'}
                        size={compact ? 'icon-sm' : 'sm'}
                        aria-label={
                            compact
                                ? t('market.uninstall.title', { name })
                                : undefined
                        }
                        disabled={pending}
                        data-testid="extension-uninstall"
                    >
                        {pending ? <Spinner /> : <Trash2 />}
                        {!compact && t('market.uninstall.button')}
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
                    {meta.length > 0 && (
                        <div className="space-y-3 rounded-lg border p-3">
                            <div className="flex items-start gap-3">
                                <Checkbox
                                    id={`delete-meta-${extensionKey}`}
                                    checked={deleteMeta}
                                    onCheckedChange={(v) =>
                                        setDeleteMeta(v === true)
                                    }
                                    data-testid="extension-uninstall-delete-meta"
                                />
                                <Label
                                    htmlFor={`delete-meta-${extensionKey}`}
                                    className="text-sm leading-5"
                                >
                                    {t('market.uninstall.deleteMeta')}
                                </Label>
                            </div>
                            {deleteMeta && (
                                <div
                                    className="space-y-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm"
                                    role="alert"
                                >
                                    <p>
                                        {t('market.uninstall.deleteMetaHint')}
                                    </p>
                                    <ul className="list-disc pl-5 font-mono text-xs">
                                        {meta.map((m) => (
                                            <li key={m.id}>
                                                {m.name} ({m.language},{' '}
                                                {m.status.toLowerCase()})
                                            </li>
                                        ))}
                                    </ul>
                                    <p className="flex gap-2 font-medium text-destructive">
                                        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                                        {t(
                                            'market.uninstall.deleteMetaWarning',
                                        )}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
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
                    {result && result.meta_deleted.length > 0 && (
                        <div className="space-y-1">
                            <p className="text-sm font-medium">
                                {t('market.uninstall.metaDeleted')}
                            </p>
                            <ul className="list-disc space-y-0.5 pl-5 text-sm">
                                {result.meta_deleted.map((m) => (
                                    <li key={m.id}>
                                        {m.name} ({m.language})
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {result && result.meta_failed.length > 0 && (
                        <div className="space-y-1">
                            <p className="text-sm font-medium text-destructive">
                                {t('market.uninstall.metaFailed')}
                            </p>
                            <ul className="list-disc space-y-0.5 pl-5 text-sm">
                                {result.meta_failed.map((f) => (
                                    <li key={f.template.id}>
                                        {f.template.name} ({f.template.language}
                                        ){' '}
                                        <span className="text-muted-foreground">
                                            — {f.message}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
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
