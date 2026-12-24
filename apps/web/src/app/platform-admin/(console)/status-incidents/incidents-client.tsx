'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    Eye,
    EyeOff,
    Megaphone,
    MessageSquarePlus,
    Pencil,
    Plus,
    Trash2,
} from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useConfirm } from '@/components/confirm';
import {
    useDisplayPrefs,
    useFormatDateTime,
} from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DateTimePicker } from '@/components/ui/date-picker';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
import {
    STATUS_COMPONENTS,
    suggestIncident,
    suggestUpdate,
    type Bilingual,
} from '@/lib/incident-text';
import { utcToZoned, zonedToUtc } from '@/lib/timezone';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    addIncidentUpdateAction,
    createIncidentAction,
    deleteIncidentAction,
    updateIncidentAction,
} from '../../ops-actions';
import { DetailSheet, EmptyState, Facts } from '../admin-table';
import { ToneBadge } from '../ops-ui';

type Incident = Schemas['StatusIncident'];
type Kind = Schemas['StatusIncidentKind'];
type Status = Schemas['StatusIncidentStatus'];
type Impact = Schemas['StatusIncidentImpact'];
type ComponentKey = Schemas['StatusComponentKey'];

const STATUSES: Record<Kind, Status[]> = {
    incident: ['investigating', 'identified', 'monitoring', 'resolved'],
    maintenance: ['scheduled', 'in_progress', 'completed'],
};
const IMPACTS: Impact[] = [
    'degraded',
    'partial_outage',
    'major_outage',
    'maintenance',
];

