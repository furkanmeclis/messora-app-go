'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { Merge } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import { statusTone } from '@/lib/consent';
import { contactAddress } from '@/lib/contact-label';
import type { Contact } from '@/lib/types';
import {
    loadContactAction,
    loadContactsAction,
    mergeContactsAction,
} from './actions';
import { ConsentBadge } from './consent-badges';
import { FormButtons } from './form-buttons';
import { contactName } from './shared';

/** One contact of a choice: who it is, how they are reached, last heard. */
export function ContactChoice({ contact }: { contact: Contact }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    return (
        <RadioCard value={contact.id}>
            <span className="font-medium wrap-anywhere">
                {contactName(t, contact)}
            </span>
            <span className="block text-xs break-all text-muted-foreground">
                {[contactAddress(contact), contact.email]
                    .filter(Boolean)
                    .join(' · ')}
            </span>
            <span className="block text-xs text-muted-foreground">
                {t('contacts.detail.lastInbound')}:{' '}
                {formatDateTime(contact.last_inbound_at)}
            </span>
            <span className="mt-1 block">
                <ConsentBadge
                    category="marketing"
                    status={contact.consent.marketing.status}
                />
            </span>
        </RadioCard>
    );
}

/** Which of the two stays, and what becomes of the other. */
function KeepChoice({
    pair,
    keepId,
    onKeep,
}: {
    pair: [Contact, Contact];
    keepId: string;
    onKeep: (id: string) => void;
}) {
    const t = useT();
    const keep = pair.find((c) => c.id === keepId) ?? pair[0];
    const drop = pair.find((c) => c !== keep) ?? pair[1];
    // Two people of the same name are told apart by their numbers.
    const label = (c: Contact) => {
        const name = contactName(t, c);
        const address = contactAddress(c);
        return address && address !== name ? `${name} (${address})` : name;
    };
    return (
        <>
            <RadioCards
                name="keep"
                aria-label={t('contacts.merge.keepHint')}
                value={keep.id}
                onValueChange={onKeep}
            >
                {pair.map((c) => (
                    <ContactChoice key={c.id} contact={c} />
                ))}
            </RadioCards>
            <Alert>
                <AlertDescription
                    className="space-y-2 wrap-anywhere"
                    data-testid="merge-consequences"
                >
                    <p>
                        {t('contacts.merge.consequences', {
                            keep: label(keep),
                            drop: label(drop),
                        })}
                    </p>
                    {statusTone(keep.consent.marketing.status) === 'ok' &&
                        drop.consent.marketing.status === 'unknown' && (
                            <p
                                className="font-medium text-destructive"
                                data-testid="merge-permission-lost"
                            >
                                {t('contacts.merge.permissionLost')}
                            </p>
                        )}
                    {keep.phone && drop.phone && (
                        <p className="font-medium">
                            {t('contacts.merge.otherNumber', {
                                phone: keep.phone,
                                other: drop.phone,
                            })}
                        </p>
                    )}
                </AlertDescription>
            </Alert>
        </>
    );
}

