'use client';

import { Button } from '@/components/ui/button';
import { DialogClose, DialogFooter } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';

/** The buttons of a form in a dialog: cancel and submit. */
export function FormButtons({
    pending,
    disabled,
    children,
}: {
    pending: boolean;
    disabled?: boolean;
    /** The submit button's text. */
    children: React.ReactNode;
}) {
    const t = useT();
    return (
        <DialogFooter>
            <DialogClose asChild>
                <Button type="button" variant="outline">
                    {t('common.cancel')}
                </Button>
            </DialogClose>
            <Button type="submit" disabled={pending || disabled}>
                {pending && <Spinner />}
                {children}
            </Button>
        </DialogFooter>
    );
}
