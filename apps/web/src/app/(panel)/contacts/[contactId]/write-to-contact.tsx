'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { useT } from '@/i18n/client';
import type { SampleContact } from '@/lib/templates';
import type { Template } from '@/lib/types';
import { TemplateComposer } from '../../inbox/template-composer';
import { writeToContactAction } from '../actions';

/**
 * The first message to someone who has not written yet: WhatsApp allows an
 * approved template only, so that is what the dialog offers, or the way to
 * what is missing for it.
 */
export function WriteToContact({
    contactId,
    contact,
    phoneNumberId,
    templates,
    optedOut,
}: {
    contactId: string;
    contact: SampleContact;
    /** The default number; null without one. */
    phoneNumberId: string | null;
    templates: Template[];
    optedOut: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [pending, start] = useTransition();
    const key = useRef('');
    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                key.current = crypto.randomUUID();
                setOpen(o);
            }}
        >
            <DialogTrigger asChild>
                <Button data-testid="write-to-contact">
                    <MessageSquare /> {t('contacts.write.button')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('contacts.write.title')}</DialogTitle>
                    <DialogDescription>
                        {phoneNumberId === null
                            ? t('contacts.write.noNumber')
                            : templates.length === 0
                              ? t('contacts.write.noTemplate')
                              : t('contacts.write.hint')}
                    </DialogDescription>
                </DialogHeader>
                {phoneNumberId === null ? (
                    <Button asChild>
                        <Link href="/settings/meta">
                            {t('contacts.write.connect')}
                        </Link>
                    </Button>
                ) : templates.length === 0 ? (
                    <Button asChild>
                        <Link href="/templates">
                            {t('contacts.write.templates')}
                        </Link>
                    </Button>
                ) : (
                    <TemplateComposer
                        phoneNumberId={phoneNumberId}
                        optedOut={optedOut}
                        templates={templates}
                        contact={contact}
                        contactId={contactId}
                        pending={pending}
                        onSend={(reply, done) =>
                            start(async () => {
                                const r = await writeToContactAction(
                                    contactId,
                                    phoneNumberId,
                                    reply,
                                    key.current,
                                );
                                if (!r.ok) {
                                    toast.error(r.message);
                                    return;
                                }
                                done();
                                setOpen(false);
                                toast.success(t('contacts.write.sent'));
                                router.refresh();
                            })
                        }
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}