/** On a contact's page: find the other contact and say which one stays. */
export function MergeContactButton({ contact }: { contact: Contact }) {
    const t = useT();
    const router = useRouter();
    // Somebody entered twice mostly has the same name.
    const name = contact.name || contact.profile_name;
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState(name);
    const [found, setFound] = useState<Contact[] | null>(null);
    const [other, setOther] = useState<Contact | null>(null);
    const [keepId, setKeepId] = useState(contact.id);
    const [pending, start] = useTransition();
    const text = q.trim();

    useEffect(() => {
        if (!open || text.length < 2) return;
        let stale = false;
        const timer = setTimeout(async () => {
            const r = await loadContactsAction(
                new URLSearchParams({ q: text }).toString(),
            );
            if (!stale)
                setFound(
                    r.ok
                        ? r.data.contacts
                              .filter((c) => c.id !== contact.id)
                              .slice(0, 6)
                        : [],
                );
        }, 300);
        return () => {
            stale = true;
            clearTimeout(timer);
        };
    }, [open, text, contact.id]);

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                setQ(name);
                setFound(null);
                setOther(null);
                setKeepId(contact.id);
            }}
        >
            <DialogTrigger asChild>
                <Button variant="outline">
                    <Merge /> {t('contacts.merge.with')}
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{t('contacts.merge.with')}</DialogTitle>
                    <DialogDescription>
                        {t('contacts.merge.pickHint', {
                            name: contactName(t, contact),
                        })}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="min-w-0 space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!other) return;
                        const stays = keepId === other.id;
                        start(async () => {
                            const r = await mergeContactsAction(
                                stays ? other.id : contact.id,
                                stays ? contact.id : other.id,
                            );
                            if (!notify(r)) return;
                            setOpen(false);
                            // This page's contact is gone when the other stays.
                            if (stays) router.replace(`/contacts/${other.id}`);
                            else router.refresh();
                        });
                    }}
                >
                    <Input
                        type="search"
                        autoFocus
                        aria-label={t('contacts.merge.search')}
                        placeholder={t('contacts.filters.searchPlaceholder')}
                        maxLength={100}
                        value={q}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                            setQ(e.target.value);
                            setOther(null);
                            setKeepId(contact.id);
                        }}
                    />
                    {text.length >= 2 && found && (
                        <div role="status">
                            {found.length === 0 && (
                                <p className="text-sm text-muted-foreground">
                                    {t('common.noResults')}
                                </p>
                            )}
                        </div>
                    )}
                    {text.length >= 2 && found && found.length > 0 && (
                        <RadioCards
                            name="other"
                            aria-label={t('contacts.merge.search')}
                            className="max-h-60 overflow-y-auto"
                            value={other?.id ?? ''}
                            onValueChange={(id) => {
                                setOther(
                                    found.find((c) => c.id === id) ?? null,
                                );
                                setKeepId(contact.id);
                            }}
                        >
                            {found.map((c) => (
                                <ContactChoice key={c.id} contact={c} />
                            ))}
                        </RadioCards>
                    )}
                    {other && (
                        <>
                            <p className="text-sm font-medium">
                                {t('contacts.merge.keepHint')}
                            </p>
                            <KeepChoice
                                pair={[contact, other]}
                                keepId={keepId}
                                onKeep={setKeepId}
                            />
                        </>
                    )}
                    <FormButtons pending={pending} disabled={!other}>
                        {t('contacts.conflicts.merge')}
                    </FormButtons>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** In the list: two selected contacts become one; the person says which. */
export function MergePairDialog({
    ids,
    onClose,
}: {
    ids: [string, string];
    onClose: (merged: boolean) => void;
}) {
    const t = useT();
    const router = useRouter();
    const [first, second] = ids;
    const [pair, setPair] = useState<[Contact, Contact] | null>(null);
    const [keepId, setKeepId] = useState(first);
    const [pending, start] = useTransition();

    useEffect(() => {
        let stale = false;
        void Promise.all([
            loadContactAction(first),
            loadContactAction(second),
        ]).then(([a, b]) => {
            if (stale) return;
            if (a.ok && b.ok) setPair([a.data, b.data]);
            else {
                notify(a.ok ? b : a);
                onClose(false);
            }
        });
        return () => {
            stale = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once per pair
    }, [first, second]);

    const keep = pair?.find((c) => c.id === keepId);
    const drop = pair?.find((c) => c.id !== keepId);
    return (
        <Dialog open onOpenChange={(o) => !o && onClose(false)}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t('contacts.conflicts.mergeTitle')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('contacts.merge.keepHint')}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="min-w-0 space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!keep || !drop) return;
                        start(async () => {
                            if (
                                !notify(
                                    await mergeContactsAction(keep.id, drop.id),
                                )
                            )
                                return;
                            router.refresh();
                            onClose(true);
                        });
                    }}
                >
                    {pair && keep && drop ? (
                        <KeepChoice
                            pair={pair}
                            keepId={keepId}
                            onKeep={setKeepId}
                        />
                    ) : (
                        <Spinner />
                    )}
                    <FormButtons pending={pending} disabled={!pair}>
                        {t('contacts.conflicts.merge')}
                    </FormButtons>
                </form>
            </DialogContent>
        </Dialog>
    );
}
