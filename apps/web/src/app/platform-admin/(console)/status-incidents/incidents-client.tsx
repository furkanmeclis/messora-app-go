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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
import { utcToZoned, zonedToUtc } from '@/lib/timezone';
import type { Schemas } from '@/lib/types';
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

const COMPONENTS: ComponentKey[] = [
    'app',
    'api',
    'webhooks',
    'realtime',
    'email',
    'website',
];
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
    const [titleTr, setTitleTr] = useState(incident?.title.tr ?? '');
    const [titleEn, setTitleEn] = useState(incident?.title.en ?? '');
    const { timeZone } = useDisplayPrefs();
    const toZoned = (iso?: string | null) =>
        iso ? utcToZoned(iso, timeZone) : '';
    const fromZoned = (v: string) => zonedToUtc(v, timeZone)?.toISOString();
    const [startsAt, setStartsAt] = useState(toZoned(incident?.starts_at));
    const [endsAt, setEndsAt] = useState(toZoned(incident?.ends_at));
    const [msgTr, setMsgTr] = useState('');
    const [msgEn, setMsgEn] = useState('');
    const [published, setPublished] = useState(incident?.published ?? false);

    const changeKind = (k: Kind) => {
        setKind(k);
        setStatus(k === 'incident' ? 'investigating' : 'scheduled');
        if (k === 'maintenance') setImpact('maintenance');
    };
    const toggle = (c: ComponentKey, on: boolean) =>
        setComps((x) => (on ? [...x, c] : x.filter((y) => y !== c)));
    const submit = () =>
        start(async () => {
            if (comps.length === 0) {
                notify({
                    ok: false,
                    code: 'VALIDATION_ERROR',
                    message: t('ops.incidents.needComponent'),
                });
                return;
            }
            const title = { tr: titleTr.trim(), en: titleEn.trim() };
            const r = incident
                ? await updateIncidentAction(incident.id, {
                      title,
                      impact,
                      components: comps,
                      ...(fromZoned(startsAt)
                          ? { starts_at: fromZoned(startsAt) }
                          : {}),
                      ...(fromZoned(endsAt)
                          ? { ends_at: fromZoned(endsAt) }
                          : {}),
                      published,
                  })
                : await createIncidentAction({
                      kind,
                      status,
                      impact,
                      title,
                      components: comps,
                      starts_at: fromZoned(startsAt),
                      ends_at: fromZoned(endsAt),
                      message: { tr: msgTr.trim(), en: msgEn.trim() },
                      published,
                  });
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>
                        {incident
                            ? t('ops.incidents.dialog.editTitle')
                            : t('ops.incidents.dialog.createTitle')}
                    </DialogTitle>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                >
                    <div className="grid gap-4 sm:grid-cols-3">
                        <div className="grid gap-2">
                            <Label>{t('ops.incidents.fields.kind')}</Label>
                            <Select
                                value={kind}
                                disabled={!!incident}
                                onValueChange={(v) => changeKind(v as Kind)}
                            >
                                <SelectTrigger
                                    aria-label={t('ops.incidents.fields.kind')}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(['incident', 'maintenance'] as const).map(
                                        (k) => (
                                            <SelectItem key={k} value={k}>
                                                {t(`ops.incidents.kind.${k}`)}
                                            </SelectItem>
                                        ),
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                        {!incident && (
                            <div className="grid gap-2">
                                <Label>
                                    {t('ops.incidents.fields.status')}
                                </Label>
                                <Select
                                    value={status}
                                    onValueChange={(v) =>
                                        setStatus(v as Status)
                                    }
                                >
                                    <SelectTrigger
                                        aria-label={t(
                                            'ops.incidents.fields.status',
                                        )}
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {STATUSES[kind].map((s) => (
                                            <SelectItem key={s} value={s}>
                                                {t(`ops.incidents.status.${s}`)}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                        <div className="grid gap-2">
                            <Label>{t('ops.incidents.fields.impact')}</Label>
                            <Select
                                value={impact}
                                onValueChange={(v) => setImpact(v as Impact)}
                            >
                                <SelectTrigger
                                    aria-label={t(
                                        'ops.incidents.fields.impact',
                                    )}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {IMPACTS.map((s) => (
                                        <SelectItem key={s} value={s}>
                                            {t(`ops.incidents.impact.${s}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="inc-title-tr">
                                {t('ops.incidents.fields.titleTr')}
                            </Label>
                            <Input
                                id="inc-title-tr"
                                required
                                maxLength={200}
                                value={titleTr}
                                onChange={(e) => setTitleTr(e.target.value)}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="inc-title-en">
                                {t('ops.incidents.fields.titleEn')}
                            </Label>
                            <Input
                                id="inc-title-en"
                                required
                                maxLength={200}
                                value={titleEn}
                                onChange={(e) => setTitleEn(e.target.value)}
                            />
                        </div>
                    </div>
                    <fieldset className="grid gap-2">
                        <legend className="mb-2 text-sm font-medium">
                            {t('ops.incidents.fields.components')}
                        </legend>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {COMPONENTS.map((c) => (
                                <label
                                    key={c}
                                    className="flex items-center gap-2 text-sm"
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
                    </fieldset>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="inc-starts">
                                {t('ops.incidents.fields.startsAt')}
                            </Label>
                            <DateTimePicker
                                id="inc-starts"
                                value={startsAt}
                                onValueChange={setStartsAt}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="inc-ends">
                                {t('ops.incidents.fields.endsAt')}
                            </Label>
                            <DateTimePicker
                                id="inc-ends"
                                value={endsAt}
                                onValueChange={setEndsAt}
                            />
                        </div>
                    </div>
                    {!incident && (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="inc-msg-tr">
                                    {t('ops.incidents.fields.messageTr')}
                                </Label>
                                <Textarea
                                    id="inc-msg-tr"
                                    required
                                    maxLength={2000}
                                    value={msgTr}
                                    onChange={(e) => setMsgTr(e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="inc-msg-en">
                                    {t('ops.incidents.fields.messageEn')}
                                </Label>
                                <Textarea
                                    id="inc-msg-en"
                                    required
                                    maxLength={2000}
                                    value={msgEn}
                                    onChange={(e) => setMsgEn(e.target.value)}
                                />
                            </div>
                        </div>
                    )}
                    <label className="flex items-center gap-3 text-sm">
                        <Switch
                            checked={published}
                            onCheckedChange={setPublished}
                            aria-label={t('ops.incidents.fields.publish')}
                        />
                        {t('ops.incidents.fields.publish')}
                    </label>
                    <DialogFooter>
                        <Button type="submit" disabled={pending}>
                            {t('ops.incidents.dialog.save')}
                        </Button>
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
    const [msgTr, setMsgTr] = useState('');
    const [msgEn, setMsgEn] = useState('');
    const submit = () =>
        start(async () => {
            const r = await addIncidentUpdateAction(incident.id, {
                status,
                message: { tr: msgTr.trim(), en: msgEn.trim() },
            });
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>
                        {t('ops.incidents.dialog.updateTitle')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('ops.incidents.dialog.updateDescription')}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                >
                    <div className="grid gap-2">
                        <Label>{t('ops.incidents.fields.status')}</Label>
                        <Select
                            value={status}
                            onValueChange={(v) => setStatus(v as Status)}
                        >
                            <SelectTrigger
                                aria-label={t('ops.incidents.fields.status')}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {STATUSES[incident.kind].map((s) => (
                                    <SelectItem key={s} value={s}>
                                        {t(`ops.incidents.status.${s}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="upd-msg-tr">
                            {t('ops.incidents.fields.messageTr')}
                        </Label>
                        <Textarea
                            id="upd-msg-tr"
                            required
                            maxLength={2000}
                            value={msgTr}
                            onChange={(e) => setMsgTr(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="upd-msg-en">
                            {t('ops.incidents.fields.messageEn')}
                        </Label>
                        <Textarea
                            id="upd-msg-en"
                            required
                            maxLength={2000}
                            value={msgEn}
                            onChange={(e) => setMsgEn(e.target.value)}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="submit" disabled={pending}>
                            {t('ops.incidents.dialog.post')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
