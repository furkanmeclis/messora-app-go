'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useNumbers, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { FormButtons } from './form-buttons';

/**
 * Records marketing consent for the selected contacts, or opts them out of
 * everything. A permission needs its reason: it is what the company shows when somebody asks.
 */
export function BulkConsentDialog({
    action,
    count,
    onClose,
    onSubmit,
}: {
    action: 'opt_in' | 'opt_out';
    count: number;
    onClose: () => void;
    onSubmit: (note: string) => void;
}) {
    const t = useT();
    const { number } = useNumbers();
    const [note, setNote] = useState('');
    const [missing, setMissing] = useState(false);
    const optIn = action === 'opt_in';
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t(
                            optIn
                                ? 'contacts.bulk.optInTitle'
                                : 'contacts.bulk.optOutTitle',
                            { count, formatted: number(count) },
                        )}
                    </DialogTitle>
                    <DialogDescription>
                        {t(
                            optIn
                                ? 'contacts.bulk.optInBody'
                                : 'contacts.bulk.optOutBody',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (optIn && !note.trim()) {
                            setMissing(true);
                            return;
                        }
                        onSubmit(note.trim());
                        onClose();
                    }}
                >
                    <Field data-invalid={missing || undefined}>
                        <FieldLabel htmlFor="bulk-consent-note">
                            {optIn
                                ? t('contacts.bulk.optInReason')
                                : t('consent.dialog.reason')}
                            {!optIn && (
                                <span className="font-normal text-muted-foreground">
                                    {t('contacts.detail.optional')}
                                </span>
                            )}
                        </FieldLabel>
                        <Textarea
                            id="bulk-consent-note"
                            autoFocus
                            rows={2}
                            maxLength={500}
                            value={note}
                            placeholder={t(
                                optIn
                                    ? 'contacts.bulk.optInPlaceholder'
                                    : 'consent.dialog.reasonPlaceholder',
                            )}
                            aria-invalid={missing || undefined}
                            aria-describedby={
                                missing ? 'bulk-consent-error' : undefined
                            }
                            onChange={(e) => {
                                setNote(e.target.value);
                                setMissing(false);
                            }}
                        />
                        {missing && (
                            <p
                                id="bulk-consent-error"
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {t('contacts.bulk.optInReasonMissing')}
                            </p>
                        )}
                    </Field>
                    <FormButtons pending={false}>
                        {t(
                            optIn
                                ? 'contacts.bulk.optIn'
                                : 'contacts.bulk.optOut',
                        )}
                    </FormButtons>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export type KeptContacts = {
    total: number;
    contacts: NonNullable<Schemas['ContactBulkResult']['skipped_contacts']>;
};

/** The people a bulk consent left alone because they had refused. */
export function KeptContactsDialog({
    kept,
    onClose,
}: {
    kept: KeptContacts;
    onClose: () => void;
}) {
    const t = useT();
    const { number } = useNumbers();
    const more = kept.total - kept.contacts.length;
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('contacts.bulk.keptTitle')}</DialogTitle>
                    <DialogDescription>
                        {t('contacts.bulk.keptRefusal', { count: kept.total })}{' '}
                        {t('contacts.bulk.keptHint')}
                    </DialogDescription>
                </DialogHeader>
                <ul
                    className="max-h-72 space-y-1 overflow-y-auto text-sm"
                    data-testid="kept-contacts"
                >
                    {kept.contacts.map((c) => (
                        <li key={c.id}>
                            <Link
                                href={`/contacts/${c.id}`}
                                className="font-medium wrap-anywhere text-primary hover:underline"
                            >
                                {c.name || t('contacts.unnamed')}
                            </Link>
                        </li>
                    ))}
                    {more > 0 && (
                        <li className="text-muted-foreground">
                            {t('contacts.bulk.keptMore', {
                                count: more,
                                formatted: number(more),
                            })}
                        </li>
                    )}
                </ul>
                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="outline">{t('common.close')}</Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
