'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { Hand, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { TextField } from '@/components/forms';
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
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import {
    Field,
    FieldDescription,
    FieldGroup,
    FieldLabel,
    FieldLegend,
    FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { AdReferrals } from '@/components/ad-referrals';
import { useFormatDateTime } from '@/components/display-preferences';
import { useT } from '@/i18n/client';
import {
    CONSENT_CATEGORIES,
    CONSENT_STATUSES,
    overridesRefusal,
    type ConsentCategory,
    type ConsentStatus,
} from '@/lib/consent';
import { cn } from '@/lib/utils';
import { useUnsaved } from '@/components/unsaved-guard';
import { addressBookName } from '@/lib/coexistence';
import type { Contact, Note, Schemas } from '@/lib/types';
import {
    addContactNoteAction,
    consentAction,
    deleteContactAction,
    deleteContactNoteAction,
    updateContactAction,
    type NumberOwner,
} from '../actions';
import {
    contactChanged,
    contactValues,
    type ContactValues,
} from '../contact-changes';
import { ConsentBadge, ReachabilityBadges } from '../consent-badges';
import { FormButtons } from '../form-buttons';
import { TagsInput } from '../tags-input';

type ConsentEvent = Schemas['ConsentEvent'];

type TagOption = { id: string; name: string; color: string };
type Option = { id: string; name: string };
type Attr = { key: string; value: string; id: number };

const VARS = ['var1', 'var2', 'var3', 'var4', 'var5'] as const;

function ErrorText({ id, text }: { id: string; text?: string }) {
    if (!text) return null;
    return (
        <p id={id} role="alert" className="text-sm text-destructive">
            {text}
        </p>
    );
}

// ── Edit form ──────────────────────────────────────────────────────────────

const toAttrs = (c: Contact): Attr[] =>
    Object.entries(c.attributes).map(([key, value], id) => ({
        key,
        value,
        id,
    }));

/**
 * The form follows the contact, but not over what somebody is typing: a
 * change elsewhere on the page (consent, a note) must not empty it. It takes
 * the new values in place, so the focus stays where it is.
 */
export function ContactForm({
    contact: latest,
    tags,
    groups,
    canUpdate,
}: {
    contact: Contact;
    tags: TagOption[];
    groups: Option[];
    canUpdate: boolean;
}) {
    // What the form was opened with, or last saved.
    const [contact, setContact] = useState(latest);
    const t = useT();
    const router = useRouter();
    const [name, setName] = useState(contact.name);
    const [phone, setPhone] = useState(contact.phone);
    const [email, setEmail] = useState(contact.email ?? '');
    const [contactType, setContactType] = useState(contact.contact_type ?? '');
    const [vars, setVars] = useState<string[]>(
        VARS.map((k) => contact[k] ?? ''),
    );
    const [attrs, setAttrs] = useState<Attr[]>(() => toAttrs(contact));
    const [tagNames, setTagNames] = useState(contact.tags.map((t) => t.name));
    const [groupIds, setGroupIds] = useState(contact.group_ids);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [owner, setOwner] = useState<NumberOwner>();
    const [pending, startTransition] = useTransition();
    const ro = !canUpdate;
    const bookName = addressBookName(contact);

    const [var1 = '', var2 = '', var3 = '', var4 = '', var5 = ''] = vars;
    const filled = attrs.filter((a) => a.key.trim() || a.value.trim());
    const values: ContactValues = {
        phone: phone.trim(),
        name,
        email: email.trim(),
        var1,
        var2,
        var3,
        var4,
        var5,
        contact_type: contactType.trim(),
        attributes: Object.fromEntries(
            filled.map((a) => [a.key.trim(), a.value]),
        ),
        tags: tagNames,
        group_ids: groupIds,
    };
    const dirty = !ro && contactChanged(contactValues(contact), values);
    useUnsaved(dirty);

    const take = (c: Contact) => {
        setContact(c);
        setName(c.name);
        setPhone(c.phone);
        setEmail(c.email ?? '');
        setContactType(c.contact_type ?? '');
        setVars(VARS.map((k) => c[k] ?? ''));
        setAttrs(toAttrs(c));
        setTagNames(c.tags.map((x) => x.name));
        setGroupIds(c.group_ids);
    };
    if (
        !dirty &&
        Date.parse(latest.updated_at) > Date.parse(contact.updated_at)
    )
        take(latest);

    const save = (e: React.FormEvent) => {
        e.preventDefault();
        const local: Record<string, string> = {};
        const seen = new Set<string>();
        for (const a of filled) {
            const k = a.key.trim();
            if (!k) local.attributes = t('contacts.detail.errFieldName');
            else if (seen.has(k))
                local.attributes = t('contacts.detail.errFieldTwice', {
                    name: k,
                });
            seen.add(k);
        }
        if (Object.keys(local).length > 0) {
            setErrors(local);
            return;
        }
        startTransition(async () => {
            const r = await updateContactAction(
                contact.id,
                contactValues(contact),
                values,
            );
            setOwner(r.ok ? undefined : r.owner);
            setErrors(
                r.ok
                    ? {}
                    : r.code === 'CONTACT_EXISTS'
                      ? {
                            phone: r.owner
                                ? t('contacts.detail.phoneTakenBy', {
                                      name: r.owner.name,
                                  })
                                : t('contacts.detail.phoneTaken'),
                        }
                      : (r.fieldErrors ?? {}),
            );
            if (!notify(r)) return;
            take(r.data);
            router.refresh();
        });
    };

    return (
        <form
            onSubmit={save}
            noValidate
            aria-label={t('contacts.detail.formLabel')}
        >
            <Card>
                <CardHeader>
                    <CardTitle>{t('contacts.detail.details')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-8">
                    <FieldGroup className="grid gap-4 sm:grid-cols-2">
                        <TextField
                            label={t('contacts.fields.name')}
                            name="name"
                            value={name}
                            maxLength={200}
                            readOnly={ro}
                            onChange={(e) => setName(e.target.value)}
                            error={errors.name}
                            hint={
                                [
                                    contact.profile_name &&
                                        t('contacts.detail.profile', {
                                            name: contact.profile_name,
                                        }),
                                    bookName &&
                                        t('contacts.detail.addressBook', {
                                            name: bookName,
                                        }),
                                ]
                                    .filter(Boolean)
                                    .join(' · ') || undefined
                            }
                        />
                        <TextField
                            label={t('contacts.fields.phone')}
                            name="phone"
                            type="tel"
                            value={phone}
                            maxLength={24}
                            readOnly={ro}
                            onChange={(e) => setPhone(e.target.value)}
                            error={errors.phone}
                            hint={
                                ro ? undefined : t('contacts.create.phoneHint')
                            }
                        />
                        <TextField
                            label={t('contacts.fields.email')}
                            name="email"
                            type="email"
                            value={email}
                            maxLength={254}
                            readOnly={ro}
                            onChange={(e) => setEmail(e.target.value)}
                            error={errors.email}
                        />
                        <TextField
                            label={t('contacts.fields.contactType')}
                            name="contact_type"
                            value={contactType}
                            maxLength={60}
                            readOnly={ro}
                            onChange={(e) => setContactType(e.target.value)}
                            error={errors.contact_type}
                            hint={t('contacts.fields.contactTypeHint')}
                        />
                    </FieldGroup>
                    {/* Only campaigns read these: folded until one is filled. */}
                    <details
                        open={
                            VARS.some((k) => contact[k] || errors[k]) ||
                            undefined
                        }
                    >
                        <summary className="cursor-pointer text-sm text-muted-foreground">
                            {t('contacts.detail.variables')}
                        </summary>
                        <FieldDescription className="mt-2">
                            {t('contacts.detail.variablesHint')}
                        </FieldDescription>
                        <FieldGroup className="mt-4 grid gap-4 sm:grid-cols-2">
                            {VARS.map((k, i) => (
                                <TextField
                                    key={k}
                                    label={t('contacts.detail.variable', {
                                        n: i + 1,
                                    })}
                                    name={k}
                                    value={vars[i]}
                                    maxLength={500}
                                    readOnly={ro}
                                    onChange={(e) =>
                                        setVars((v) =>
                                            v.map((x, j) =>
                                                j === i ? e.target.value : x,
                                            ),
                                        )
                                    }
                                    error={errors[k]}
                                />
                            ))}
                        </FieldGroup>
                    </details>

                    <Field data-invalid={errors.tags ? true : undefined}>
                        <FieldLabel htmlFor="contact-tags">
                            {t('contacts.fields.tags')}
                        </FieldLabel>
                        <TagsInput
                            id="contact-tags"
                            value={tagNames}
                            onChange={setTagNames}
                            suggestions={tags}
                            disabled={ro}
                            invalid={!!errors.tags}
                            describedBy={
                                errors.tags ? 'contact-tags-error' : undefined
                            }
                        />
                        {!ro && tagNames.length === 0 && (
                            <FieldDescription>
                                {t('contacts.detail.newTags')}
                            </FieldDescription>
                        )}
                        <ErrorText id="contact-tags-error" text={errors.tags} />
                    </Field>

                    <FieldSet>
                        <FieldLegend variant="label">
                            {t('contacts.detail.groups')}
                        </FieldLegend>
                        {groups.length === 0 ? (
                            <FieldDescription>
                                {t('contacts.detail.noGroups')}
                            </FieldDescription>
                        ) : (
                            <ul className="grid max-h-48 gap-2 overflow-y-auto rounded-md border p-3 sm:grid-cols-2">
                                {groups.map((g) => (
                                    <li
                                        key={g.id}
                                        className="flex min-w-0 items-center gap-2"
                                    >
                                        <Checkbox
                                            id={`group-${g.id}`}
                                            checked={groupIds.includes(g.id)}
                                            disabled={ro}
                                            onCheckedChange={(v) =>
                                                setGroupIds((ids) =>
                                                    v === true
                                                        ? [...ids, g.id]
                                                        : ids.filter(
                                                              (x) => x !== g.id,
                                                          ),
                                                )
                                            }
                                        />
                                        <Label
                                            htmlFor={`group-${g.id}`}
                                            className="block min-w-0 truncate font-normal"
                                            title={g.name}
                                        >
                                            {g.name}
                                        </Label>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <ErrorText id="groups-error" text={errors.group_ids} />
                    </FieldSet>

                    <FieldSet>
                        <FieldLegend variant="label">
                            {t('contacts.detail.customFields')}
                        </FieldLegend>
                        <FieldDescription>
                            {t('contacts.detail.customFieldsHint')}
                        </FieldDescription>
                        {attrs.length > 0 && (
                            <ul className="space-y-2">
                                {attrs.map((a, i) => (
                                    <li
                                        key={a.id}
                                        className="flex items-center gap-2"
                                    >
                                        <Input
                                            aria-label={t(
                                                'contacts.detail.fieldName',
                                                { n: i + 1 },
                                            )}
                                            placeholder={t(
                                                'contacts.fields.name',
                                            )}
                                            className="w-40"
                                            value={a.key}
                                            maxLength={60}
                                            readOnly={ro}
                                            onChange={(e) =>
                                                setAttrs((l) =>
                                                    l.map((x) =>
                                                        x.id === a.id
                                                            ? {
                                                                  ...x,
                                                                  key: e.target
                                                                      .value,
                                                              }
                                                            : x,
                                                    ),
                                                )
                                            }
                                        />
                                        <Input
                                            aria-label={t(
                                                'contacts.detail.fieldValue',
                                                { n: i + 1 },
                                            )}
                                            placeholder={t(
                                                'contacts.detail.value',
                                            )}
                                            value={a.value}
                                            maxLength={1000}
                                            readOnly={ro}
                                            onChange={(e) =>
                                                setAttrs((l) =>
                                                    l.map((x) =>
                                                        x.id === a.id
                                                            ? {
                                                                  ...x,
                                                                  value: e
                                                                      .target
                                                                      .value,
                                                              }
                                                            : x,
                                                    ),
                                                )
                                            }
                                        />
                                        {!ro && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                aria-label={t(
                                                    'contacts.detail.removeField',
                                                    { name: a.key || i + 1 },
                                                )}
                                                onClick={() =>
                                                    setAttrs((l) =>
                                                        l.filter(
                                                            (x) =>
                                                                x.id !== a.id,
                                                        ),
                                                    )
                                                }
                                            >
                                                <Trash2 />
                                            </Button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                        {!ro && attrs.length < 50 && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="w-fit"
                                onClick={() =>
                                    setAttrs((l) => [
                                        ...l,
                                        {
                                            key: '',
                                            value: '',
                                            id:
                                                Math.max(
                                                    -1,
                                                    ...l.map((x) => x.id),
                                                ) + 1,
                                        },
                                    ])
                                }
                            >
                                <Plus /> {t('contacts.detail.addField')}
                            </Button>
                        )}
                        {ro && attrs.length === 0 && (
                            <p className="text-sm text-muted-foreground">
                                {t('contacts.detail.none')}
                            </p>
                        )}
                        <ErrorText id="attrs-error" text={errors.attributes} />
                    </FieldSet>
                </CardContent>
                {canUpdate && (
                    <CardFooter
                        className={cn(
                            'justify-end gap-2',
                            dirty &&
                                'sticky bottom-0 z-10 rounded-b-xl bg-card/95 shadow-[0_-8px_16px_-12px_rgb(0_0_0/0.25)] backdrop-blur',
                        )}
                    >
                        {dirty && (
                            <span className="mr-auto text-xs text-muted-foreground">
                                {t('common.unsaved')}
                            </span>
                        )}
                        {owner && errors.phone && (
                            <Button variant="link" asChild>
                                <Link
                                    href={`/contacts/${owner.id}`}
                                    target="_blank"
                                >
                                    {t('contacts.create.openExisting')}
                                </Link>
                            </Button>
                        )}
                        <Button type="submit" disabled={pending}>
                            {pending && <Spinner />} {t('contacts.detail.save')}
                        </Button>
                    </CardFooter>
                )}
            </Card>
        </form>
    );
}

// ── Facts ──────────────────────────────────────────────────────────────────

export function ContactFacts({ contact }: { contact: Contact }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('contacts.detail.about')}</CardTitle>
            </CardHeader>
            <CardContent>
                <dl className="grid gap-2 text-sm">
                    <div>
                        <dt className="text-muted-foreground">
                            {t('contacts.detail.source')}
                        </dt>
                        <dd>
                            {t(`contacts.detail.sources.${contact.source}`)}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-muted-foreground">
                            {t('contacts.table.added')}
                        </dt>
                        <dd>{formatDateTime(contact.created_at)}</dd>
                    </div>
                    <div>
                        <dt className="text-muted-foreground">
                            {t('contacts.detail.lastInbound')}
                        </dt>
                        <dd>{formatDateTime(contact.last_inbound_at)}</dd>
                    </div>
                </dl>
                {contact.referrals && contact.referrals.length > 0 && (
                    <div className="mt-3">
                        <AdReferrals referrals={contact.referrals} limit={10} />
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

// ── Consent ────────────────────────────────────────────────────────────────

type ConsentTarget = ConsentCategory | 'all';

export function ConsentCard({
    contact,
    canUpdate,
}: {
    contact: Contact;
    canUpdate: boolean;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const c = contact.consent;
    const requested = CONSENT_CATEGORIES.filter(
        (k) => c[k].status === 'opt_out_requested',
    );
    const target: ConsentTarget =
        requested.length === 2 ? 'all' : (requested[0] ?? 'all');

    const confirmOptOut = () =>
        startTransition(async () => {
            if (
                notify(await consentAction(contact.id, 'opted_out', target, ''))
            )
                router.refresh();
        });
    // Turning the request down is a permission: it asks how it was given.
    const [keeping, setKeeping] = useState(false);

    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('consent.card.title')}</CardTitle>
                <CardDescription>
                    {t('consent.card.description')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
                <ul className="space-y-3" data-testid="consent-state">
                    {CONSENT_CATEGORIES.map((k) => {
                        const st = c[k];
                        return (
                            <li key={k} className="space-y-1">
                                <ConsentBadge category={k} status={st.status} />
                                {(st.updated_at || st.reason) && (
                                    <p className="text-xs text-muted-foreground">
                                        {st.updated_at &&
                                            t('consent.card.updated', {
                                                time: formatDateTime(
                                                    st.updated_at,
                                                ),
                                            })}
                                        {st.source &&
                                            isSource(st.source) &&
                                            ` · ${t(`consent.sources.${st.source}`)}`}
                                        {st.reason &&
                                            !isPlaceholder(st.reason) && (
                                                <span className="block break-words">
                                                    {t('consent.card.reason', {
                                                        reason: st.reason,
                                                    })}
                                                </span>
                                            )}
                                    </p>
                                )}
                            </li>
                        );
                    })}
                </ul>
                {(c.meta_marketing_stopped_at || c.undeliverable_at) && (
                    <div className="flex flex-wrap gap-1.5">
                        <ReachabilityBadges consent={c} withHelp />
                    </div>
                )}
                {requested.length > 0 && (
                    <Alert data-testid="consent-request">
                        <Hand />
                        <AlertDescription className="space-y-2">
                            <p>{t('consent.card.requestPending')}</p>
                            {canUpdate && (
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        size="sm"
                                        variant="destructive"
                                        disabled={pending}
                                        onClick={confirmOptOut}
                                    >
                                        {t('consent.card.confirmOptOut')}
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={pending}
                                        onClick={() => setKeeping(true)}
                                    >
                                        {t('consent.card.clearRequest')}
                                    </Button>
                                </div>
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                {canUpdate && <ConsentDialog contact={contact} />}
                {keeping && (
                    <ConsentDialog
                        contact={contact}
                        preset={{ category: target, status: 'opted_in' }}
                        onClose={() => setKeeping(false)}
                    />
                )}
            </CardContent>
        </Card>
    );
}

const SOURCES = [
    'manual',
    'bulk',
    'api',
    'import',
    'keyword',
    'meta_user_preferences',
    'meta_error',
    'automation',
    'inbound',
    'imported_from_phone',
] as const;

/** What bulk changes noted before they asked for a reason. */
const isPlaceholder = (note: string) => note === 'bulk action';

function isSource(s: string): s is (typeof SOURCES)[number] {
    return (SOURCES as readonly string[]).includes(s);
}

function ConsentDialog({
    contact,
    preset,
    onClose,
}: {
    contact: Contact;
    /** Open at once with these choices, without a button of its own. */
    preset?: { category: ConsentTarget; status: ConsentStatus };
    onClose?: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [open, setShown] = useState(!!preset);
    const setOpen = (o: boolean) => {
        setShown(o);
        if (!o) onClose?.();
    };
    const id = useId();
    const [category, setCategory] = useState<ConsentTarget>(
        preset?.category ?? 'marketing',
    );
    const current =
        category === 'all' ? undefined : contact.consent[category].status;
    const [status, setStatus] = useState<ConsentStatus>(
        preset?.status ?? 'opted_out',
    );
    const [note, setNote] = useState('');
    const [missing, setMissing] = useState(false);
    // Overriding a refusal is what the company has to answer for.
    const allows = status === 'opted_in' || status === 'resubscribed';
    const needsReason = allows && overridesRefusal(contact.consent, category);
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (needsReason && !note.trim()) {
            setMissing(true);
            return;
        }
        startTransition(async () => {
            const r = await consentAction(contact.id, status, category, note);
            if (!r.ok) {
                setError(
                    r.fieldErrors?.note ?? r.fieldErrors?.status ?? r.message,
                );
                return;
            }
            notify(r);
            setOpen(false);
            setNote('');
            setError(null);
            router.refresh();
        });
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (o) setError(null);
                setMissing(false);
            }}
        >
            {!preset && (
                <DialogTrigger asChild>
                    <Button size="sm" variant="outline">
                        <SlidersHorizontal /> {t('consent.card.change')}
                    </Button>
                </DialogTrigger>
            )}
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('consent.dialog.title')}</DialogTitle>
                    <DialogDescription>
                        {t('consent.dialog.description')}
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    {error && (
                        <p role="alert" className="text-sm text-destructive">
                            {error}
                        </p>
                    )}
                    <FieldGroup>
                        <Field>
                            <FieldLabel htmlFor={`${id}-category`}>
                                {t('consent.dialog.category')}
                            </FieldLabel>
                            <Select
                                value={category}
                                onValueChange={(v) =>
                                    setCategory(v as ConsentTarget)
                                }
                            >
                                <SelectTrigger
                                    id={`${id}-category`}
                                    className="w-full"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(
                                        ['marketing', 'service', 'all'] as const
                                    ).map((k) => (
                                        <SelectItem key={k} value={k}>
                                            {t(`consent.categories.${k}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <FieldDescription>
                                {t(`consent.categoryHints.${category}`)}
                            </FieldDescription>
                        </Field>
                        <Field>
                            <FieldLabel htmlFor={`${id}-status`}>
                                {t('consent.dialog.status')}
                            </FieldLabel>
                            <Select
                                value={status}
                                onValueChange={(v) =>
                                    setStatus(v as ConsentStatus)
                                }
                            >
                                <SelectTrigger
                                    id={`${id}-status`}
                                    className="w-full"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {CONSENT_STATUSES.map((s) => (
                                        <SelectItem
                                            key={s}
                                            value={s}
                                            disabled={s === current}
                                        >
                                            {t(`consent.statuses.${s}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {(status === 'opt_out_requested' ||
                                status === 'opted_out') && (
                                <FieldDescription>
                                    {t(`consent.statusHints.${status}`)}
                                </FieldDescription>
                            )}
                        </Field>
                        <Field data-invalid={missing || undefined}>
                            <FieldLabel htmlFor={`${id}-note`}>
                                {t(
                                    allows
                                        ? 'consent.dialog.permission'
                                        : 'consent.dialog.reason',
                                )}
                                {!needsReason && (
                                    <span className="font-normal text-muted-foreground">
                                        {t('contacts.detail.optional')}
                                    </span>
                                )}
                            </FieldLabel>
                            <Textarea
                                id={`${id}-note`}
                                rows={2}
                                maxLength={500}
                                value={note}
                                placeholder={t(
                                    allows
                                        ? 'consent.dialog.permissionPlaceholder'
                                        : 'consent.dialog.reasonPlaceholder',
                                )}
                                aria-invalid={missing || undefined}
                                aria-describedby={
                                    missing ? `${id}-note-error` : undefined
                                }
                                onChange={(e) => {
                                    setNote(e.target.value);
                                    setMissing(false);
                                }}
                            />
                            {missing && (
                                <ErrorText
                                    id={`${id}-note-error`}
                                    text={t(
                                        'consent.dialog.permissionRequired',
                                    )}
                                />
                            )}
                        </Field>
                    </FieldGroup>
                    {allows &&
                        (contact.consent.meta_marketing_stopped_at ||
                            contact.consent.undeliverable_at) && (
                            <p className="text-xs text-muted-foreground">
                                {t('consent.dialog.hardNote')}
                            </p>
                        )}
                    <FormButtons
                        pending={pending}
                        disabled={status === current}
                    >
                        {t('consent.dialog.save')}
                    </FormButtons>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** The append-only consent history (GET /contacts/{id}/consent-events). */
export function ConsentHistoryCard({
    events,
    recorded,
}: {
    events: ConsentEvent[] | null;
    /** The contact has a status that came without a history entry. */
    recorded: boolean;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('consent.history.title')}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
                {events === null ? (
                    <p className="text-muted-foreground">
                        {t('consent.history.loadFailed')}
                    </p>
                ) : events.length === 0 ? (
                    <p className="text-muted-foreground">
                        {t(
                            recorded
                                ? 'consent.history.emptyRecorded'
                                : 'consent.history.empty',
                        )}
                    </p>
                ) : (
                    <ol
                        className="space-y-3 border-l pl-3"
                        data-testid="consent-history"
                    >
                        {events.map((e) => (
                            <li
                                key={e.id}
                                data-testid="consent-event"
                                data-kind={e.kind}
                            >
                                <p className="font-medium">
                                    {t(`consent.events.${e.kind}`)}
                                    <span className="font-normal text-muted-foreground">
                                        {' · '}
                                        {e.category === 'marketing' ||
                                        e.category === 'service'
                                            ? t(
                                                  `consent.categories.${e.category}`,
                                              )
                                            : t('consent.history.both')}
                                    </span>
                                </p>
                                {e.note && !isPlaceholder(e.note) && (
                                    <p className="break-words whitespace-pre-wrap">
                                        {e.note}
                                    </p>
                                )}
                                <p className="text-xs text-muted-foreground">
                                    {e.actor_name
                                        ? t('consent.history.by', {
                                              name: e.actor_name,
                                          })
                                        : t('consent.history.automatic')}
                                    {' · '}
                                    {t('consent.history.via', {
                                        source: t(
                                            `consent.sources.${e.source}`,
                                        ),
                                    })}
                                    {' · '}
                                    {formatDateTime(e.created_at)}
                                </p>
                            </li>
                        ))}
                    </ol>
                )}
            </CardContent>
        </Card>
    );
}

// ── Notes ──────────────────────────────────────────────────────────────────

export function NotesCard({
    contactId,
    notes,
    canUpdate,
}: {
    contactId: string;
    notes: Note[];
    canUpdate: boolean;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const router = useRouter();
    const [body, setBody] = useState('');
    const [pending, startTransition] = useTransition();
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('contacts.detail.notes')}</CardTitle>
                <CardDescription>
                    {t('contacts.detail.notesHint')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
                {canUpdate && (
                    <form
                        className="space-y-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!body.trim()) return;
                            startTransition(async () => {
                                const r = await addContactNoteAction(
                                    contactId,
                                    body.trim(),
                                );
                                if (notify(r)) {
                                    setBody('');
                                    router.refresh();
                                }
                            });
                        }}
                    >
                        <Label htmlFor="new-note" className="sr-only">
                            {t('contacts.detail.newNote')}
                        </Label>
                        <Textarea
                            id="new-note"
                            rows={3}
                            maxLength={5000}
                            value={body}
                            placeholder={t('contacts.detail.notePlaceholder')}
                            onChange={(e) => setBody(e.target.value)}
                        />
                        <Button
                            type="submit"
                            size="sm"
                            disabled={pending || !body.trim()}
                        >
                            {pending && <Spinner />}{' '}
                            {t('contacts.detail.addNote')}
                        </Button>
                    </form>
                )}
                {notes.length === 0 ? (
                    <p className="text-muted-foreground">
                        {t('contacts.detail.noNotes')}
                    </p>
                ) : (
                    <ul className="divide-y">
                        {notes.map((n) => (
                            <li
                                key={n.id}
                                className="flex gap-2 py-2 first:pt-0"
                            >
                                <div className="min-w-0 flex-1">
                                    <p className="break-words whitespace-pre-wrap">
                                        {n.body}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {n.author_name ||
                                            t('contacts.detail.someone')}{' '}
                                        · {formatDateTime(n.created_at)}
                                    </p>
                                </div>
                                {canUpdate && (
                                    <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        aria-label={t(
                                            'contacts.detail.deleteNote',
                                        )}
                                        disabled={pending}
                                        onClick={() =>
                                            startTransition(async () => {
                                                if (
                                                    notify(
                                                        await deleteContactNoteAction(
                                                            contactId,
                                                            n.id,
                                                        ),
                                                    )
                                                ) {
                                                    router.refresh();
                                                }
                                            })
                                        }
                                    >
                                        <Trash2 />
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}

// ── Delete ─────────────────────────────────────────────────────────────────

export function DeleteContactButton({
    id,
    name,
}: {
    id: string;
    name: string;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button variant="destructive" disabled={pending}>
                    <Trash2 /> {t('common.delete')}
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {t('contacts.detail.deleteTitle', { name })}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {t('contacts.detail.deleteBody')}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        variant="destructive"
                        onClick={() =>
                            startTransition(async () => {
                                if (notify(await deleteContactAction(id))) {
                                    router.push('/contacts');
                                }
                            })
                        }
                    >
                        {t('contacts.detail.deleteConfirm')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
