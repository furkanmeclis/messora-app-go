'use client';

import { useEffect, useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Download, UserRoundSearch, X } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { HelpLink } from '@/components/help-link';
import { notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import { formatBytes } from '@/lib/support';
import type { Contact, Schemas } from '@/lib/types';
import { createContactExportAction, findContactsAction } from './actions';

type Export = Schemas['ContactDataExport'];

/**
 * One person's data, for a data protection request of that person: choose
 * the contact, confirm the password, download the file until its link
 * expires.
 */
export function ContactExports({ exports }: { exports: Export[] }) {
    const t = useT();
    const router = useRouter();
    const { guard } = useReauth();
    const [contact, setContact] = useState<Contact | null>(null);
    const [pending, start] = useTransition();
    const working = exports.some(
        (e) => e.status === 'queued' || e.status === 'running',
    );
    useEffect(() => {
        if (!working) return;
        const timer = setInterval(() => router.refresh(), 4000);
        return () => clearInterval(timer);
    }, [working, router]);

    return (
        <section
            aria-labelledby="privacy-person"
            className="mt-8 grid gap-4 border-t pt-6"
            data-testid="contact-exports"
        >
            <div className="grid gap-1.5">
                <h2 id="privacy-person" className="text-base font-medium">
                    {t('privacy.person.title')}
                </h2>
                <p className="max-w-3xl text-sm text-muted-foreground">
                    {t('privacy.person.description')}
                </p>
                <p className="max-w-3xl text-sm text-muted-foreground">
                    {t('privacy.person.review')}
                </p>
                <HelpLink article="company-data-requests" />
            </div>
            <div className="grid max-w-xl gap-3">
                {contact ? (
                    <div
                        className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                        data-testid="contact-export-chosen"
                    >
                        <ContactName contact={contact} />
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={t('privacy.person.change')}
                            onClick={() => setContact(null)}
                        >
                            <X />
                        </Button>
                    </div>
                ) : (
                    <ContactSearch onChoose={setContact} />
                )}
                <Button
                    className="justify-self-start"
                    disabled={!contact || pending}
                    data-testid="contact-export-start"
                    onClick={() =>
                        start(async () => {
                            if (!contact) return;
                            const r = await guard(() =>
                                createContactExportAction(contact.id),
                            );
                            if (notify(r)) {
                                setContact(null);
                                router.refresh();
                            }
                        })
                    }
                >
                    {pending ? <Spinner /> : <UserRoundSearch />}
                    {t('privacy.person.start')}
                </Button>
            </div>
            {exports.length > 0 && (
                <ul className="divide-y rounded-lg border">
                    {exports.map((e) => (
                        <ExportRow key={e.id} item={e} />
                    ))}
                </ul>
            )}
        </section>
    );
}

function ContactName({ contact }: { contact: Contact }) {
    const phone = contact.phone ?? '';
    return (
        <span className="grid min-w-0">
            <span className="truncate font-medium">
                {contact.name || phone || '—'}
            </span>
            {contact.name && phone && (
                <span className="truncate text-xs text-muted-foreground">
                    {phone}
                </span>
            )}
        </span>
    );
}

function ContactSearch({ onChoose }: { onChoose: (c: Contact) => void }) {
    const t = useT();
    const id = useId();
    const [query, setQuery] = useState('');
    const [found, setFound] = useState<Contact[] | null>(null);
    const q = query.trim();
    useEffect(() => {
        if (q.length < 2) return;
        let current = true;
        const timer = setTimeout(async () => {
            const r = await findContactsAction(q);
            if (current) setFound(r.ok ? r.data : []);
        }, 300);
        return () => {
            current = false;
            clearTimeout(timer);
        };
    }, [q]);
    const list = q.length < 2 ? null : found;
    return (
        <Field>
            <FieldLabel htmlFor={id}>{t('privacy.person.search')}</FieldLabel>
            <Input
                id={id}
                type="search"
                autoComplete="off"
                value={query}
                aria-describedby={`${id}-hint`}
                onChange={(e) => setQuery(e.target.value)}
                data-testid="contact-export-search"
            />
            <FieldDescription id={`${id}-hint`} aria-live="polite">
                {list?.length === 0
                    ? t('common.noResults')
                    : t('privacy.person.searchHint')}
            </FieldDescription>
            {list && list.length > 0 && (
                <ul className="divide-y rounded-lg border">
                    {list.map((c) => (
                        <li key={c.id}>
                            <button
                                type="button"
                                className="w-full px-3 py-2 text-left text-sm outline-none first:rounded-t-lg hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
                                onClick={() => onChoose(c)}
                                data-testid="contact-export-option"
                            >
                                <ContactName contact={c} />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </Field>
    );
}

function ExportRow({ item: e }: { item: Export }) {
    const t = useT();
    const locale = useLocale();
    const fmt = useFormatDateTime();
    const working = e.status === 'queued' || e.status === 'running';
    const facts = [
        t('privacy.person.asked', { date: fmt(e.created_at) }),
        e.requested_by,
        e.status === 'ready' &&
            e.size_bytes != null &&
            formatBytes(e.size_bytes, locale),
        e.status === 'ready' &&
            e.expires_at &&
            t('privacy.person.expires', { date: fmt(e.expires_at) }),
        e.downloads > 0 &&
            t('privacy.person.downloads', { count: e.downloads }),
    ].filter(Boolean);
    return (
        <li
            className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 text-sm"
            data-testid="contact-export-row"
            data-status={e.status}
        >
            <div className="min-w-0 flex-1 basis-56">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">
                        {e.contact
                            ? e.contact.name || e.contact.phone || '—'
                            : t('privacy.person.deleted')}
                    </span>
                    <Badge
                        variant={
                            e.status === 'failed'
                                ? 'destructive'
                                : e.status === 'ready'
                                  ? 'secondary'
                                  : 'outline'
                        }
                    >
                        {working && <Spinner />}
                        {t(`privacy.statuses.${e.status}`)}
                    </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                    {facts.join(' · ')}
                </p>
            </div>
            {e.status === 'ready' && (
                <Button size="sm" variant="outline" asChild>
                    <a
                        href={`/bff/contact-data-exports/${e.id}`}
                        download
                        data-testid="contact-export-download"
                    >
                        <Download /> {t('privacy.download')}
                    </a>
                </Button>
            )}
        </li>
    );
}
