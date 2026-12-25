'use client';

import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useNumbers, useT } from '@/i18n/client';
import { FormButtons } from './form-buttons';

/**
 * Subscribes or opts out the selected contacts. A permission needs its
 * reason: it is what the company shows when somebody asks.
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
