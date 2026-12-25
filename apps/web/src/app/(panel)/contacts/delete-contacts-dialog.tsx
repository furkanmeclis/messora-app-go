'use client';

import { useId, useState } from 'react';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { useT } from '@/i18n/client';

/** Asks before contacts go to the trash, or for good right away (a person
 * who wants their data erased). */
export function DeleteContactsDialog({
    title,
    description,
    confirm,
    onClose,
    onConfirm,
}: {
    title: string;
    description: string;
    confirm: string;
    onClose: () => void;
    onConfirm: (erase: boolean) => void;
}) {
    const t = useT();
    const id = useId();
    const [erase, setErase] = useState(false);
    return (
        <AlertDialog open onOpenChange={(o) => !o && onClose()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{title}</AlertDialogTitle>
                    <AlertDialogDescription>
                        {description}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="flex items-start gap-3 rounded-lg border p-3 text-left">
                    <Checkbox
                        id={id}
                        className="mt-0.5"
                        checked={erase}
                        onCheckedChange={(v) => setErase(v === true)}
                        aria-describedby={`${id}-hint`}
                        data-testid="erase-now"
                    />
                    <div className="space-y-1">
                        <label htmlFor={id} className="text-sm font-medium">
                            {t('contacts.trash.eraseNow')}
                        </label>
                        <p
                            id={`${id}-hint`}
                            className="text-xs text-muted-foreground"
                        >
                            {t('contacts.trash.eraseNowHint')}
                        </p>
                    </div>
                </div>
                <AlertDialogFooter>
                    <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        variant="destructive"
                        onClick={() => onConfirm(erase)}
                    >
                        {erase ? t('contacts.trash.erase') : confirm}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