/** The "new incident" button of the page header, with its dialog. */
export function NewIncident() {
    const t = useT();
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button onClick={() => setOpen(true)}>
                <Plus />
                {t('ops.incidents.create')}
            </Button>
            {open && (
                <IncidentDialog
                    incident={null}
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
}

/**
 * The incidents as a table: publish and delete on the row, the timeline,
 * edit and "post update" in the side panel a row opens.
 */
export function IncidentList({ incidents }: { incidents: Incident[] }) {
    const t = useT();
    const locale = useLocale();
    const fmt = useFormatDateTime();
    const [open, setOpen] = useState<Incident | null>(null);
    const [editing, setEditing] = useState<Incident | null>(null);
    const [updating, setUpdating] = useState<Incident | null>(null);
    const text = (v: { tr: string; en: string }) =>
        locale === 'tr' ? v.tr : v.en;
    // The side panel follows the list after a refresh.
    const shown = open && (incidents.find((i) => i.id === open.id) ?? open);
    const columns: ClientColumn<Incident>[] = [
        {
            id: 'title',
            header: t('ops.incidents.columns.title'),
            hideable: false,
            sortValue: (i) => text(i.title),
            cell: (i) => (
                <div className="flex min-w-48 flex-wrap items-center gap-1.5">
                    <span className="font-medium">{text(i.title)}</span>
                    {i.published ? (
                        <Badge variant="secondary">
                            {t('ops.incidents.published')}
                        </Badge>
                    ) : (
                        <Badge variant="outline" data-testid="draft">
                            {t('ops.incidents.draft')}
                        </Badge>
                    )}
                    {i.auto && (
                        <Badge variant="outline">
                            {t('ops.incidents.auto')}
                        </Badge>
                    )}
                </div>
            ),
        },
        {
            id: 'kind',
            header: t('ops.incidents.fields.kind'),
            sortValue: (i) => i.kind,
            cell: (i) => (
                <Badge variant="outline">
                    {t(`ops.incidents.kind.${i.kind}`)}
                </Badge>
            ),
        },
        {
            id: 'status',
            header: t('ops.incidents.columns.status'),
            sortValue: (i) => i.status,
            cell: (i) => (
                <ToneBadge level={i.status}>
                    {t(`ops.incidents.status.${i.status}`)}
                </ToneBadge>
            ),
        },
        {
            id: 'impact',
            header: t('ops.incidents.columns.impact'),
            sortValue: (i) => i.impact,
            cell: (i) => (
                <ToneBadge level={i.impact}>
                    {t(`ops.incidents.impact.${i.impact}`)}
                </ToneBadge>
            ),
        },
        {
            id: 'components',
            header: t('ops.incidents.columns.components'),
            cell: (i) => (
                <span className="text-sm text-muted-foreground">
                    {i.components
                        .map((c) => t(`ops.components.${c}`))
                        .join(', ')}
                </span>
            ),
        },
        {
            id: 'starts',
            header: t('ops.incidents.columns.starts'),
            sortValue: (i) => new Date(i.starts_at),
            cell: (i) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmt(i.starts_at)}
                    {i.ends_at && ` → ${fmt(i.ends_at)}`}
                </span>
            ),
        },
    ];
    return (
        <div data-testid="status-incidents">
            <ClientDataTable
                rows={incidents}
                columns={columns}
                rowId={(i) => i.id}
                storageKey="admin:status-incidents"
                initialSort="-starts"
                rowTestId="incident"
                onRowClick={setOpen}
                rowActions={(i) => <RowActions incident={i} />}
                rowMenu={(i) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => setOpen(i),
                        },
                        {
                            id: 'update',
                            label: t('ops.incidents.actions.update'),
                            icon: MessageSquarePlus,
                            run: () => setUpdating(i),
                        },
                        {
                            id: 'edit',
                            label: t('ops.incidents.actions.edit'),
                            icon: Pencil,
                            run: () => setEditing(i),
                        },
                    ],
                ]}
                empty={
                    <EmptyState
                        icon={<Megaphone />}
                        title={t('ops.incidents.empty')}
                    />
                }
            />
            <DetailSheet
                open={shown !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={shown && text(shown.title)}
                description={
                    shown && (
                        <>
                            {fmt(shown.starts_at)}
                            {shown.ends_at && ` → ${fmt(shown.ends_at)}`}
                        </>
                    )
                }
                footer={
                    shown && (
                        <>
                            <Button
                                variant="outline"
                                onClick={() => setEditing(shown)}
                            >
                                <Pencil />
                                {t('ops.incidents.actions.edit')}
                            </Button>
                            <Button onClick={() => setUpdating(shown)}>
                                <MessageSquarePlus />
                                {t('ops.incidents.actions.update')}
                            </Button>
                        </>
                    )
                }
            >
                {shown && (
                    <>
                        <Facts
                            items={[
                                {
                                    label: t('ops.incidents.fields.kind'),
                                    value: t(
                                        `ops.incidents.kind.${shown.kind}`,
                                    ),
                                },
                                {
                                    // The incident's status and whether the
                                    // status page shows it, in one row.
                                    label: t('ops.incidents.columns.status'),
                                    value: (
                                        <span className="flex flex-wrap items-center gap-1.5">
                                            <ToneBadge level={shown.status}>
                                                {t(
                                                    `ops.incidents.status.${shown.status}`,
                                                )}
                                            </ToneBadge>
                                            <span className="text-muted-foreground">
                                                {shown.published
                                                    ? t(
                                                          'ops.incidents.published',
                                                      )
                                                    : t('ops.incidents.draft')}
                                            </span>
                                        </span>
                                    ),
                                },
                                {
                                    label: t('ops.incidents.columns.impact'),
                                    value: t(
                                        `ops.incidents.impact.${shown.impact}`,
                                    ),
                                },
                                {
                                    label: t(
                                        'ops.incidents.columns.components',
                                    ),
                                    value: shown.components
                                        .map((c) => t(`ops.components.${c}`))
                                        .join(', '),
                                },
                            ]}
                        />
                        {shown.updates.length > 0 && (
                            <ol className="grid gap-2 border-l pl-4">
                                {shown.updates.map((u, n) => (
                                    <li key={n} className="text-sm">
                                        <span className="font-medium">
                                            {t(
                                                `ops.incidents.status.${u.status}`,
                                            )}
                                        </span>{' '}
                                        <span className="text-muted-foreground">
                                            · {fmt(u.created_at)}
                                        </span>
                                        <p className="whitespace-pre-wrap">
                                            {text(u.body)}
                                        </p>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </>
                )}
            </DetailSheet>
            {editing && (
                <IncidentDialog
                    incident={editing}
                    onClose={() => setEditing(null)}
                />
            )}
            {updating && (
                <UpdateDialog
                    incident={updating}
                    onClose={() => setUpdating(null)}
                />
            )}
        </div>
    );
}

/** Publish (or hide) and delete, on the incident's row. */
function RowActions({ incident: i }: { incident: Incident }) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const [pending, start] = useTransition();
    const publish = (published: boolean) =>
        start(async () => {
            if (notify(await updateIncidentAction(i.id, { published })))
                router.refresh();
        });
    const remove = async () => {
        const ok = await ask({
            title: t('ops.incidents.dialog.deleteTitle'),
            description: t('ops.incidents.dialog.deleteBody'),
            destructive: true,
        });
        if (!ok) return;
        start(async () => {
            if (notify(await deleteIncidentAction(i.id))) router.refresh();
        });
    };
    return (
        <div className="flex justify-end gap-1">
            <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => publish(!i.published)}
            >
                {i.published ? <EyeOff /> : <Eye />}
                {i.published
                    ? t('ops.incidents.actions.unpublish')
                    : t('ops.incidents.actions.publish')}
            </Button>
            <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={remove}
                aria-label={t('ops.incidents.actions.delete')}
            >
                <Trash2 />
            </Button>
        </div>
    );
}

/** Bigger than the default controls: these forms are filled in a hurry. */
const FIELD = 'h-11 text-base md:text-base';
const AREA = 'min-h-36 text-base md:text-base';

function Section({
    title,
    hint,
    children,
}: {
    title: string;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-2 text-sm font-semibold">{title}</legend>
            {hint && (
                <p className="-mt-2 mb-1 text-sm text-muted-foreground">
                    {hint}
                </p>
            )}
            {children}
        </fieldset>
    );
}

/** One text of the status page, in Turkish and English side by side. */
function BilingualField({
    id,
    labels,
    value,
    onChange,
    long = false,
}: {
    id: string;
    labels: Bilingual;
    value: Bilingual;
    onChange: (lang: keyof Bilingual, text: string) => void;
    long?: boolean;
}) {
    return (
        <div className="grid gap-4 sm:grid-cols-2">
            {(['tr', 'en'] as const).map((l) => (
                <div key={l} className="grid content-start gap-2">
                    <Label htmlFor={`${id}-${l}`}>{labels[l]}</Label>
                    {long ? (
                        <Textarea
                            id={`${id}-${l}`}
                            required
                            maxLength={2000}
                            className={AREA}
                            value={value[l]}
                            onChange={(e) => onChange(l, e.target.value)}
                        />
                    ) : (
                        <Input
                            id={`${id}-${l}`}
                            required
                            maxLength={200}
                            className={FIELD}
                            value={value[l]}
                            onChange={(e) => onChange(l, e.target.value)}
                        />
                    )}
                </div>
            ))}
        </div>
    );
}

/** The statuses of a kind as cards. */
function StatusCards({
    kind,
    value,
    onChange,
}: {
    kind: Kind;
    value: Status;
    onChange: (s: Status) => void;
}) {
    const t = useT();
    return (
        <RadioCards
            className="grid-cols-2 sm:grid-cols-4"
            value={value}
            onValueChange={(v) => onChange(v as Status)}
            aria-label={t('ops.incidents.fields.status')}
        >
            {STATUSES[kind].map((s) => (
                <RadioCard key={s} value={s} data-testid={`status-${s}`}>
                    {t(`ops.incidents.status.${s}`)}
                </RadioCard>
            ))}
        </RadioCards>
    );
}

/**
 * Opens or edits an incident. A new one writes its own title and message
 * from the choices (lib/incident-text.ts) until the admin types over them.
 */
function IncidentDialog({
    incident,
    onClose,
}: {
    incident: Incident | null;
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [kind, setKind] = useState<Kind>(incident?.kind ?? 'incident');
    const [status, setStatus] = useState<Status>(
        incident?.status ?? 'investigating',
    );
    const [impact, setImpact] = useState<Impact>(
        incident?.impact ?? 'degraded',
    );
    const [comps, setComps] = useState<ComponentKey[]>(
        incident?.components ?? [],
    );
    // What the admin typed; the suggestion fills in the rest.
    const [title, setTitle] = useState<Partial<Bilingual>>(
        incident?.title ?? {},
    );
    const [message, setMessage] = useState<Partial<Bilingual>>({});
    const { timeZone } = useDisplayPrefs();
    const toZoned = (iso?: string | null) =>
        iso ? utcToZoned(iso, timeZone) : '';
    const fromZoned = (v: string) => zonedToUtc(v, timeZone)?.toISOString();
    const [startsAt, setStartsAt] = useState(toZoned(incident?.starts_at));
    const [endsAt, setEndsAt] = useState(toZoned(incident?.ends_at));
    const [published, setPublished] = useState(incident?.published ?? false);

    const suggested = suggestIncident({
        kind,
        status,
        impact,
        components: comps,
    });
    const titleText = { ...suggested.title, ...title };
    const messageText = { ...suggested.message, ...message };
    const changeKind = (k: Kind) => {
        setKind(k);
        setStatus(k === 'incident' ? 'investigating' : 'scheduled');
        setImpact(k === 'incident' ? 'degraded' : 'maintenance');
    };
    const toggle = (c: ComponentKey, on: boolean) =>
        setComps((x) => (on ? [...x, c] : x.filter((y) => y !== c)));
    const submit = (publish: boolean) =>
        start(async () => {
            if (comps.length === 0) {
                notify({
                    ok: false,
                    code: 'VALIDATION_ERROR',
                    message: t('ops.incidents.needComponent'),
                });
                return;
            }
            const body = {
                title: { tr: titleText.tr.trim(), en: titleText.en.trim() },
                impact,
                components: comps,
                starts_at: fromZoned(startsAt),
                ends_at: fromZoned(endsAt),
            };
            const r = incident
                ? await updateIncidentAction(incident.id, {
                      ...body,
                      published,
                  })
                : await createIncidentAction({
                      ...body,
                      kind,
                      status,
                      message: {
                          tr: messageText.tr.trim(),
                          en: messageText.en.trim(),
                      },
                      published: publish,
                  });
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    // A new maintenance window has no other impact to choose.
    const showImpact = kind === 'incident' || !!incident;
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                className="max-h-[94dvh] overflow-y-auto sm:max-w-3xl"
                data-testid="incident-dialog"
                {...(incident ? { 'aria-describedby': undefined } : {})}
            >
                <DialogHeader className="pr-8">
                    <DialogTitle className="text-lg">
                        {incident
                            ? t('ops.incidents.dialog.editTitle')
                            : t('ops.incidents.dialog.createTitle')}
                    </DialogTitle>
                    {!incident && (
                        <DialogDescription>
                            {t('ops.incidents.dialog.createHint')}
                        </DialogDescription>
                    )}
                </DialogHeader>
                <form
                    className="grid gap-6"
                    onSubmit={(e) => {
                        e.preventDefault();
                        const by = (e.nativeEvent as SubmitEvent).submitter;
                        submit(by?.getAttribute('value') === 'publish');
                    }}
                >
                    {!incident && (
                        <Segmented
                            fill
                            aria-label={t('ops.incidents.fields.kind')}
                            value={kind}
                            onValueChange={changeKind}
                            options={(['incident', 'maintenance'] as const).map(
                                (k) => ({
                                    value: k,
                                    label: t(`ops.incidents.kind.${k}`),
                                    testId: `incident-kind-${k}`,
                                }),
                            )}
                        />
                    )}
                    <Section title={t('ops.incidents.fields.components')}>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {STATUS_COMPONENTS.map((c) => (
                                <label
                                    key={c}
                                    className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border bg-card px-3 py-2 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-accent/40 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent/60"
                                >
                                    <Checkbox
                                        checked={comps.includes(c)}
                                        onCheckedChange={(v) =>
                                            toggle(c, v === true)
                                        }
                                        data-testid={`component-${c}`}
                                    />
                                    {t(`ops.components.${c}`)}
                                </label>
                            ))}
                        </div>
                    </Section>
                    {showImpact && (
                        <Section title={t('ops.incidents.fields.impact')}>
                            <RadioCards
                                className={cn(
                                    kind === 'incident' &&
                                        impact !== 'maintenance'
                                        ? 'sm:grid-cols-3'
                                        : 'sm:grid-cols-2',
                                )}
                                value={impact}
                                onValueChange={(v) => setImpact(v as Impact)}
                                aria-label={t('ops.incidents.fields.impact')}
                            >
                                {IMPACTS.filter(
                                    (i) =>
                                        i !== 'maintenance' ||
                                        kind === 'maintenance' ||
                                        impact === i,
                                ).map((i) => (
                                    <RadioCard
                                        key={i}
                                        value={i}
                                        data-testid={`impact-${i}`}
                                    >
                                        {t(`ops.incidents.impact.${i}`)}
                                    </RadioCard>
                                ))}
                            </RadioCards>
                        </Section>
                    )}
                    {!incident && (
                        <Section title={t('ops.incidents.fields.status')}>
                            <StatusCards
                                kind={kind}
                                value={status}
                                onChange={setStatus}
                            />
                        </Section>
                    )}
                    <Section
                        title={t('ops.incidents.dialog.texts')}
                        hint={
                            incident
                                ? undefined
                                : t('ops.incidents.dialog.textsHint')
                        }
                    >
                        <div className="grid gap-4">
                            <BilingualField
                                id="inc-title"
                                labels={{
                                    tr: t('ops.incidents.fields.titleTr'),
                                    en: t('ops.incidents.fields.titleEn'),
                                }}
                                value={titleText}
                                onChange={(l, v) =>
                                    setTitle((x) => ({ ...x, [l]: v }))
                                }
                            />
                            {!incident && (
                                <BilingualField
                                    id="inc-msg"
                                    long
                                    labels={{
                                        tr: t('ops.incidents.fields.messageTr'),
                                        en: t('ops.incidents.fields.messageEn'),
                                    }}
                                    value={messageText}
                                    onChange={(l, v) =>
                                        setMessage((x) => ({ ...x, [l]: v }))
                                    }
                                />
                            )}
                        </div>
                    </Section>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid content-start gap-2">
                            <Label htmlFor="inc-starts">
                                {t('ops.incidents.fields.startsAt')}
                            </Label>
                            <DateTimePicker
                                id="inc-starts"
                                className={FIELD}
                                value={startsAt}
                                onValueChange={setStartsAt}
                            />
                            {!incident && (
                                <p className="text-xs text-muted-foreground">
                                    {t('ops.incidents.dialog.startsHint')}
                                </p>
                            )}
                        </div>
                        <div className="grid content-start gap-2">
                            <Label htmlFor="inc-ends">
                                {t('ops.incidents.fields.endsAt')}
                            </Label>
                            <DateTimePicker
                                id="inc-ends"
                                className={FIELD}
                                value={endsAt}
                                onValueChange={setEndsAt}
                            />
                            {!incident && (
                                <p className="text-xs text-muted-foreground">
                                    {t('ops.incidents.dialog.endsHint')}
                                </p>
                            )}
                        </div>
                    </div>
                    {incident && (
                        <label className="flex items-center gap-3 text-sm">
                            <Switch
                                checked={published}
                                onCheckedChange={setPublished}
                                aria-label={t('ops.incidents.fields.publish')}
                            />
                            {t('ops.incidents.fields.publish')}
                        </label>
                    )}
                    <DialogFooter className="sticky -bottom-4 z-10 bg-muted">
                        {incident ? (
                            <Button type="submit" size="lg" disabled={pending}>
                                {t('ops.incidents.dialog.save')}
                            </Button>
                        ) : (
                            <>
                                {/* First, so Enter never publishes. */}
                                <Button
                                    type="submit"
                                    size="lg"
                                    variant="outline"
                                    value="draft"
                                    disabled={pending}
                                    data-testid="incident-draft"
                                >
                                    {t('ops.incidents.dialog.saveDraft')}
                                </Button>
                                <Button
                                    type="submit"
                                    size="lg"
                                    value="publish"
                                    disabled={pending}
                                    data-testid="incident-publish"
                                >
                                    <Megaphone />
                                    {t('ops.incidents.dialog.publishNow')}
                                </Button>
                            </>
                        )}
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function UpdateDialog({
    incident,
    onClose,
}: {
    incident: Incident;
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [status, setStatus] = useState<Status>(incident.status);
    const [typed, setTyped] = useState<Partial<Bilingual>>({});
    const message = { ...suggestUpdate(status), ...typed };
    const submit = () =>
        start(async () => {
            const r = await addIncidentUpdateAction(incident.id, {
                status,
                message: { tr: message.tr.trim(), en: message.en.trim() },
            });
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader className="pr-8">
                    <DialogTitle className="text-lg">
                        {t('ops.incidents.dialog.updateTitle')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('ops.incidents.dialog.updateDescription')}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-6"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                >
                    <Section title={t('ops.incidents.fields.status')}>
                        <StatusCards
                            kind={incident.kind}
                            value={status}
                            onChange={setStatus}
                        />
                    </Section>
                    <BilingualField
                        id="upd-msg"
                        long
                        labels={{
                            tr: t('ops.incidents.fields.messageTr'),
                            en: t('ops.incidents.fields.messageEn'),
                        }}
                        value={message}
                        onChange={(l, v) => setTyped((x) => ({ ...x, [l]: v }))}
                    />
                    <DialogFooter>
                        <Button type="submit" size="lg" disabled={pending}>
                            {t('ops.incidents.dialog.post')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
