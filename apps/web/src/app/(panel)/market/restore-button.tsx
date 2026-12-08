'use client';

import { useTransition } from 'react';
import { RotateCcw } from 'lucide-react';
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
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import { isLocale, localeNames } from '@/i18n/config';
import type { Schemas } from '@/lib/types';
import { restoreExtensionItemsAction } from './actions';

type Item = Schemas['InstalledExtensionItem'];

/**
 * Restores items after a confirmation that lists the edited ones (their
 * changes are overwritten). all restores every deleted or edited item;
 * otherwise items holds the one item to restore.
 */
export function RestoreButton({
    extensionKey,
    items,
    language,
    all = false,
    onRestored,
}: {
    extensionKey: string;
    items: Item[];
    /** The installation's content language. */
    language: string;
    all?: boolean;
    onRestored?: (i: Schemas['InstalledExtension']) => void;
}) {
    const t = useT();
    const [pending, start] = useTransition();
    const first = items[0];
    if (!first) return null;
    const edited = items.filter((it) => it.state === 'present' && it.modified);
    const lang = isLocale(language) ? localeNames[language] : language;

    const run = () =>
        start(async () => {
            const r = await restoreExtensionItemsAction(
                extensionKey,
                all
                    ? undefined
                    : items.map((it) => ({
                          kind: it.kind as 'automation' | 'template_draft',
                          key: it.key,
                      })),
            );
            if (notify(r) && r.ok) onRestored?.(r.data);
        });

    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                {all ? (
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        data-testid="extension-restore-all"
                    >
                        {pending ? <Spinner /> : <RotateCcw />}
                        {t('market.restore.all')}
                    </Button>
                ) : (
                    <Button
                        variant="ghost"
                        size="icon-xs"
                        disabled={pending}
                        title={t('market.restore.button')}
                        aria-label={`${t('market.restore.button')}: ${first.name}`}
                        data-testid="extension-restore-item"
                    >
                        {pending ? <Spinner /> : <RotateCcw />}
                    </Button>
                )}
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {all
                            ? t('market.restore.titleAll', {
                                  count: items.length,
                              })
                            : t('market.restore.title', {
                                  name: first.name,
                              })}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {t('market.restore.body', { language: lang })}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {edited.length > 0 && (
                    <div className="space-y-1 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                        <p className="font-medium">
                            {t('market.restore.overwrite')}
                        </p>
                        <ul className="list-disc pl-5">
                            {edited.map((it) => (
                                <li key={`${it.kind}-${it.key}`}>{it.name}</li>
                            ))}
                        </ul>
                    </div>
                )}
                <AlertDialogFooter>
                    <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={run}
                        data-testid="extension-restore-confirm"
                    >
                        {t('market.restore.confirm')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
